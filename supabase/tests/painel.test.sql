-- Painel da equipe (pgTAP).
begin;
select plan(17);

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000002c1', 'cliente-p@teste.local', '{}'),
  ('00000000-0000-0000-0000-0000000002f1', 'forn-p@teste.local', '{}'),
  ('00000000-0000-0000-0000-0000000002ad', 'admin-p@teste.local', '{}'),
  ('00000000-0000-0000-0000-0000000002d0', 'moder-p@teste.local', '{}');
insert into public.platform_admins (user_id, papel) values
  ('00000000-0000-0000-0000-0000000002ad', 'admin'),
  ('00000000-0000-0000-0000-0000000002d0', 'moderador');

-- Pedido publicado antes do fornecedor existir
insert into public.requests (id, organization_id, criado_por, resumo, descricao_original, tipo, category_id, city_id, status, publicada_em)
select '00000000-0000-0000-0000-0000000f2001', o.id, '00000000-0000-0000-0000-0000000002c1', 'Ar não liga', 'x', 'servico', 3, 5218805, 'publicada', now()
from public.organizations o where o.criada_por = '00000000-0000-0000-0000-0000000002c1';

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000002f1', true);
select public.cadastrar_fornecedor('fisica', 'Frio Painel', '52998224725', '64999990000', null, 'Ar e geladeira', false,
  array[3], 5218805, 20::smallint);
reset role;
create temp table forn as select id from public.suppliers;
grant select on forn to authenticated;
set local role authenticated;

-- ---------------------------------------------------------------- Quem não é da equipe
select throws_ok($$ select * from public.painel_fornecedores() $$, '42501', null, 'fornecedor não abre o painel de cadastros');
select throws_ok($$ select * from public.painel_taxas() $$, '42501', null, 'nem o de taxas');
select throws_ok($$ select public.definir_situacao_fornecedor((select id from forn), 'aprovado') $$, '42501', null,
  'e não se aprova pela função');
select is((select status::text from public.suppliers), 'em_analise', 'continua em análise');

-- ---------------------------------------------------------------- Moderador
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000002d0', true);
select is((select count(*)::int from public.painel_fornecedores('em_analise')), 1, 'moderador vê o cadastro em análise');
select is(
  (select array_to_string(categorias, ',') || ' | ' || array_to_string(areas, ',') || ' | ' || email_conta from public.painel_fornecedores()),
  (select nome from public.categories where id = 3) || ' | Rio Verde - GO, até 20 km | forn-p@teste.local',
  'com categorias, área e e-mail da conta');
select throws_ok($$ select public.definir_situacao_fornecedor((select id from forn), 'recusado', '  ') $$, '22023', null,
  'recusar exige motivo');
select lives_ok($$ select public.definir_situacao_fornecedor((select id from forn), 'aprovado') $$, 'moderador aprova');

reset role;
select is((select status::text || ' ' || (analisado_por = '00000000-0000-0000-0000-0000000002d0')::text from public.suppliers),
  'aprovado true', 'aprovação registra quem analisou');
select is((select count(*)::int from public.opportunities where request_id = '00000000-0000-0000-0000-0000000f2001'), 1,
  'fornecedor aprovado recebe o pedido que já estava aberto');
select is((select count(*)::int from public.audit_logs where acao = 'definir_situacao_fornecedor'), 1, 'fica na auditoria');

-- Proposta aceita com taxa pendente
update public.categories set taxa_contato = 20 where id = 3;
create temp table op as select id from public.opportunities where request_id = '00000000-0000-0000-0000-0000000f2001';
grant select on op to authenticated;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000002f1', true);
insert into public.proposals (opportunity_id, valor, prazo_dias, validade, descricao)
select id, 200, 1, current_date + 7, 'Visita e conserto' from op;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000002c1', true);
select public.aceitar_proposta(id) from public.propostas_da_solicitacao('00000000-0000-0000-0000-0000000f2001');

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000002d0', true);
select is((select fornecedor_nome || ' ' || valor || ' ' || status from public.painel_taxas('pendente')),
  'Frio Painel 20.00 pendente', 'equipe vê a taxa pendente com o fornecedor');
select throws_ok($$ select public.atualizar_taxa_contato((select id from public.painel_taxas()), 'paga') $$, '42501', null,
  'moderador não marca taxa como paga');

-- ---------------------------------------------------------------- Admin
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000002ad', true);
select lives_ok($$ select public.atualizar_taxa_contato((select id from public.painel_taxas()), 'paga', 'Pix 123') $$,
  'admin marca a taxa como paga');
select is((select status || ' ' || referencia_pagamento from public.painel_taxas()), 'paga Pix 123', 'com a referência do pagamento');

select lives_ok($$ select public.definir_situacao_fornecedor((select id from forn), 'suspenso', 'Reclamações de clientes') $$,
  'admin suspende com motivo');

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000002f1', true);
select is((select status || ': ' || motivo_status from public.suppliers), 'suspenso: Reclamações de clientes',
  'fornecedor vê a situação e o motivo');

select * from finish();
rollback;
