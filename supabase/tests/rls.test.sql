-- Testes de acesso indevido (pgTAP). Cada cenário entra como um usuário
-- autenticado diferente e confere o que ele pode ou não ver e alterar.
begin;
select plan(28);

-- Usuários de teste (os gatilhos criam perfil e organização pessoal).
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000000a', 'ana@teste.local', '{"full_name": "Ana"}'),
  ('00000000-0000-0000-0000-00000000000b', 'bruno@teste.local', '{"full_name": "Bruno"}'),
  ('00000000-0000-0000-0000-00000000000c', 'carla@teste.local', '{}'),
  ('00000000-0000-0000-0000-0000000000ad', 'admin@teste.local', '{}');
insert into public.platform_admins (user_id, papel) values ('00000000-0000-0000-0000-0000000000ad', 'admin');

select is((select count(*)::int from public.profiles), 4, 'cada usuário ganha um perfil');
select is((select nome from public.profiles where id = '00000000-0000-0000-0000-00000000000a'), 'Ana', 'nome vem do cadastro');
select is((select count(*)::int from public.organizations where tipo = 'pessoal'), 4, 'cada usuário ganha uma organização pessoal');
select is(
  (select papel::text from public.organization_members m join public.organizations o on o.id = m.organization_id
   where o.criada_por = '00000000-0000-0000-0000-00000000000a'),
  'proprietario', 'criador é proprietário da organização pessoal');

create temp table ids as
select
  (select id from public.organizations where criada_por = '00000000-0000-0000-0000-00000000000a' and tipo = 'pessoal') as org_ana,
  (select id from public.organizations where criada_por = '00000000-0000-0000-0000-00000000000b' and tipo = 'pessoal') as org_bruno;
grant select on ids to authenticated, anon;

-- ---------------------------------------------------------------- Ana
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', true);

select lives_ok(
  $$ insert into public.requests (organization_id, criado_por, resumo, descricao_original, tipo, city_id)
     select org_ana, '00000000-0000-0000-0000-00000000000a', 'Conserto de geladeira', 'Minha geladeira parou', 'servico', 5218805 from ids $$,
  'Ana cria solicitação na própria organização');

select throws_ok(
  $$ insert into public.requests (organization_id, criado_por, resumo, descricao_original, tipo)
     select org_bruno, '00000000-0000-0000-0000-00000000000a', 'Invasão', 'Tentativa', 'servico' from ids $$,
  '42501', null, 'Ana não cria solicitação na organização de Bruno');

select throws_ok(
  $$ insert into public.requests (organization_id, criado_por, resumo, descricao_original, tipo)
     select org_ana, '00000000-0000-0000-0000-00000000000b', 'Falsificado', 'Autor falso', 'servico' from ids $$,
  '42501', null, 'Ana não cria solicitação em nome de outra pessoa');

select throws_ok(
  $$ insert into public.organizations (nome, tipo, criada_por) values ('Pessoal 2', 'pessoal', '00000000-0000-0000-0000-00000000000a') $$,
  '42501', null, 'ninguém cria uma segunda organização pessoal pelo cliente');

select lives_ok(
  $$ insert into public.organizations (nome, tipo, criada_por) values ('Igreja Esperança', 'igreja', '00000000-0000-0000-0000-00000000000a') $$,
  'Ana cria uma organização institucional');

select is(
  (select papel::text from public.organization_members m join public.organizations o on o.id = m.organization_id
   where o.nome = 'Igreja Esperança' and m.user_id = '00000000-0000-0000-0000-00000000000a'),
  'proprietario', 'Ana vira proprietária da igreja');

select lives_ok(
  $$ insert into public.organization_members (organization_id, user_id, papel)
     select id, '00000000-0000-0000-0000-00000000000b', 'visualizador' from public.organizations where nome = 'Igreja Esperança' $$,
  'Ana adiciona Bruno como visualizador da igreja');

select lives_ok(
  $$ insert into public.organization_members (organization_id, user_id, papel)
     select id, '00000000-0000-0000-0000-00000000000c', 'administrador' from public.organizations where nome = 'Igreja Esperança' $$,
  'Ana adiciona Carla como administradora da igreja');

select lives_ok(
  $$ insert into public.requests (organization_id, criado_por, resumo, descricao_original, tipo, quantidade, quantidade_unidade)
     select id, '00000000-0000-0000-0000-00000000000a', '300 cadeiras para a igreja', 'Preciso de 300 cadeiras', 'produto', 300, 'cadeiras'
     from public.organizations where nome = 'Igreja Esperança' $$,
  'Ana cria solicitação em nome da igreja');

select lives_ok(
  $$ insert into public.consents (user_id, tipo, versao, concedido) values ('00000000-0000-0000-0000-00000000000a', 'termos', 'v1', true) $$,
  'Ana registra o próprio consentimento');
select throws_ok(
  $$ insert into public.consents (user_id, tipo, versao, concedido) values ('00000000-0000-0000-0000-00000000000b', 'termos', 'v1', true) $$,
  '42501', null, 'Ana não registra consentimento em nome de Bruno');

-- ---------------------------------------------------------------- Bruno
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', true);

select is((select count(*)::int from public.requests where resumo = 'Conserto de geladeira'), 0,
  'Bruno não vê a solicitação pessoal de Ana');
select is((select count(*)::int from public.requests where resumo = '300 cadeiras para a igreja'), 1,
  'Bruno vê a solicitação da igreja da qual é membro');
select is((select count(*)::int from public.organizations o join ids on o.id = ids.org_ana), 0,
  'Bruno não vê a organização pessoal de Ana');
select is((select count(*)::int from public.profiles where id = '00000000-0000-0000-0000-00000000000a'), 0,
  'Bruno não vê o perfil de Ana');

select throws_ok(
  $$ insert into public.requests (organization_id, criado_por, resumo, descricao_original, tipo)
     select id, '00000000-0000-0000-0000-00000000000b', 'Sem permissão', 'Visualizador tentando criar', 'servico'
     from public.organizations where nome = 'Igreja Esperança' $$,
  '42501', null, 'visualizador não cria solicitação pela igreja');

select throws_ok(
  $$ insert into public.organization_members (organization_id, user_id, papel)
     select org_ana, '00000000-0000-0000-0000-00000000000b', 'proprietario' from ids $$,
  '42501', null, 'Bruno não se adiciona à organização de Ana');

update public.organization_members set papel = 'proprietario'
  where user_id = '00000000-0000-0000-0000-00000000000b';
select is(
  (select count(*)::int from public.organization_members where user_id = '00000000-0000-0000-0000-00000000000b' and papel = 'proprietario'
     and organization_id = (select id from public.organizations where nome = 'Igreja Esperança')),
  0, 'visualizador não se promove a proprietário');

update public.profiles set nome = 'Hackeado' where id = '00000000-0000-0000-0000-00000000000a';

-- ---------------------------------------------------------------- Carla (administradora)
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000c', true);

select throws_ok(
  $$ insert into public.organization_members (organization_id, user_id, papel)
     select id, '00000000-0000-0000-0000-0000000000ad', 'proprietario' from public.organizations where nome = 'Igreja Esperança' $$,
  '42501', null, 'administradora não cria novo proprietário');

-- ---------------------------------------------------------------- Anônimo
reset role;
select set_config('request.jwt.claim.sub', '', true);
set local role anon;
select throws_ok('select count(*) from public.requests', '42501', null, 'anônimo não tem acesso às solicitações');
select ok((select count(*) from public.categories) > 0, 'anônimo vê o catálogo de categorias');
select throws_ok('select count(*) from public.profiles', '42501', null, 'anônimo não tem acesso aos perfis');

-- ---------------------------------------------------------------- Admin
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000ad', true);
select is((select count(*)::int from public.requests), 2, 'admin da plataforma vê todas as solicitações');

reset role;
select is((select nome from public.profiles where id = '00000000-0000-0000-0000-00000000000a'), 'Ana',
  'Bruno não conseguiu alterar o perfil de Ana');

select * from finish();
rollback;
