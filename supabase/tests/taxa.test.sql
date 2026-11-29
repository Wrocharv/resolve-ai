-- Taxa por cliente fechado (pgTAP).
begin;
select plan(12);

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000001c1', 'cliente-t@teste.local', '{}'),
  ('00000000-0000-0000-0000-0000000001a1', 'forn-t@teste.local', '{}'),
  ('00000000-0000-0000-0000-0000000001ad', 'admin-t@teste.local', '{}');
insert into public.platform_admins (user_id, papel) values ('00000000-0000-0000-0000-0000000001ad', 'admin');

insert into public.suppliers (id, organization_id, pessoa, nome_publico, documento, telefone, status)
select '00000000-0000-0000-0000-0000000aaaa1', o.id, 'fisica', 'Frio Taxa', '52998224725', '64999990000', 'aprovado'
from public.organizations o where o.criada_por = '00000000-0000-0000-0000-0000000001a1';
insert into public.supplier_categories values ('00000000-0000-0000-0000-0000000aaaa1', 3);
insert into public.supplier_areas (supplier_id, city_id) values ('00000000-0000-0000-0000-0000000aaaa1', 5218805);

select is(public.taxa_contato_da_categoria(3), 0::numeric, 'no piloto a taxa padrão é zero');
update public.categories set taxa_contato = 25 where id = 3;
select is(public.taxa_contato_da_categoria(3), 25::numeric, 'categoria pode ter taxa própria');

-- Pedido e proposta
insert into public.requests (id, organization_id, criado_por, resumo, descricao_original, tipo, category_id, city_id, status, publicada_em)
select '00000000-0000-0000-0000-0000000f1001', o.id, '00000000-0000-0000-0000-0000000001c1', 'Ar-condicionado pingando', 'x', 'servico', 3, 5218805, 'publicada', now()
from public.organizations o where o.criada_por = '00000000-0000-0000-0000-0000000001c1';
create temp table op as select id from public.opportunities where request_id = '00000000-0000-0000-0000-0000000f1001';
grant select on op to authenticated;

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000001a1', true);
insert into public.proposals (opportunity_id, valor, prazo_dias, validade, descricao)
select id, 300, 1, current_date + 7, 'Limpeza e troca da bomba de dreno' from op;

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000001c1', true);
select lives_ok($$ select public.aceitar_proposta(id) from public.propostas_da_solicitacao('00000000-0000-0000-0000-0000000f1001') $$, 'cliente aceita');
select is((select fornecedor_telefone from public.propostas_da_solicitacao('00000000-0000-0000-0000-0000000f1001')), null, 'com taxa pendente, o telefone continua escondido');
select is((select contato_liberado from public.propostas_da_solicitacao('00000000-0000-0000-0000-0000000f1001')), false, 'e o contato aparece como não liberado');
select is((select count(*)::int from public.contact_fees), 0, 'cliente não lê as taxas do fornecedor');

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000001a1', true);
select is((select taxa_status::text || ' ' || taxa_valor from public.minhas_oportunidades()), 'pendente 25.00', 'fornecedor vê a taxa pendente');
select throws_ok($$ select public.atualizar_taxa_contato(id, 'paga') from public.contact_fees $$, '42501', null, 'fornecedor não marca a própria taxa como paga');
update public.contact_fees set status = 'paga';
select is((select taxa_status::text from public.minhas_oportunidades()), 'pendente', 'nem alterando a tabela direto');

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000001ad', true);
select lives_ok($$ select public.atualizar_taxa_contato(id, 'paga', 'teste-123') from public.contact_fees $$, 'equipe registra o pagamento');

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000001c1', true);
select is((select fornecedor_telefone from public.propostas_da_solicitacao('00000000-0000-0000-0000-0000000f1001')), '64999990000', 'com a taxa paga, o cliente vê o telefone');

reset role;
set local role anon;
select throws_ok($$ select count(*) from public.contact_fees $$, '42501', null, 'visitante não lê taxas');

select * from finish();
rollback;
