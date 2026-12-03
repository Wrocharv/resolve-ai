-- API externa e conector MCP (/api/v1 e /api/mcp).
--
-- O servidor do site fala com o banco usando a chave de serviço, depois de
-- conferir a chave de acesso (Leitura, Escrita ou Administrador) da API.
-- As funções da equipe (salvar atendimento, analisar fornecedor) exigem
-- "ser da equipe"; aqui o servidor passa a contar como equipe também.
--
-- Isso não abre nada novo: a chave de serviço já ignora as regras RLS e
-- nunca sai do servidor. Para quem usa o site (anon/authenticated) nada muda.

create or replace function public.eh_admin_plataforma(papeis public.admin_papel[] default array['admin', 'moderador']::public.admin_papel[])
returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.platform_admins a
    where a.user_id = auth.uid() and a.papel = any (papeis)
  )
  or coalesce(nullif(current_setting('request.jwt.claim.role', true), ''),
              nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role', '') = 'service_role';
$$;
