-- Resolve Aí: base de identidade, organizações, catálogo, geografia e solicitações.
-- Toda tabela do schema public tem RLS ligada. Regras de acesso ficam no banco,
-- não só na interface.

create schema if not exists extensions;
create extension if not exists postgis with schema extensions;

-- ---------------------------------------------------------------------------
-- Tipos
-- ---------------------------------------------------------------------------
create type public.organizacao_tipo as enum (
  'pessoal', 'empresa', 'mei', 'igreja', 'escola', 'associacao', 'condominio', 'produtor_rural', 'outro'
);

create type public.membro_papel as enum ('proprietario', 'administrador', 'comprador', 'vendedor', 'visualizador');

create type public.admin_papel as enum ('admin', 'moderador');

create type public.solicitacao_tipo as enum ('produto', 'servico', 'produto_e_servico', 'projeto');
create type public.solicitacao_urgencia as enum ('imediata', 'hoje', 'esta_semana', 'este_mes', 'sem_pressa');
create type public.solicitacao_modalidade as enum ('presencial', 'remoto', 'entrega', 'indiferente');
create type public.solicitacao_status as enum (
  'rascunho', 'publicada', 'em_negociacao', 'contratada', 'concluida', 'cancelada'
);

-- ---------------------------------------------------------------------------
-- Utilidades
-- ---------------------------------------------------------------------------
create or replace function public.definir_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- ---------------------------------------------------------------------------
-- Equipe da plataforma
-- ---------------------------------------------------------------------------
create table public.platform_admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  papel public.admin_papel not null default 'moderador',
  created_at timestamptz not null default now()
);

create or replace function public.eh_admin_plataforma(papeis public.admin_papel[] default array['admin', 'moderador']::public.admin_papel[])
returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.platform_admins a
    where a.user_id = auth.uid() and a.papel = any (papeis)
  );
$$;

-- ---------------------------------------------------------------------------
-- Perfis
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  nome text check (char_length(nome) <= 120),
  telefone text check (telefone ~ '^\+?[0-9]{10,15}$'),
  telefone_verificado_em timestamptz,
  avatar_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.definir_updated_at();

-- ---------------------------------------------------------------------------
-- Geografia (códigos IBGE)
-- ---------------------------------------------------------------------------
create table public.states (
  id smallint primary key,
  sigla char(2) not null unique,
  nome text not null
);

create table public.cities (
  id integer primary key,
  state_id smallint not null references public.states (id),
  nome text not null,
  ativa boolean not null default false,
  centro extensions.geography (point, 4326)
);
create index cities_state_idx on public.cities (state_id);

-- ---------------------------------------------------------------------------
-- Organizações
-- ---------------------------------------------------------------------------
create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (char_length(nome) between 1 and 160),
  tipo public.organizacao_tipo not null,
  documento text check (documento ~ '^[0-9]{11}$|^[0-9]{14}$'),
  city_id integer references public.cities (id),
  criada_por uuid not null references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
-- Cada pessoa tem exatamente uma organização pessoal.
create unique index organizations_pessoal_unica on public.organizations (criada_por) where tipo = 'pessoal';

create trigger organizations_updated_at before update on public.organizations
  for each row execute function public.definir_updated_at();

create table public.organization_members (
  organization_id uuid not null references public.organizations (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  papel public.membro_papel not null,
  created_at timestamptz not null default now(),
  primary key (organization_id, user_id)
);
create index organization_members_user_idx on public.organization_members (user_id);

-- Funções de permissão (security definer evita recursão nas políticas).
create or replace function public.papel_na_organizacao(org uuid)
returns public.membro_papel
language sql stable security definer set search_path = '' as $$
  select m.papel from public.organization_members m
  where m.organization_id = org and m.user_id = auth.uid();
$$;

create or replace function public.tem_papel(org uuid, papeis public.membro_papel[])
returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(public.papel_na_organizacao(org) = any (papeis), false);
$$;

-- Quem cria uma organização vira proprietário dela.
create or replace function public.adicionar_criador_como_proprietario()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.organization_members (organization_id, user_id, papel)
  values (new.id, new.criada_por, 'proprietario');
  return new;
end $$;

create trigger organizations_criador_proprietario after insert on public.organizations
  for each row execute function public.adicionar_criador_como_proprietario();

-- Novo usuário: cria perfil e organização pessoal.
create or replace function public.ao_criar_usuario()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, nome)
  values (new.id, nullif(left(coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', ''), 120), ''));

  insert into public.organizations (nome, tipo, criada_por)
  values ('Pessoal', 'pessoal', new.id);
  return new;
end $$;

create trigger ao_criar_usuario after insert on auth.users
  for each row execute function public.ao_criar_usuario();

-- ---------------------------------------------------------------------------
-- Catálogo (área > categoria > serviço), editável pelo admin
-- ---------------------------------------------------------------------------
create table public.category_areas (
  id smallint generated always as identity primary key,
  slug text not null unique check (slug ~ '^[a-z0-9-]+$'),
  nome text not null,
  ordem smallint not null default 0,
  ativa boolean not null default true
);

create table public.categories (
  id integer generated always as identity primary key,
  area_id smallint not null references public.category_areas (id),
  slug text not null unique check (slug ~ '^[a-z0-9-]+$'),
  nome text not null,
  descricao text,
  ordem smallint not null default 0,
  ativa boolean not null default true
);
create index categories_area_idx on public.categories (area_id);

create table public.services (
  id integer generated always as identity primary key,
  category_id integer not null references public.categories (id),
  slug text not null check (slug ~ '^[a-z0-9-]+$'),
  nome text not null,
  ativa boolean not null default true,
  unique (category_id, slug)
);

-- Perguntas e campos específicos por categoria (JSON Schema).
create table public.category_fields (
  category_id integer primary key references public.categories (id) on delete cascade,
  esquema jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Solicitações (demandas)
-- ---------------------------------------------------------------------------
create table public.requests (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id),
  criado_por uuid not null references auth.users (id),
  parent_request_id uuid references public.requests (id),
  resumo text not null check (char_length(resumo) between 3 and 300),
  descricao_original text not null check (char_length(descricao_original) <= 4000),
  tipo public.solicitacao_tipo not null,
  category_id integer references public.categories (id),
  categoria_sugerida text,
  urgencia public.solicitacao_urgencia,
  quantidade numeric check (quantidade > 0),
  quantidade_unidade text,
  orcamento_min numeric check (orcamento_min >= 0),
  orcamento_max numeric check (orcamento_max >= 0),
  prazo text,
  city_id integer references public.cities (id),
  bairro text,
  local_aproximado extensions.geography (point, 4326),
  modalidade public.solicitacao_modalidade,
  detalhes jsonb not null default '{}'::jsonb,
  status public.solicitacao_status not null default 'rascunho',
  publicada_em timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (orcamento_min is null or orcamento_max is null or orcamento_min <= orcamento_max)
);
create index requests_org_idx on public.requests (organization_id);
create index requests_status_idx on public.requests (status, category_id, city_id);

create trigger requests_updated_at before update on public.requests
  for each row execute function public.definir_updated_at();

-- ---------------------------------------------------------------------------
-- LGPD, auditoria e configurações
-- ---------------------------------------------------------------------------
create table public.consents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  tipo text not null check (tipo in ('termos', 'privacidade', 'compartilhar_contato', 'localizacao', 'marketing')),
  referencia_id uuid,
  versao text,
  concedido boolean not null,
  created_at timestamptz not null default now()
);
create index consents_user_idx on public.consents (user_id, tipo);

create table public.audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid,
  acao text not null,
  entidade text not null,
  entidade_id text,
  dados jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index audit_logs_entidade_idx on public.audit_logs (entidade, entidade_id);

create or replace function public.registrar_auditoria(acao text, entidade text, entidade_id text, dados jsonb default '{}'::jsonb)
returns void language sql security definer set search_path = '' as $$
  insert into public.audit_logs (actor_id, acao, entidade, entidade_id, dados)
  values (auth.uid(), acao, entidade, entidade_id, coalesce(dados, '{}'::jsonb));
$$;

-- Preços, comissões e limites ajustáveis sem mudar código.
create table public.platform_settings (
  chave text primary key check (chave ~ '^[a-z0-9_.]+$'),
  valor jsonb not null,
  descricao text,
  publica boolean not null default false,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id)
);

create trigger platform_settings_updated_at before update on public.platform_settings
  for each row execute function public.definir_updated_at();

-- Custo de IA por chamada (painel admin).
create table public.ai_usage (
  id bigint generated always as identity primary key,
  user_id uuid references auth.users (id) on delete set null,
  provedor text not null,
  modelo text not null,
  finalidade text not null,
  tokens_entrada integer not null default 0,
  tokens_saida integer not null default 0,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.platform_admins enable row level security;
alter table public.profiles enable row level security;
alter table public.states enable row level security;
alter table public.cities enable row level security;
alter table public.organizations enable row level security;
alter table public.organization_members enable row level security;
alter table public.category_areas enable row level security;
alter table public.categories enable row level security;
alter table public.services enable row level security;
alter table public.category_fields enable row level security;
alter table public.requests enable row level security;
alter table public.consents enable row level security;
alter table public.audit_logs enable row level security;
alter table public.platform_settings enable row level security;
alter table public.ai_usage enable row level security;

-- Equipe
create policy "admin lê equipe" on public.platform_admins for select to authenticated
  using (user_id = auth.uid() or public.eh_admin_plataforma(array['admin']::public.admin_papel[]));
create policy "admin gerencia equipe" on public.platform_admins for all to authenticated
  using (public.eh_admin_plataforma(array['admin']::public.admin_papel[]))
  with check (public.eh_admin_plataforma(array['admin']::public.admin_papel[]));

-- Perfis: cada um vê e edita o próprio; equipe vê todos.
create policy "perfil próprio" on public.profiles for select to authenticated
  using (id = auth.uid() or public.eh_admin_plataforma());
create policy "edita perfil próprio" on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- Dados públicos de referência
create policy "leitura pública" on public.states for select to anon, authenticated using (true);
create policy "leitura pública" on public.cities for select to anon, authenticated using (true);
create policy "leitura pública" on public.category_areas for select to anon, authenticated
  using (ativa or public.eh_admin_plataforma());
create policy "leitura pública" on public.categories for select to anon, authenticated
  using (ativa or public.eh_admin_plataforma());
create policy "leitura pública" on public.services for select to anon, authenticated
  using (ativa or public.eh_admin_plataforma());
create policy "leitura pública" on public.category_fields for select to anon, authenticated using (true);

create policy "admin edita" on public.cities for all to authenticated
  using (public.eh_admin_plataforma(array['admin']::public.admin_papel[]))
  with check (public.eh_admin_plataforma(array['admin']::public.admin_papel[]));
create policy "admin edita" on public.category_areas for all to authenticated
  using (public.eh_admin_plataforma(array['admin']::public.admin_papel[]))
  with check (public.eh_admin_plataforma(array['admin']::public.admin_papel[]));
create policy "admin edita" on public.categories for all to authenticated
  using (public.eh_admin_plataforma(array['admin']::public.admin_papel[]))
  with check (public.eh_admin_plataforma(array['admin']::public.admin_papel[]));
create policy "admin edita" on public.services for all to authenticated
  using (public.eh_admin_plataforma(array['admin']::public.admin_papel[]))
  with check (public.eh_admin_plataforma(array['admin']::public.admin_papel[]));
create policy "admin edita" on public.category_fields for all to authenticated
  using (public.eh_admin_plataforma(array['admin']::public.admin_papel[]))
  with check (public.eh_admin_plataforma(array['admin']::public.admin_papel[]));

-- Organizações: só membros (e a equipe) enxergam.
create policy "membros veem" on public.organizations for select to authenticated
  using (public.papel_na_organizacao(id) is not null or public.eh_admin_plataforma());
create policy "usuário cria organização" on public.organizations for insert to authenticated
  with check (criada_por = auth.uid() and tipo <> 'pessoal');
create policy "gestores editam" on public.organizations for update to authenticated
  using (public.tem_papel(id, array['proprietario', 'administrador']::public.membro_papel[]))
  with check (public.tem_papel(id, array['proprietario', 'administrador']::public.membro_papel[]));

-- Membros: membros veem a lista; proprietário gerencia todos;
-- administrador gerencia quem não é proprietário; ninguém se adiciona sozinho.
create policy "membros veem membros" on public.organization_members for select to authenticated
  using (public.papel_na_organizacao(organization_id) is not null or public.eh_admin_plataforma());
create policy "gestores adicionam" on public.organization_members for insert to authenticated
  with check (
    public.tem_papel(organization_id, array['proprietario']::public.membro_papel[])
    or (papel <> 'proprietario' and public.tem_papel(organization_id, array['administrador']::public.membro_papel[]))
  );
create policy "gestores alteram" on public.organization_members for update to authenticated
  using (
    public.tem_papel(organization_id, array['proprietario']::public.membro_papel[])
    or (papel <> 'proprietario' and public.tem_papel(organization_id, array['administrador']::public.membro_papel[]))
  )
  with check (
    public.tem_papel(organization_id, array['proprietario']::public.membro_papel[])
    or (papel <> 'proprietario' and public.tem_papel(organization_id, array['administrador']::public.membro_papel[]))
  );
create policy "gestores removem ou membro sai" on public.organization_members for delete to authenticated
  using (
    (user_id = auth.uid() and papel <> 'proprietario')
    or public.tem_papel(organization_id, array['proprietario']::public.membro_papel[])
    or (papel <> 'proprietario' and public.tem_papel(organization_id, array['administrador']::public.membro_papel[]))
  );

-- Solicitações: só a organização dona (e a equipe) enxerga nesta etapa.
-- Fornecedores passarão a ver por meio de oportunidades, com dados mínimos.
create policy "organização vê suas solicitações" on public.requests for select to authenticated
  using (public.papel_na_organizacao(organization_id) is not null or public.eh_admin_plataforma());
create policy "compradores criam" on public.requests for insert to authenticated
  with check (
    criado_por = auth.uid()
    and public.tem_papel(organization_id, array['proprietario', 'administrador', 'comprador']::public.membro_papel[])
  );
create policy "compradores editam" on public.requests for update to authenticated
  using (public.tem_papel(organization_id, array['proprietario', 'administrador', 'comprador']::public.membro_papel[]))
  with check (public.tem_papel(organization_id, array['proprietario', 'administrador', 'comprador']::public.membro_papel[]));

-- Consentimentos: só o próprio usuário registra e lê.
create policy "consentimento próprio" on public.consents for select to authenticated
  using (user_id = auth.uid() or public.eh_admin_plataforma(array['admin']::public.admin_papel[]));
create policy "registra consentimento próprio" on public.consents for insert to authenticated
  with check (user_id = auth.uid());

-- Auditoria: só leitura pela equipe; escrita apenas por registrar_auditoria().
create policy "admin lê auditoria" on public.audit_logs for select to authenticated
  using (public.eh_admin_plataforma(array['admin']::public.admin_papel[]));

-- Configurações: públicas para todos; o resto só admin.
create policy "configurações públicas" on public.platform_settings for select to anon, authenticated
  using (publica or public.eh_admin_plataforma(array['admin']::public.admin_papel[]));
create policy "admin edita configurações" on public.platform_settings for all to authenticated
  using (public.eh_admin_plataforma(array['admin']::public.admin_papel[]))
  with check (public.eh_admin_plataforma(array['admin']::public.admin_papel[]));

-- Uso de IA: gravado pelo servidor (service role); lido pela equipe.
create policy "admin lê uso de IA" on public.ai_usage for select to authenticated
  using (public.eh_admin_plataforma(array['admin']::public.admin_papel[]));

-- Funções internas não devem ser chamadas diretamente pelo cliente.
revoke execute on function public.ao_criar_usuario() from public, anon, authenticated;
revoke execute on function public.adicionar_criador_como_proprietario() from public, anon, authenticated;
revoke execute on function public.registrar_auditoria(text, text, text, jsonb) from public, anon;
