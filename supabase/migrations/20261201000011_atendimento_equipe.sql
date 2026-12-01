-- Atendimento pela equipe: no começo a própria equipe fala com o cliente pelo
-- WhatsApp, negocia e fecha o pedido. Fechado, o pedido passa para a entrega,
-- feita por um entregador da equipe. Tudo fica numa ficha por pedido, que só a
-- equipe vê e altera. O cliente vê apenas em que etapa está o pedido dele.
--
-- O WhatsApp do cliente fica no perfil dele (profiles.telefone, já existente):
-- o próprio cliente informa na página do pedido.

create type public.atendimento_etapa as enum (
  'aguardando',  -- ninguém da equipe falou com o cliente ainda
  'negociando',  -- equipe em conversa com o cliente
  'fechado',     -- cliente topou; falta mandar o entregador
  'em_entrega',  -- entregador a caminho
  'entregue',    -- concluído
  'perdido'      -- cliente desistiu ou fechou com outro
);

create table public.request_handling (
  request_id uuid primary key references public.requests (id) on delete cascade,
  etapa public.atendimento_etapa not null default 'aguardando',
  valor_fechado numeric(12, 2) check (valor_fechado >= 0),
  observacoes text check (char_length(observacoes) <= 2000),
  endereco_entrega text check (char_length(endereco_entrega) <= 300),
  entregador_nome text check (char_length(entregador_nome) <= 120),
  entregador_telefone text check (entregador_telefone ~ '^[0-9]{10,11}$'),
  taxa_entrega numeric(10, 2) check (taxa_entrega >= 0),
  fechado_em timestamptz,
  saiu_em timestamptz,
  entregue_em timestamptz,
  atualizado_por uuid references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger request_handling_updated_at before update on public.request_handling
  for each row execute function public.definir_updated_at();

alter table public.request_handling enable row level security;
-- Só a equipe lê direto; ninguém escreve direto (salvar_atendimento faz isso).
create policy "equipe lê" on public.request_handling for select to authenticated using (public.eh_admin_plataforma());
grant select on public.request_handling to authenticated;
grant all on public.request_handling to service_role;

-- Ficha completa do pedido para a equipe, com o contato do cliente.
create or replace function public.atendimento_do_pedido(p_request uuid)
returns table (
  etapa public.atendimento_etapa,
  valor_fechado numeric,
  observacoes text,
  endereco_entrega text,
  entregador_nome text,
  entregador_telefone text,
  taxa_entrega numeric,
  fechado_em timestamptz,
  saiu_em timestamptz,
  entregue_em timestamptz,
  atualizado_em timestamptz,
  cliente_nome text,
  cliente_email text,
  cliente_telefone text,
  status_pedido public.solicitacao_status
)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.eh_admin_plataforma() then
    raise exception 'só a equipe vê o atendimento' using errcode = '42501';
  end if;
  return query
  select coalesce(h.etapa, 'aguardando'::public.atendimento_etapa), h.valor_fechado, h.observacoes, h.endereco_entrega,
         h.entregador_nome, h.entregador_telefone, h.taxa_entrega, h.fechado_em, h.saiu_em, h.entregue_em, h.updated_at,
         p.nome, u.email::text, p.telefone, r.status
  from public.requests r
  left join public.request_handling h on h.request_id = r.id
  left join public.profiles p on p.id = r.criado_por
  left join auth.users u on u.id = r.criado_por
  where r.id = p_request;
end $$;

-- Grava a ficha e acompanha a situação do pedido:
-- negociando -> em negociação; fechado/em entrega -> contratada; entregue -> concluída.
create or replace function public.salvar_atendimento(
  p_request uuid,
  p_etapa public.atendimento_etapa,
  p_valor_fechado numeric default null,
  p_observacoes text default null,
  p_endereco_entrega text default null,
  p_entregador_nome text default null,
  p_entregador_telefone text default null,
  p_taxa_entrega numeric default null
)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_status public.solicitacao_status;
begin
  if not public.eh_admin_plataforma() then
    raise exception 'só a equipe registra o atendimento' using errcode = '42501';
  end if;
  select r.status into v_status from public.requests r where r.id = p_request for update;
  if v_status is null then
    raise exception 'pedido não encontrado' using errcode = 'P0002';
  end if;
  if v_status in ('rascunho', 'cancelada') then
    raise exception 'pedido não está ativo' using errcode = '22023';
  end if;
  if p_etapa in ('fechado', 'em_entrega', 'entregue') and p_valor_fechado is null
     and not exists (select 1 from public.request_handling h where h.request_id = p_request and h.valor_fechado is not null) then
    raise exception 'informe o valor fechado com o cliente' using errcode = '22023';
  end if;

  insert into public.request_handling as h (
    request_id, etapa, valor_fechado, observacoes, endereco_entrega, entregador_nome, entregador_telefone,
    taxa_entrega, fechado_em, saiu_em, entregue_em, atualizado_por)
  values (
    p_request, p_etapa, p_valor_fechado, nullif(btrim(p_observacoes), ''), nullif(btrim(p_endereco_entrega), ''),
    nullif(btrim(p_entregador_nome), ''), nullif(btrim(p_entregador_telefone), ''), p_taxa_entrega,
    case when p_etapa in ('fechado', 'em_entrega', 'entregue') then now() end,
    case when p_etapa in ('em_entrega', 'entregue') then now() end,
    case when p_etapa = 'entregue' then now() end,
    auth.uid())
  on conflict (request_id) do update set
    etapa = excluded.etapa,
    valor_fechado = coalesce(excluded.valor_fechado, h.valor_fechado),
    observacoes = excluded.observacoes,
    endereco_entrega = excluded.endereco_entrega,
    entregador_nome = excluded.entregador_nome,
    entregador_telefone = excluded.entregador_telefone,
    taxa_entrega = excluded.taxa_entrega,
    fechado_em = case when excluded.etapa in ('fechado', 'em_entrega', 'entregue') then coalesce(h.fechado_em, now()) end,
    saiu_em = case when excluded.etapa in ('em_entrega', 'entregue') then coalesce(h.saiu_em, now()) end,
    entregue_em = case when excluded.etapa = 'entregue' then coalesce(h.entregue_em, now()) end,
    atualizado_por = auth.uid();

  update public.requests r set status = case
      when p_etapa = 'negociando' and r.status = 'publicada' then 'em_negociacao'::public.solicitacao_status
      when p_etapa in ('fechado', 'em_entrega') then 'contratada'::public.solicitacao_status
      when p_etapa = 'entregue' then 'concluida'::public.solicitacao_status
      when p_etapa in ('aguardando', 'perdido') and r.status in ('contratada', 'concluida')
        and not exists (select 1 from public.proposals pr join public.opportunities o on o.id = pr.opportunity_id
                        where o.request_id = r.id and pr.status = 'aceita')
        then 'publicada'::public.solicitacao_status
      else r.status end
  where r.id = p_request;

  perform public.registrar_auditoria('salvar_atendimento', 'requests', p_request::text,
    jsonb_build_object('etapa', p_etapa, 'valor_fechado', p_valor_fechado));
end $$;

-- O que o cliente vê: só a etapa e o primeiro nome do entregador.
create or replace function public.etapa_do_atendimento(p_request uuid)
returns table (etapa public.atendimento_etapa, valor_fechado numeric, entregador text, saiu_em timestamptz, entregue_em timestamptz)
language sql stable security definer set search_path = '' as $$
  select h.etapa, h.valor_fechado, split_part(h.entregador_nome, ' ', 1), h.saiu_em, h.entregue_em
  from public.request_handling h
  join public.requests r on r.id = h.request_id
  where h.request_id = p_request
    and (public.papel_na_organizacao(r.organization_id) is not null or public.eh_admin_plataforma());
$$;

revoke execute on function public.atendimento_do_pedido(uuid),
  public.salvar_atendimento(uuid, public.atendimento_etapa, numeric, text, text, text, text, numeric),
  public.etapa_do_atendimento(uuid) from public, anon;
grant execute on function public.atendimento_do_pedido(uuid),
  public.salvar_atendimento(uuid, public.atendimento_etapa, numeric, text, text, text, text, numeric),
  public.etapa_do_atendimento(uuid) to authenticated, service_role;
