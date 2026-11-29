-- Permissões explícitas para a API de dados.
-- O projeto foi criado com "expor tabelas novas automaticamente" desligado,
-- então cada tabela só fica acessível pelos papéis anon/authenticated com
-- GRANT explícito. As políticas RLS continuam decidindo quais linhas.

grant usage on schema public to anon, authenticated, service_role;
grant usage on schema extensions to anon, authenticated, service_role;

-- Referência pública (leitura)
grant select on public.states, public.cities, public.category_areas, public.categories,
  public.services, public.category_fields, public.platform_settings
  to anon, authenticated;

-- Escrita de referência só pela equipe (a RLS confere o papel de admin)
grant insert, update, delete on public.cities, public.category_areas, public.categories,
  public.services, public.category_fields, public.platform_settings
  to authenticated;

-- Dados de usuários
grant select, update on public.profiles to authenticated;
grant select, insert, update on public.organizations to authenticated;
grant select, insert, update, delete on public.organization_members to authenticated;
grant select, insert, update on public.requests to authenticated;
grant select, insert on public.consents to authenticated;
grant select on public.audit_logs, public.ai_usage to authenticated;
grant select, insert, update, delete on public.platform_admins to authenticated;

-- Funções usadas pelas políticas RLS
grant execute on function public.eh_admin_plataforma(public.admin_papel[]) to anon, authenticated;
grant execute on function public.papel_na_organizacao(uuid) to authenticated;
grant execute on function public.tem_papel(uuid, public.membro_papel[]) to authenticated;
grant execute on function public.registrar_auditoria(text, text, text, jsonb) to authenticated;

-- O servidor (service role) acessa tudo; ele ignora RLS e nunca vai ao navegador.
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;
