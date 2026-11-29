-- Entrega 5: cadastro de fornecedores.
-- Um fornecedor pertence a uma organização (CPF: a organização pessoal; CNPJ: uma organização de empresa).
-- O cadastro começa "em análise"; só a equipe da plataforma aprova, recusa ou suspende.

create type public.fornecedor_status as enum ('em_analise', 'aprovado', 'recusado', 'suspenso');
create type public.fornecedor_pessoa as enum ('fisica', 'juridica');

create table public.suppliers (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null unique references public.organizations (id) on delete cascade,
  pessoa public.fornecedor_pessoa not null,
  nome_publico text not null check (char_length(nome_publico) between 2 and 120),
  documento text not null unique check (documento ~ '^[0-9]{11}$|^[0-9]{14}$'),
  telefone text not null check (telefone ~ '^[0-9]{10,11}$'),
  email_contato text check (email_contato ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  descricao text check (char_length(descricao) <= 1000),
  atende_emergencia boolean not null default false,
  status public.fornecedor_status not null default 'em_analise',
  motivo_status text check (char_length(motivo_status) <= 500),
  analisado_por uuid references auth.users (id) on delete set null,
  analisado_em timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- CPF só com pessoa física, CNPJ só com jurídica.
  check ((pessoa = 'fisica') = (char_length(documento) = 11))
);
create index suppliers_status_idx on public.suppliers (status);

create trigger suppliers_updated_at before update on public.suppliers
  for each row execute function public.definir_updated_at();

create table public.supplier_categories (
  supplier_id uuid not null references public.suppliers (id) on delete cascade,
  category_id integer not null references public.categories (id),
  primary key (supplier_id, category_id)
);
create index supplier_categories_categoria_idx on public.supplier_categories (category_id);

create table public.supplier_areas (
  supplier_id uuid not null references public.suppliers (id) on delete cascade,
  city_id integer not null references public.cities (id),
  raio_km smallint not null default 20 check (raio_km between 1 and 300),
  primary key (supplier_id, city_id)
);
create index supplier_areas_cidade_idx on public.supplier_areas (city_id);

-- Só a equipe muda a situação do cadastro. Para usuários comuns, a situação
-- nasce "em análise" e volta para "em análise" se o documento mudar.
-- Sem security definer: current_user precisa ser o papel de quem chama.
create or replace function public.proteger_situacao_fornecedor()
returns trigger language plpgsql set search_path = '' as $$
begin
  if current_user in ('authenticated', 'anon') and not public.eh_admin_plataforma() then
    if tg_op = 'INSERT' then
      new.status := 'em_analise';
      new.motivo_status := null;
      new.analisado_por := null;
      new.analisado_em := null;
    else
      new.status := old.status;
      new.motivo_status := old.motivo_status;
      new.analisado_por := old.analisado_por;
      new.analisado_em := old.analisado_em;
      if new.documento is distinct from old.documento or new.pessoa is distinct from old.pessoa then
        new.status := 'em_analise';
      end if;
    end if;
  end if;
  return new;
end $$;

create trigger suppliers_proteger_situacao before insert or update on public.suppliers
  for each row execute function public.proteger_situacao_fornecedor();

-- Funções de permissão (security definer evita recursão nas políticas).
create or replace function public.gerencia_fornecedor(fornecedor uuid)
returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select public.tem_papel(s.organization_id, array['proprietario', 'administrador']::public.membro_papel[])
    from public.suppliers s where s.id = fornecedor
  ), false);
$$;

create or replace function public.ve_fornecedor(fornecedor uuid)
returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select public.papel_na_organizacao(s.organization_id) is not null
    from public.suppliers s where s.id = fornecedor
  ), false);
$$;

-- Cadastro completo numa só transação: organização (quando CNPJ), fornecedor,
-- categorias e área de atendimento. Roda com as permissões de quem chama (RLS vale).
create or replace function public.cadastrar_fornecedor(
  p_pessoa public.fornecedor_pessoa,
  p_nome_publico text,
  p_documento text,
  p_telefone text,
  p_email_contato text,
  p_descricao text,
  p_atende_emergencia boolean,
  p_categorias integer[],
  p_cidade integer,
  p_raio_km smallint
) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare
  v_usuario uuid := auth.uid();
  v_org uuid;
  v_fornecedor uuid := gen_random_uuid();
begin
  if v_usuario is null then
    raise exception 'login necessário' using errcode = '42501';
  end if;
  if coalesce(array_length(p_categorias, 1), 0) = 0 then
    raise exception 'escolha ao menos uma categoria' using errcode = '22023';
  end if;
  if exists (
    select 1 from public.suppliers s
    join public.organization_members m on m.organization_id = s.organization_id
    where m.user_id = v_usuario and m.papel = 'proprietario'
  ) then
    raise exception 'já existe um cadastro de fornecedor nesta conta' using errcode = '23505';
  end if;

  if p_pessoa = 'fisica' then
    select o.id into v_org from public.organizations o
    where o.criada_por = v_usuario and o.tipo = 'pessoal';
  else
    v_org := gen_random_uuid();
    insert into public.organizations (id, nome, tipo, documento, city_id, criada_por)
    values (v_org, p_nome_publico, 'empresa', p_documento, p_cidade, v_usuario);
  end if;
  if v_org is null then
    raise exception 'organização não encontrada' using errcode = 'P0002';
  end if;

  insert into public.suppliers (id, organization_id, pessoa, nome_publico, documento, telefone, email_contato, descricao, atende_emergencia)
  values (v_fornecedor, v_org, p_pessoa, p_nome_publico, p_documento, p_telefone,
          nullif(p_email_contato, ''), nullif(p_descricao, ''), coalesce(p_atende_emergencia, false));

  insert into public.supplier_categories (supplier_id, category_id)
  select v_fornecedor, c from unnest(p_categorias) as c;

  insert into public.supplier_areas (supplier_id, city_id, raio_km)
  values (v_fornecedor, p_cidade, p_raio_km);

  return v_fornecedor;
end $$;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.suppliers enable row level security;
alter table public.supplier_categories enable row level security;
alter table public.supplier_areas enable row level security;

-- Nesta etapa só a própria organização e a equipe veem o cadastro.
-- Compradores passarão a ver dados públicos de fornecedores aprovados junto com as propostas.
create policy "organização vê seu cadastro" on public.suppliers for select to authenticated
  using (public.papel_na_organizacao(organization_id) is not null or public.eh_admin_plataforma());
create policy "gestores cadastram" on public.suppliers for insert to authenticated
  with check (public.tem_papel(organization_id, array['proprietario', 'administrador']::public.membro_papel[]));
create policy "gestores e equipe editam" on public.suppliers for update to authenticated
  using (
    public.tem_papel(organization_id, array['proprietario', 'administrador']::public.membro_papel[])
    or public.eh_admin_plataforma()
  )
  with check (
    public.tem_papel(organization_id, array['proprietario', 'administrador']::public.membro_papel[])
    or public.eh_admin_plataforma()
  );
create policy "proprietário remove" on public.suppliers for delete to authenticated
  using (public.tem_papel(organization_id, array['proprietario']::public.membro_papel[]));

create policy "vê categorias do cadastro" on public.supplier_categories for select to authenticated
  using (public.ve_fornecedor(supplier_id) or public.eh_admin_plataforma());
create policy "gestores escolhem categorias" on public.supplier_categories for insert to authenticated
  with check (public.gerencia_fornecedor(supplier_id));
create policy "gestores removem categorias" on public.supplier_categories for delete to authenticated
  using (public.gerencia_fornecedor(supplier_id));

create policy "vê áreas do cadastro" on public.supplier_areas for select to authenticated
  using (public.ve_fornecedor(supplier_id) or public.eh_admin_plataforma());
create policy "gestores definem áreas" on public.supplier_areas for insert to authenticated
  with check (public.gerencia_fornecedor(supplier_id));
create policy "gestores alteram áreas" on public.supplier_areas for update to authenticated
  using (public.gerencia_fornecedor(supplier_id))
  with check (public.gerencia_fornecedor(supplier_id));
create policy "gestores removem áreas" on public.supplier_areas for delete to authenticated
  using (public.gerencia_fornecedor(supplier_id));

-- ---------------------------------------------------------------------------
-- Permissões da API (o projeto não expõe tabelas novas automaticamente)
-- ---------------------------------------------------------------------------
grant select, insert, update, delete on public.suppliers, public.supplier_categories, public.supplier_areas
  to authenticated;
grant all on public.suppliers, public.supplier_categories, public.supplier_areas to service_role;
grant execute on function public.gerencia_fornecedor(uuid), public.ve_fornecedor(uuid) to authenticated, service_role;
revoke execute on function public.cadastrar_fornecedor(public.fornecedor_pessoa, text, text, text, text, text, boolean, integer[], integer, smallint) from public, anon;
grant execute on function public.cadastrar_fornecedor(public.fornecedor_pessoa, text, text, text, text, text, boolean, integer[], integer, smallint)
  to authenticated, service_role;
