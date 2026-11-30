-- Convites a prestadores encontrados no Google Maps (Etapa 1, envio manual).
-- A equipe busca prestadores da cidade para um pedido, inclusive quem ainda não
-- está cadastrado, e manda o convite pelo próprio WhatsApp com a mensagem pronta.
-- O cliente vê só quantos foram encontrados e convidados, nunca nome ou telefone:
-- o contato acontece pela plataforma e respeita a taxa por cliente fechado.
--
-- Dados do Google: só o place_id pode ser guardado sem prazo. Nome, telefone,
-- endereço e nota são apagados depois de 30 dias (limpar_convites_antigos).

create type public.convite_status as enum ('encontrado', 'convidado', 'sem_whatsapp', 'pediu_sair');

-- Uma busca por pedido (a equipe pode refazer; a última vale).
create table public.prospect_searches (
  request_id uuid primary key references public.requests (id) on delete cascade,
  termo text not null check (char_length(termo) between 2 and 200),
  encontrados integer not null default 0,
  buscado_por uuid references auth.users (id),
  buscado_em timestamptz not null default now()
);

create table public.prospects (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.requests (id) on delete cascade,
  place_id text not null check (char_length(place_id) between 1 and 300),
  nome text check (char_length(nome) <= 200),
  telefone text check (telefone ~ '^[0-9]{10,13}$'),
  endereco text check (char_length(endereco) <= 300),
  nota numeric(2, 1) check (nota between 0 and 5),
  avaliacoes integer check (avaliacoes >= 0),
  distancia_km numeric(6, 1) check (distancia_km >= 0),
  maps_url text check (maps_url ~ '^https://'),
  ordem smallint not null default 0,
  status public.convite_status not null default 'encontrado',
  atualizado_por uuid references auth.users (id),
  convidado_em timestamptz,
  created_at timestamptz not null default now(),
  unique (request_id, place_id)
);
create index prospects_request_idx on public.prospects (request_id, ordem);

-- Quem pediu para não receber mais convites. Fica só o place_id.
create table public.prospect_optouts (
  place_id text primary key,
  created_at timestamptz not null default now()
);

alter table public.prospect_searches enable row level security;
alter table public.prospects enable row level security;
alter table public.prospect_optouts enable row level security;

-- Só a equipe lê; ninguém escreve direto (as funções abaixo fazem isso).
create policy "equipe lê" on public.prospect_searches for select to authenticated using (public.eh_admin_plataforma());
create policy "equipe lê" on public.prospects for select to authenticated using (public.eh_admin_plataforma());
create policy "equipe lê" on public.prospect_optouts for select to authenticated using (public.eh_admin_plataforma());

grant select on public.prospect_searches, public.prospects, public.prospect_optouts to authenticated;
grant all on public.prospect_searches, public.prospects, public.prospect_optouts to service_role;

-- Quem pode gerir convites: a equipe, ou o servidor do site (chave de serviço),
-- que faz a busca sozinho assim que o pedido é publicado.
create or replace function public.pode_gerir_convites()
returns boolean
language sql stable security definer set search_path = '' as $$
  select public.eh_admin_plataforma()
      or coalesce(nullif(current_setting('request.jwt.claim.role', true), ''),
                  nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role', '') = 'service_role';
$$;

-- Apaga os dados do Google com mais de 30 dias, mantendo place_id e situação.
create or replace function public.limpar_convites_antigos()
returns integer
language sql security definer set search_path = '' as $$
  with limpos as (
    update public.prospects
       set nome = null, telefone = null, endereco = null, nota = null, avaliacoes = null, maps_url = null
     where created_at < now() - interval '30 days' and (nome is not null or telefone is not null)
    returning 1
  )
  select count(*)::int from limpos;
$$;

-- Pedidos abertos para a equipe convidar prestadores.
create or replace function public.painel_convites()
returns table (
  request_id uuid,
  resumo text,
  categoria text,
  cidade text,
  cidade_lat double precision,
  cidade_lng double precision,
  urgencia public.solicitacao_urgencia,
  publicada_em timestamptz,
  termo_sugerido text,
  termo_buscado text,
  buscado_em timestamptz,
  encontrados integer,
  convidados integer,
  fornecedores_avisados integer,
  propostas integer
)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.pode_gerir_convites() then
    raise exception 'só a equipe acessa o painel' using errcode = '42501';
  end if;
  return query
  select r.id, r.resumo, coalesce(c.nome, r.categoria_sugerida), ci.nome,
         extensions.st_y(ci.centro::extensions.geometry), extensions.st_x(ci.centro::extensions.geometry),
         r.urgencia, r.publicada_em,
         nullif(r.detalhes ->> 'termo_busca', ''),
         ps.termo, ps.buscado_em,
         (select count(*)::int from public.prospects p where p.request_id = r.id),
         (select count(*)::int from public.prospects p where p.request_id = r.id and p.status = 'convidado'),
         (select count(*)::int from public.opportunities o where o.request_id = r.id),
         (select count(*)::int from public.proposals pr join public.opportunities o on o.id = pr.opportunity_id
           where o.request_id = r.id)
  from public.requests r
  left join public.categories c on c.id = r.category_id
  left join public.cities ci on ci.id = r.city_id
  left join public.prospect_searches ps on ps.request_id = r.id
  where r.status in ('publicada', 'em_negociacao')
    and r.publicada_em > now() - interval '30 days'
  order by (ps.request_id is null) desc, r.publicada_em desc;
end $$;

-- Grava o resultado de uma busca. p_itens: lista JSON com place_id, nome, telefone,
-- endereco, nota, avaliacoes, distancia_km e maps_url, já na ordem de recomendação.
-- Quem pediu para sair não volta; quem já estava na lista mantém a situação.
create or replace function public.registrar_busca_prestadores(p_request uuid, p_termo text, p_itens jsonb)
returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_termo text := btrim(p_termo);
  v_total integer;
begin
  if not public.pode_gerir_convites() then
    raise exception 'só a equipe busca prestadores' using errcode = '42501';
  end if;
  if jsonb_typeof(p_itens) is distinct from 'array' or jsonb_array_length(p_itens) > 20 then
    raise exception 'lista inválida' using errcode = '22023';
  end if;
  if not exists (select 1 from public.requests r where r.id = p_request and r.status in ('publicada', 'em_negociacao')) then
    raise exception 'pedido não está aberto' using errcode = '22023';
  end if;

  perform public.limpar_convites_antigos();

  insert into public.prospect_searches as ps (request_id, termo, buscado_por)
  values (p_request, v_termo, auth.uid())
  on conflict (request_id) do update set termo = excluded.termo, buscado_por = excluded.buscado_por, buscado_em = now();

  insert into public.prospects as p (request_id, place_id, nome, telefone, endereco, nota, avaliacoes, distancia_km, maps_url, ordem)
  select p_request, i.place_id, left(i.nome, 200), i.telefone, left(i.endereco, 300), i.nota, i.avaliacoes,
         i.distancia_km, i.maps_url, (e.ord - 1)::smallint
  from jsonb_array_elements(p_itens) with ordinality as e(item, ord)
  cross join lateral jsonb_to_record(e.item) as i(
    place_id text, nome text, telefone text, endereco text, nota numeric, avaliacoes integer,
    distancia_km numeric, maps_url text)
  where i.place_id is not null
    and not exists (select 1 from public.prospect_optouts o where o.place_id = i.place_id)
  on conflict (request_id, place_id) do update
    set nome = excluded.nome, telefone = excluded.telefone, endereco = excluded.endereco, nota = excluded.nota,
        avaliacoes = excluded.avaliacoes, distancia_km = excluded.distancia_km, maps_url = excluded.maps_url,
        ordem = excluded.ordem;

  select count(*)::int into v_total from public.prospects p where p.request_id = p_request;
  update public.prospect_searches set encontrados = v_total where request_id = p_request;

  perform public.registrar_auditoria('buscar_prestadores', 'requests', p_request::text,
    jsonb_build_object('termo', v_termo, 'encontrados', v_total));
  return v_total;
end $$;

-- Marca a situação de um prestador da lista. "pediu_sair" vale para todos os pedidos.
create or replace function public.marcar_convite(p_prospect uuid, p_status public.convite_status)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_place text;
begin
  if not public.eh_admin_plataforma() then
    raise exception 'só a equipe marca convites' using errcode = '42501';
  end if;
  update public.prospects
     set status = p_status,
         atualizado_por = auth.uid(),
         convidado_em = case when p_status = 'convidado' then coalesce(convidado_em, now()) else convidado_em end
   where id = p_prospect
  returning place_id into v_place;
  if v_place is null then
    raise exception 'prestador não encontrado' using errcode = 'P0002';
  end if;
  if p_status = 'pediu_sair' then
    insert into public.prospect_optouts (place_id) values (v_place) on conflict do nothing;
    update public.prospects set status = 'pediu_sair', telefone = null where place_id = v_place;
  end if;
end $$;

-- O que o cliente vê no pedido: só os números, nunca quem foi convidado.
create or replace function public.resumo_convites(p_request uuid)
returns table (buscado boolean, encontrados integer, convidados integer)
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.prospect_searches ps where ps.request_id = r.id),
         (select count(*)::int from public.prospects p where p.request_id = r.id and p.status <> 'pediu_sair'),
         (select count(*)::int from public.prospects p where p.request_id = r.id and p.status = 'convidado')
  from public.requests r
  where r.id = p_request
    and (public.papel_na_organizacao(r.organization_id) is not null or public.eh_admin_plataforma());
$$;

revoke execute on function public.limpar_convites_antigos(),
  public.pode_gerir_convites(),
  public.painel_convites(),
  public.registrar_busca_prestadores(uuid, text, jsonb),
  public.marcar_convite(uuid, public.convite_status),
  public.resumo_convites(uuid) from public, anon;
grant execute on function public.pode_gerir_convites(),
  public.painel_convites(),
  public.registrar_busca_prestadores(uuid, text, jsonb),
  public.marcar_convite(uuid, public.convite_status),
  public.resumo_convites(uuid) to authenticated, service_role;
grant execute on function public.limpar_convites_antigos() to service_role;
