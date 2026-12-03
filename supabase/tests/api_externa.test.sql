-- API externa: o servidor (chave de serviço) conta como equipe; usuários comuns não (pgTAP).
begin;
select plan(7);

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000003c1', 'cliente-api@teste.local', '{}'),
  ('00000000-0000-0000-0000-0000000003f1', 'forn-api@teste.local', '{}');

insert into public.requests (id, organization_id, criado_por, resumo, descricao_original, tipo, category_id, city_id, status, publicada_em)
select '00000000-0000-0000-0000-0000000f3001', o.id, '00000000-0000-0000-0000-0000000003c1', 'Gás acabou', 'x', 'produto', 3, 5218805, 'publicada', now()
from public.organizations o where o.criada_por = '00000000-0000-0000-0000-0000000003c1';

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000003f1', true);
select set_config('request.jwt.claims', '{"role":"authenticated","sub":"00000000-0000-0000-0000-0000000003f1"}', true);
select public.cadastrar_fornecedor('fisica', 'Gás API', '52998224725', '64999990001', null, 'Gás', false,
  array[3], 5218805, 20::smallint);

-- ---------------------------------------------------------------- Usuário comum continua sem poder
select is(public.eh_admin_plataforma(), false, 'usuário comum não é da equipe');
select throws_ok($$ select public.salvar_atendimento('00000000-0000-0000-0000-0000000f3001', 'negociando') $$,
  '42501', null, 'usuário comum não registra atendimento');

reset role;

-- ---------------------------------------------------------------- Servidor com a chave de serviço
set local role service_role;
select set_config('request.jwt.claim.sub', '', true);
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
select is(public.eh_admin_plataforma(), true, 'servidor conta como equipe');
select lives_ok($$ select public.salvar_atendimento('00000000-0000-0000-0000-0000000f3001', 'negociando', null, 'via API') $$,
  'servidor registra atendimento');
select is((select status::text from public.requests where id = '00000000-0000-0000-0000-0000000f3001'), 'em_negociacao',
  'pedido passa a em negociação');
select lives_ok($$ select public.definir_situacao_fornecedor((select id from public.suppliers where nome_publico = 'Gás API'), 'aprovado') $$,
  'servidor aprova fornecedor');
select is((select status::text from public.suppliers where nome_publico = 'Gás API'), 'aprovado', 'fornecedor aprovado');

select * from finish();
rollback;
