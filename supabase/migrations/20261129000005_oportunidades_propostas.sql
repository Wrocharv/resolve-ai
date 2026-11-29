-- Entrega 7: oportunidades e propostas.
-- Um pedido publicado vira uma oportunidade para cada fornecedor aprovado que atende
-- a categoria e a cidade. O fornecedor vê só dados do pedido necessários para orçar
-- (sem nome, contato, texto original nem endereço do cliente) e envia uma proposta.
-- O cliente compara e aceita uma; só então vê o telefone do fornecedor escolhido.

create type public.oportunidade_status as enum ('nova', 'vista', 'respondida', 'dispensada', 'encerrada');
create type public.proposta_status as enum ('enviada', 'aceita', 'recusada', 'retirada');

create table public.opportunities (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.requests (id) on delete cascade,
  supplier_id uuid not null references public.suppliers (id) on delete cascade,
  status public.oportunidade_status not null default 'nova',
  vista_em timestamptz,
  created_at timestamptz not null default now(),
  unique (request_id, supplier_id)
);
create index opportunities_fornecedor_idx on public.opportunities (supplier_id, status);

create table public.proposals (
  id uuid primary key default gen_random_uuid(),
  opportunity_id uuid not null unique references public.opportunities (id) on delete cascade,
  request_id uuid not null references public.requests (id) on delete cascade,
  supplier_id uuid not null references public.suppliers (id) on delete cascade,
  enviada_por uuid references auth.users (id) on delete set null,
  valor numeric(12, 2) not null check (valor > 0 and valor < 10000000),
  prazo_dias smallint not null check (prazo_dias between 0 and 365),
  validade date not null,
  descricao text not null check (char_length(descricao) between 10 and 2000),
  condicoes_pagamento text check (char_length(condicoes_pagamento) <= 500),
  status public.proposta_status not null default 'enviada',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index proposals_solicitacao_idx on public.proposals (request_id, status);

create trigger proposals_updated_at before update on public.proposals
  for each row execute function public.definir_updated_at();

-- ---------------------------------------------------------------------------
-- Distribuição
-- ---------------------------------------------------------------------------
-- Fornecedores aprovados, da mesma categoria e cidade, de outra organização.
-- (O raio em km fica para quando os pedidos tiverem localização aproximada.)
create or replace function public.distribuir_solicitacao(p_request uuid)
returns integer
language plpgsql security definer set search_path = '' as $$
declare
  n integer;
begin
  insert into public.opportunities (request_id, supplier_id)
  select r.id, s.id
  from public.requests r
  join public.supplier_categories sc on sc.category_id = r.category_id
  join public.suppliers s on s.id = sc.supplier_id and s.status = 'aprovado'
  join public.supplier_areas sa on sa.supplier_id = s.id and sa.city_id = r.city_id
  where r.id = p_request
    and r.status = 'publicada'
    and s.organization_id <> r.organization_id
  on conflict (request_id, supplier_id) do nothing;
  get diagnostics n = row_count;
  return n;
end $$;

create or replace function public.ao_publicar_solicitacao()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'publicada' and (tg_op = 'INSERT' or old.status is distinct from 'publicada') then
    perform public.distribuir_solicitacao(new.id);
  end if;
  return null;
end $$;

create trigger requests_distribuir after insert or update of status on public.requests
  for each row execute function public.ao_publicar_solicitacao();

-- Fornecedor recém-aprovado recebe os pedidos ainda abertos dos últimos 30 dias.
create or replace function public.ao_aprovar_fornecedor()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'aprovado' and old.status is distinct from 'aprovado' then
    insert into public.opportunities (request_id, supplier_id)
    select r.id, new.id
    from public.requests r
    where r.status in ('publicada', 'em_negociacao')
      and r.publicada_em > now() - interval '30 days'
      and r.organization_id <> new.organization_id
      and r.category_id in (select category_id from public.supplier_categories where supplier_id = new.id)
      and r.city_id in (select city_id from public.supplier_areas where supplier_id = new.id)
    on conflict (request_id, supplier_id) do nothing;
  end if;
  return null;
end $$;

create trigger suppliers_ao_aprovar after update of status on public.suppliers
  for each row execute function public.ao_aprovar_fornecedor();

-- ---------------------------------------------------------------------------
-- Regras das propostas
-- ---------------------------------------------------------------------------
-- Quem pode enviar propostas em nome do fornecedor: proprietário, administrador ou vendedor.
create or replace function public.vende_pelo_fornecedor(fornecedor uuid)
returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select public.tem_papel(s.organization_id, array['proprietario', 'administrador', 'vendedor']::public.membro_papel[])
    from public.suppliers s where s.id = fornecedor
  ), false);
$$;

-- Dados da oportunidade para validar a proposta (o fornecedor não lê a tabela de pedidos).
create or replace function public.contexto_oportunidade(p_oportunidade uuid)
returns table (
  request_id uuid,
  supplier_id uuid,
  status public.oportunidade_status,
  status_pedido public.solicitacao_status,
  status_fornecedor public.fornecedor_status
)
language sql stable security definer set search_path = '' as $$
  select o.request_id, o.supplier_id, o.status, r.status, s.status
  from public.opportunities o
  join public.requests r on r.id = o.request_id
  join public.suppliers s on s.id = o.supplier_id
  where o.id = p_oportunidade and public.vende_pelo_fornecedor(o.supplier_id);
$$;

-- Sem security definer: current_user precisa ser o papel de quem chama.
create or replace function public.validar_proposta()
returns trigger language plpgsql set search_path = '' as $$
declare
  v_op record;
begin
  if current_user not in ('authenticated', 'anon') then
    return new; -- servidor e funções internas (aceitar_proposta)
  end if;

  if tg_op = 'INSERT' then
    select * into v_op from public.contexto_oportunidade(new.opportunity_id);
    if v_op.request_id is null then
      raise exception 'oportunidade não encontrada' using errcode = '42501';
    end if;
    if v_op.status_fornecedor <> 'aprovado' then
      raise exception 'fornecedor não aprovado' using errcode = '42501';
    end if;
    if v_op.status_pedido not in ('publicada', 'em_negociacao') or v_op.status in ('dispensada', 'encerrada') then
      raise exception 'o pedido não recebe mais propostas' using errcode = '22023';
    end if;
    new.request_id := v_op.request_id;
    new.supplier_id := v_op.supplier_id;
    new.enviada_por := auth.uid();
    new.status := 'enviada';
  else
    if old.status <> 'enviada' then
      raise exception 'a proposta não pode mais ser alterada' using errcode = '22023';
    end if;
    if new.status not in ('enviada', 'retirada') then
      raise exception 'só o cliente aceita ou recusa propostas' using errcode = '42501';
    end if;
    new.opportunity_id := old.opportunity_id;
    new.request_id := old.request_id;
    new.supplier_id := old.supplier_id;
    new.enviada_por := old.enviada_por;
  end if;
  return new;
end $$;

create trigger proposals_validar before insert or update on public.proposals
  for each row execute function public.validar_proposta();

-- Primeira proposta: pedido passa a "em negociação"; oportunidade vira "respondida".
create or replace function public.ao_enviar_proposta()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.opportunities set status = 'respondida' where id = new.opportunity_id and status in ('nova', 'vista');
  update public.requests set status = 'em_negociacao' where id = new.request_id and status = 'publicada';
  return null;
end $$;

create trigger proposals_ao_enviar after insert on public.proposals
  for each row execute function public.ao_enviar_proposta();

-- ---------------------------------------------------------------------------
-- Funções chamadas pelo aplicativo
-- ---------------------------------------------------------------------------
-- Oportunidades do fornecedor, com o mínimo do pedido.
create or replace function public.minhas_oportunidades()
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
  proposta_condicoes text
)
language sql stable security definer set search_path = '' as $$
  select o.id, o.status, o.created_at, r.resumo, r.tipo, coalesce(c.nome, r.categoria_sugerida), r.urgencia,
         r.quantidade, r.quantidade_unidade, r.orcamento_min, r.orcamento_max, r.prazo, r.modalidade, ci.nome,
         coalesce(r.detalhes -> 'detalhes_tecnicos', '[]'::jsonb),
         r.status in ('publicada', 'em_negociacao') and o.status not in ('dispensada', 'encerrada'),
         p.id, p.status, p.valor, p.prazo_dias, p.validade, p.descricao, p.condicoes_pagamento
  from public.opportunities o
  join public.requests r on r.id = o.request_id
  left join public.categories c on c.id = r.category_id
  left join public.cities ci on ci.id = r.city_id
  left join public.proposals p on p.opportunity_id = o.id
  where public.ve_fornecedor(o.supplier_id)
  order by o.created_at desc;
$$;

-- Marca como vista ao abrir.
create or replace function public.marcar_oportunidade_vista(p_oportunidade uuid)
returns void
language sql security definer set search_path = '' as $$
  update public.opportunities set status = 'vista', vista_em = now()
  where id = p_oportunidade and status = 'nova' and public.ve_fornecedor(supplier_id);
$$;

-- Propostas de um pedido, para quem é da organização dona.
-- O telefone do fornecedor só aparece na proposta aceita.
create or replace function public.propostas_da_solicitacao(p_request uuid)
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
  fornecedor_telefone text
)
language sql stable security definer set search_path = '' as $$
  select p.id, p.status, p.valor, p.prazo_dias, p.validade, p.descricao, p.condicoes_pagamento, p.created_at,
         s.nome_publico, s.pessoa, s.atende_emergencia, s.created_at,
         case when p.status = 'aceita' then s.telefone end
  from public.proposals p
  join public.requests r on r.id = p.request_id
  join public.suppliers s on s.id = p.supplier_id
  where p.request_id = p_request
    and p.status <> 'retirada'
    and (public.papel_na_organizacao(r.organization_id) is not null or public.eh_admin_plataforma())
  order by p.valor asc, p.prazo_dias asc;
$$;

-- Quantos fornecedores receberam o pedido (para o cliente saber se alguém foi avisado).
create or replace function public.fornecedores_avisados(p_request uuid)
returns integer
language sql stable security definer set search_path = '' as $$
  select count(*)::int from public.opportunities o
  join public.requests r on r.id = o.request_id
  where o.request_id = p_request
    and (public.papel_na_organizacao(r.organization_id) is not null or public.eh_admin_plataforma());
$$;

-- O cliente aceita uma proposta: as outras são recusadas e o pedido fica "contratada".
create or replace function public.aceitar_proposta(p_proposta uuid)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v record;
begin
  select p.id, p.status, p.validade, r.id as request_id, r.organization_id, r.status as status_pedido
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

  update public.proposals set status = 'aceita' where id = v.id;
  update public.proposals set status = 'recusada' where request_id = v.request_id and id <> v.id and status = 'enviada';
  update public.opportunities set status = 'encerrada' where request_id = v.request_id;
  update public.requests set status = 'contratada' where id = v.request_id;
  perform public.registrar_auditoria('aceitar_proposta', 'proposals', v.id::text, jsonb_build_object('request_id', v.request_id));
end $$;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.opportunities enable row level security;
alter table public.proposals enable row level security;

create policy "fornecedor vê suas oportunidades" on public.opportunities for select to authenticated
  using (public.ve_fornecedor(supplier_id) or public.eh_admin_plataforma());

create policy "fornecedor e cliente veem propostas" on public.proposals for select to authenticated
  using (
    public.ve_fornecedor(supplier_id)
    or public.eh_admin_plataforma()
    or exists (select 1 from public.requests r where r.id = request_id)
  );
create policy "fornecedor envia proposta" on public.proposals for insert to authenticated
  with check (public.vende_pelo_fornecedor(supplier_id));
create policy "fornecedor ajusta ou retira proposta" on public.proposals for update to authenticated
  using (public.vende_pelo_fornecedor(supplier_id))
  with check (public.vende_pelo_fornecedor(supplier_id));

-- ---------------------------------------------------------------------------
-- Permissões da API
-- ---------------------------------------------------------------------------
grant select on public.opportunities to authenticated;
grant select, insert, update on public.proposals to authenticated;
grant all on public.opportunities, public.proposals to service_role;

revoke execute on function public.distribuir_solicitacao(uuid) from public, anon, authenticated;
revoke execute on function public.contexto_oportunidade(uuid) from public, anon;
grant execute on function public.contexto_oportunidade(uuid) to authenticated, service_role;
grant execute on function public.vende_pelo_fornecedor(uuid) to authenticated, service_role;
grant execute on function public.distribuir_solicitacao(uuid) to service_role;

revoke execute on function public.minhas_oportunidades(), public.marcar_oportunidade_vista(uuid),
  public.propostas_da_solicitacao(uuid), public.fornecedores_avisados(uuid), public.aceitar_proposta(uuid)
  from public, anon;
grant execute on function public.minhas_oportunidades(), public.marcar_oportunidade_vista(uuid),
  public.propostas_da_solicitacao(uuid), public.fornecedores_avisados(uuid), public.aceitar_proposta(uuid)
  to authenticated, service_role;
