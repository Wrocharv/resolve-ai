-- Entrega 8 (parte 1): painel da equipe.
-- A equipe (platform_admins) analisa cadastros de fornecedores e registra o pagamento das taxas.
-- Moderador e admin aprovam, recusam ou suspendem fornecedores; só admin altera taxas.

-- Cadastros de fornecedores para a equipe, com tudo o que precisa para conferir.
create or replace function public.painel_fornecedores(p_status public.fornecedor_status default null)
returns table (
  id uuid,
  status public.fornecedor_status,
  pessoa public.fornecedor_pessoa,
  nome_publico text,
  documento text,
  telefone text,
  email_contato text,
  email_conta text,
  descricao text,
  atende_emergencia boolean,
  motivo_status text,
  categorias text[],
  areas text[],
  criado_em timestamptz,
  analisado_em timestamptz
)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.eh_admin_plataforma() then
    raise exception 'só a equipe acessa o painel' using errcode = '42501';
  end if;
  return query
  select s.id, s.status, s.pessoa, s.nome_publico, s.documento, s.telefone, s.email_contato, u.email::text,
         s.descricao, s.atende_emergencia, s.motivo_status,
         coalesce((select array_agg(c.nome order by c.nome) from public.supplier_categories sc
                   join public.categories c on c.id = sc.category_id where sc.supplier_id = s.id), '{}'),
         coalesce((select array_agg(ci.nome || ' - ' || st.sigla || ', até ' || a.raio_km || ' km' order by ci.nome)
                   from public.supplier_areas a join public.cities ci on ci.id = a.city_id
                   join public.states st on st.id = ci.state_id where a.supplier_id = s.id), '{}'),
         s.created_at, s.analisado_em
  from public.suppliers s
  join public.organizations o on o.id = s.organization_id
  left join auth.users u on u.id = o.criada_por
  where p_status is null or s.status = p_status
  order by (s.status = 'em_analise') desc, s.created_at asc;
end $$;

-- Aprovar, recusar ou suspender. Sem security definer: a RLS e o gatilho de proteção
-- conferem o papel de quem chama. Recusa e suspensão exigem um motivo (aparece para o fornecedor).
create or replace function public.definir_situacao_fornecedor(
  p_fornecedor uuid,
  p_status public.fornecedor_status,
  p_motivo text default null
) returns void
language plpgsql set search_path = '' as $$
declare
  v_motivo text := nullif(btrim(p_motivo), '');
  v_anterior public.fornecedor_status;
begin
  if not public.eh_admin_plataforma() then
    raise exception 'só a equipe analisa cadastros' using errcode = '42501';
  end if;
  if p_status in ('recusado', 'suspenso') and v_motivo is null then
    raise exception 'informe o motivo' using errcode = '22023';
  end if;
  if char_length(v_motivo) > 500 then
    raise exception 'motivo muito longo' using errcode = '22023';
  end if;

  select s.status into v_anterior from public.suppliers s where s.id = p_fornecedor for update;
  if not found then
    raise exception 'fornecedor não encontrado' using errcode = 'P0002';
  end if;

  update public.suppliers
     set status = p_status,
         motivo_status = case when p_status = 'aprovado' then null else v_motivo end,
         analisado_por = auth.uid(),
         analisado_em = now()
   where id = p_fornecedor;

  perform public.registrar_auditoria('definir_situacao_fornecedor', 'suppliers', p_fornecedor::text,
    jsonb_build_object('de', v_anterior, 'para', p_status, 'motivo', v_motivo));
end $$;

-- Taxas por cliente fechado, com o fornecedor e o pedido de cada uma.
create or replace function public.painel_taxas(p_status public.taxa_status default null)
returns table (
  id uuid,
  status public.taxa_status,
  valor numeric,
  criada_em timestamptz,
  pago_em timestamptz,
  referencia_pagamento text,
  fornecedor_nome text,
  fornecedor_telefone text,
  fornecedor_email text,
  pedido_resumo text,
  categoria text,
  proposta_valor numeric
)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.eh_admin_plataforma() then
    raise exception 'só a equipe acessa o painel' using errcode = '42501';
  end if;
  return query
  select f.id, f.status, f.valor, f.created_at, f.pago_em, f.referencia_pagamento,
         s.nome_publico, s.telefone, s.email_contato, r.resumo, coalesce(c.nome, r.categoria_sugerida), p.valor
  from public.contact_fees f
  join public.suppliers s on s.id = f.supplier_id
  join public.requests r on r.id = f.request_id
  join public.proposals p on p.id = f.proposal_id
  left join public.categories c on c.id = r.category_id
  where p_status is null or f.status = p_status
  order by (f.status = 'pendente') desc, f.created_at desc;
end $$;

revoke execute on function public.painel_fornecedores(public.fornecedor_status),
  public.definir_situacao_fornecedor(uuid, public.fornecedor_status, text),
  public.painel_taxas(public.taxa_status) from public, anon;
grant execute on function public.painel_fornecedores(public.fornecedor_status),
  public.definir_situacao_fornecedor(uuid, public.fornecedor_status, text),
  public.painel_taxas(public.taxa_status) to authenticated, service_role;
