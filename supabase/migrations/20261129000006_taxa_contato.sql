-- Taxa por cliente fechado (decisão do negócio em 2026-11-29).
-- Quando o cliente escolhe uma proposta, nasce uma cobrança para o fornecedor.
-- O telefone do fornecedor só é liberado ao cliente com a taxa paga ou dispensada.
-- No piloto a taxa é zero (dispensada automaticamente); o pagamento real entra na Fase 2.

alter table public.categories
  add column taxa_contato numeric(8, 2) check (taxa_contato >= 0);
comment on column public.categories.taxa_contato is
  'Taxa por cliente fechado nesta categoria, em reais. Vazio = usa monetizacao.taxa_contato_padrao.';

insert into public.platform_settings (chave, valor, descricao, publica) values
  ('monetizacao.taxa_contato_padrao', '0', 'Taxa por cliente fechado (R$) quando a categoria não define outra. Zero no piloto.', false)
on conflict (chave) do nothing;

create type public.taxa_status as enum ('pendente', 'paga', 'dispensada', 'estornada');

create table public.contact_fees (
  id uuid primary key default gen_random_uuid(),
  proposal_id uuid not null unique references public.proposals (id) on delete cascade,
  supplier_id uuid not null references public.suppliers (id) on delete cascade,
  request_id uuid not null references public.requests (id) on delete cascade,
  valor numeric(8, 2) not null check (valor >= 0),
  status public.taxa_status not null,
  referencia_pagamento text check (char_length(referencia_pagamento) <= 200),
  pago_em timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index contact_fees_fornecedor_idx on public.contact_fees (supplier_id, status);

create trigger contact_fees_updated_at before update on public.contact_fees
  for each row execute function public.definir_updated_at();

-- Propostas aceitas antes desta mudança ficam com a taxa dispensada (contato já liberado).
insert into public.contact_fees (proposal_id, supplier_id, request_id, valor, status)
select p.id, p.supplier_id, p.request_id, 0, 'dispensada' from public.proposals p where p.status = 'aceita'
on conflict (proposal_id) do nothing;

-- Taxa vigente para uma categoria.
create or replace function public.taxa_contato_da_categoria(p_categoria integer)
returns numeric
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select c.taxa_contato from public.categories c where c.id = p_categoria),
    (select (s.valor #>> '{}')::numeric from public.platform_settings s where s.chave = 'monetizacao.taxa_contato_padrao'),
    0
  );
$$;

-- Contato liberado: proposta aceita com taxa paga ou dispensada.
create or replace function public.contato_liberado(p_proposta uuid)
returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.contact_fees f
    where f.proposal_id = p_proposta and f.status in ('paga', 'dispensada')
  );
$$;

-- Aceite: agora também registra a taxa.
create or replace function public.aceitar_proposta(p_proposta uuid)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v record;
  v_taxa numeric;
begin
  select p.id, p.status, p.validade, p.supplier_id, r.id as request_id, r.organization_id, r.status as status_pedido, r.category_id
    into v
  from public.proposals p join public.requests r on r.id = p.request_id
  where p.id = p_proposta
  for update of p, r;

  if v is null or not public.tem_papel(v.organization_id, array['proprietario', 'administrador', 'comprador']::public.membro_papel[]) then
    raise exception 'proposta não encontrada' using errcode = '42501';
  end if;
  if v.status <> 'enviada' or v.status_pedido not in ('publicada', 'em_negociacao') then
    raise exception 'esta proposta não pode mais ser aceita' using errcode = '22023';
  end if;
  if v.validade < current_date then
    raise exception 'a proposta venceu' using errcode = '22023';
  end if;

  v_taxa := public.taxa_contato_da_categoria(v.category_id);

  update public.proposals set status = 'aceita' where id = v.id;
  update public.proposals set status = 'recusada' where request_id = v.request_id and id <> v.id and status = 'enviada';
  update public.opportunities set status = 'encerrada' where request_id = v.request_id;
  update public.requests set status = 'contratada' where id = v.request_id;
  insert into public.contact_fees (proposal_id, supplier_id, request_id, valor, status)
  values (v.id, v.supplier_id, v.request_id, v_taxa, case when v_taxa = 0 then 'dispensada' else 'pendente' end::public.taxa_status);
  perform public.registrar_auditoria('aceitar_proposta', 'proposals', v.id::text,
    jsonb_build_object('request_id', v.request_id, 'taxa', v_taxa));
end $$;

-- Equipe (ou o servidor, quando o pagamento online existir) registra o pagamento ou dispensa a taxa.
-- Sem security definer: current_user precisa ser o papel de quem chama (a RLS também só deixa a equipe alterar).
create or replace function public.atualizar_taxa_contato(p_taxa uuid, p_status public.taxa_status, p_referencia text default null)
returns void
language plpgsql set search_path = '' as $$
begin
  if current_user in ('authenticated', 'anon') and not public.eh_admin_plataforma(array['admin']::public.admin_papel[]) then
    raise exception 'só a equipe altera taxas' using errcode = '42501';
  end if;
  update public.contact_fees
     set status = p_status,
         referencia_pagamento = coalesce(p_referencia, referencia_pagamento),
         pago_em = case when p_status = 'paga' then now() else pago_em end
   where id = p_taxa;
  if not found then
    raise exception 'taxa não encontrada' using errcode = 'P0002';
  end if;
  perform public.registrar_auditoria('atualizar_taxa_contato', 'contact_fees', p_taxa::text,
    jsonb_build_object('status', p_status, 'referencia', p_referencia));
end $$;

-- ---------------------------------------------------------------------------
-- Funções de leitura com os dados da taxa (o tipo de retorno muda, então são recriadas)
-- ---------------------------------------------------------------------------
drop function public.propostas_da_solicitacao(uuid);
create function public.propostas_da_solicitacao(p_request uuid)
returns table (
  id uuid,
  status public.proposta_status,
  valor numeric,
  prazo_dias smallint,
  validade date,
  descricao text,
  condicoes_pagamento text,
  enviada_em timestamptz,
  fornecedor_nome text,
  fornecedor_pessoa public.fornecedor_pessoa,
  fornecedor_atende_emergencia boolean,
  fornecedor_desde timestamptz,
  fornecedor_telefone text,
  contato_liberado boolean
)
language sql stable security definer set search_path = '' as $$
  select p.id, p.status, p.valor, p.prazo_dias, p.validade, p.descricao, p.condicoes_pagamento, p.created_at,
         s.nome_publico, s.pessoa, s.atende_emergencia, s.created_at,
         case when p.status = 'aceita' and public.contato_liberado(p.id) then s.telefone end,
         p.status = 'aceita' and public.contato_liberado(p.id)
  from public.proposals p
  join public.requests r on r.id = p.request_id
  join public.suppliers s on s.id = p.supplier_id
  where p.request_id = p_request
    and p.status <> 'retirada'
    and (public.papel_na_organizacao(r.organization_id) is not null or public.eh_admin_plataforma())
  order by p.valor asc, p.prazo_dias asc;
$$;

drop function public.minhas_oportunidades();
create function public.minhas_oportunidades()
returns table (
  id uuid,
  status public.oportunidade_status,
  criada_em timestamptz,
  resumo text,
  tipo public.solicitacao_tipo,
  categoria text,
  urgencia public.solicitacao_urgencia,
  quantidade numeric,
  quantidade_unidade text,
  orcamento_min numeric,
  orcamento_max numeric,
  prazo text,
  modalidade public.solicitacao_modalidade,
  cidade text,
  detalhes_tecnicos jsonb,
  pedido_aberto boolean,
  proposta_id uuid,
  proposta_status public.proposta_status,
  proposta_valor numeric,
  proposta_prazo_dias smallint,
  proposta_validade date,
  proposta_descricao text,
  proposta_condicoes text,
  taxa_valor numeric,
  taxa_status public.taxa_status
)
language sql stable security definer set search_path = '' as $$
  select o.id, o.status, o.created_at, r.resumo, r.tipo, coalesce(c.nome, r.categoria_sugerida), r.urgencia,
         r.quantidade, r.quantidade_unidade, r.orcamento_min, r.orcamento_max, r.prazo, r.modalidade, ci.nome,
         coalesce(r.detalhes -> 'detalhes_tecnicos', '[]'::jsonb),
         r.status in ('publicada', 'em_negociacao') and o.status not in ('dispensada', 'encerrada'),
         p.id, p.status, p.valor, p.prazo_dias, p.validade, p.descricao, p.condicoes_pagamento,
         f.valor, f.status
  from public.opportunities o
  join public.requests r on r.id = o.request_id
  left join public.categories c on c.id = r.category_id
  left join public.cities ci on ci.id = r.city_id
  left join public.proposals p on p.opportunity_id = o.id
  left join public.contact_fees f on f.proposal_id = p.id
  where public.ve_fornecedor(o.supplier_id)
  order by o.created_at desc;
$$;

-- ---------------------------------------------------------------------------
-- RLS e permissões
-- ---------------------------------------------------------------------------
alter table public.contact_fees enable row level security;

create policy "fornecedor vê suas taxas" on public.contact_fees for select to authenticated
  using (public.ve_fornecedor(supplier_id) or public.eh_admin_plataforma());

create policy "equipe altera taxas" on public.contact_fees for update to authenticated
  using (public.eh_admin_plataforma(array['admin']::public.admin_papel[]))
  with check (public.eh_admin_plataforma(array['admin']::public.admin_papel[]));

grant select, update on public.contact_fees to authenticated;
grant all on public.contact_fees to service_role;

revoke execute on function public.propostas_da_solicitacao(uuid), public.minhas_oportunidades(),
  public.atualizar_taxa_contato(uuid, public.taxa_status, text) from public, anon;
grant execute on function public.propostas_da_solicitacao(uuid), public.minhas_oportunidades(),
  public.atualizar_taxa_contato(uuid, public.taxa_status, text) to authenticated, service_role;
revoke execute on function public.taxa_contato_da_categoria(integer), public.contato_liberado(uuid) from public, anon, authenticated;
grant execute on function public.taxa_contato_da_categoria(integer), public.contato_liberado(uuid) to service_role;
