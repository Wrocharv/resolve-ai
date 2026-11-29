-- Oportunidades e propostas (pgTAP).
begin;
select plan(26);

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000c1', 'cliente@teste.local', '{}'),
  ('00000000-0000-0000-0000-0000000000a1', 'refrigeracao@teste.local', '{}'),
  ('00000000-0000-0000-0000-0000000000b1', 'eletrica@teste.local', '{}'),
  ('00000000-0000-0000-0000-0000000000d1', 'novato@teste.local', '{}'),
  ('00000000-0000-0000-0000-0000000000e1', 'estranho@teste.local', '{}'),
  ('00000000-0000-0000-0000-0000000000ad', 'admin-p@teste.local', '{}');
insert into public.platform_admins (user_id, papel) values ('00000000-0000-0000-0000-0000000000ad', 'admin');

-- Fornecedores (como superusuário, para já nascerem aprovados).
insert into public.suppliers (id, organization_id, pessoa, nome_publico, documento, telefone, status)
select v.id::uuid, o.id, 'fisica', v.nome, v.doc, '64999990000', v.st::public.fornecedor_status
from (values
  ('00000000-0000-0000-0000-00000000aaaa', '00000000-0000-0000-0000-0000000000a1', 'Frio Bom', '52998224725', 'aprovado'),
  ('00000000-0000-0000-0000-00000000bbbb', '00000000-0000-0000-0000-0000000000b1', 'Luz Já', '11144477735', 'aprovado'),
  ('00000000-0000-0000-0000-00000000dddd', '00000000-0000-0000-0000-0000000000d1', 'Gelo Novo', '39053344705', 'em_analise')
) as v(id, dono, nome, doc, st)
join public.organizations o on o.criada_por = v.dono::uuid and o.tipo = 'pessoal';
insert into public.supplier_categories values
  ('00000000-0000-0000-0000-00000000aaaa', 3), ('00000000-0000-0000-0000-00000000bbbb', 1), ('00000000-0000-0000-0000-00000000dddd', 3);
insert into public.supplier_areas (supplier_id, city_id) values
  ('00000000-0000-0000-0000-00000000aaaa', 5218805), ('00000000-0000-0000-0000-00000000bbbb', 5218805), ('00000000-0000-0000-0000-00000000dddd', 5218805);

-- ---------------------------------------------------------------- Cliente publica
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c1', true);
insert into public.requests (id, organization_id, criado_por, resumo, descricao_original, tipo, category_id, city_id, status, publicada_em, orcamento_max)
select '00000000-0000-0000-0000-0000000f0001', o.id, '00000000-0000-0000-0000-0000000000c1', 'Geladeira parou de gelar',
       'Moro na Rua das Flores 10, meu telefone é 64 98888-7777', 'servico', 3, 5218805, 'publicada', now(), 600
from public.organizations o where o.criada_por = '00000000-0000-0000-0000-0000000000c1' and o.tipo = 'pessoal';

reset role;
select is((select count(*)::int from public.opportunities), 1, 'pedido vai só para o fornecedor aprovado da categoria');
select is((select supplier_id::text from public.opportunities), '00000000-0000-0000-0000-00000000aaaa', 'quem recebe é a refrigeração');
create temp table op as select id from public.opportunities;
grant select on op to authenticated, anon;

-- ---------------------------------------------------------------- Fornecedor A
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', true);
select is((select count(*)::int from public.minhas_oportunidades()), 1, 'fornecedor vê a oportunidade');
select is((select resumo from public.minhas_oportunidades()), 'Geladeira parou de gelar', 'com o resumo do pedido');
select is((select count(*)::int from public.requests), 0, 'mas não lê a tabela de pedidos (nem o texto original)');
select lives_ok($$ select public.marcar_oportunidade_vista(id) from op $$, 'marca como vista');

select lives_ok(
  $$ insert into public.proposals (opportunity_id, request_id, supplier_id, valor, prazo_dias, validade, descricao)
     select id, id, id, 450, 1, current_date + 7, 'Troca do relé e carga de gás, garantia de 90 dias' from op $$,
  'fornecedor envia proposta (ids do pedido vêm da oportunidade)');
select throws_ok(
  $$ update public.proposals set status = 'aceita' $$,
  '42501', null, 'fornecedor não aceita a própria proposta');
select lives_ok($$ update public.proposals set valor = 420 $$, 'fornecedor ajusta o valor enquanto está enviada');

reset role;
select is((select status::text from public.requests), 'em_negociacao', 'pedido passa a em negociação');
select is((select status::text from public.opportunities), 'respondida', 'oportunidade fica respondida');
select is((select request_id::text from public.proposals), '00000000-0000-0000-0000-0000000f0001', 'proposta ligada ao pedido certo');
create temp table prop as select id from public.proposals;
grant select on prop to authenticated, anon;

-- ---------------------------------------------------------------- Fornecedor B (outra categoria)
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000b1', true);
select is((select count(*)::int from public.minhas_oportunidades()), 0, 'fornecedor de outra categoria não vê o pedido');
select throws_ok(
  $$ insert into public.proposals (opportunity_id, request_id, supplier_id, valor, prazo_dias, validade, descricao)
     select id, id, id, 100, 1, current_date + 7, 'Proposta intrometida aqui' from op $$,
  '42501', null, 'nem envia proposta numa oportunidade alheia');
select is((select count(*)::int from public.proposals), 0, 'nem lê propostas alheias');

-- ---------------------------------------------------------------- Equipe aprova o novato
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000ad', true);
update public.suppliers set status = 'aprovado' where id = '00000000-0000-0000-0000-00000000dddd';
reset role;
select is((select count(*)::int from public.opportunities), 2, 'fornecedor aprovado depois recebe o pedido ainda aberto');

-- ---------------------------------------------------------------- Estranho
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000e1', true);
select is((select count(*)::int from public.propostas_da_solicitacao('00000000-0000-0000-0000-0000000f0001')), 0, 'estranho não vê propostas do pedido');
select throws_ok($$ select public.aceitar_proposta(id) from prop $$, '42501', null, 'estranho não aceita nada');

-- ---------------------------------------------------------------- Cliente compara e aceita
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c1', true);
select is((select fornecedor_nome || ' ' || valor || ' ' || coalesce(fornecedor_telefone, 'sem telefone')
           from public.propostas_da_solicitacao('00000000-0000-0000-0000-0000000f0001')),
          'Frio Bom 420.00 sem telefone', 'cliente vê a proposta, sem o telefone antes de aceitar');
select is(public.fornecedores_avisados('00000000-0000-0000-0000-0000000f0001'), 2, 'cliente sabe quantos fornecedores foram avisados');
select lives_ok(
  $$ select public.aceitar_proposta(id) from public.propostas_da_solicitacao('00000000-0000-0000-0000-0000000f0001') $$,
  'cliente aceita a proposta');
select is((select fornecedor_telefone from public.propostas_da_solicitacao('00000000-0000-0000-0000-0000000f0001')),
          '64999990000', 'depois de aceitar, vê o telefone do fornecedor');
select is((select status::text from public.requests), 'contratada', 'pedido fica contratado');

-- ---------------------------------------------------------------- Depois do aceite
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', true);
select throws_ok($$ update public.proposals set valor = 1 $$, '22023', null, 'proposta aceita não muda mais');

reset role;
set local role anon;
select throws_ok($$ select * from public.minhas_oportunidades() $$, '42501', null, 'visitante não chama as funções de propostas');
select throws_ok($$ select count(*) from public.proposals $$, '42501', null, 'visitante não lê propostas');

select * from finish();
rollback;
