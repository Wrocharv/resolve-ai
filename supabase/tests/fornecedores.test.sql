-- Testes de acesso do cadastro de fornecedores (pgTAP).
begin;
select plan(17);

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000f1', 'eletricista@teste.local', '{}'),
  ('00000000-0000-0000-0000-0000000000f2', 'loja@teste.local', '{}'),
  ('00000000-0000-0000-0000-0000000000f3', 'curioso@teste.local', '{}'),
  ('00000000-0000-0000-0000-0000000000fa', 'admin-f@teste.local', '{}');
insert into public.platform_admins (user_id, papel) values ('00000000-0000-0000-0000-0000000000fa', 'admin');

-- ---------------------------------------------------------------- Pessoa física
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000f1', true);

select lives_ok(
  $$ select public.cadastrar_fornecedor('fisica', 'João Eletricista', '52998224725', '64999990000', 'joao@teste.local',
       'Instalações e reparos', true, array[1, 2], 5218805, 15::smallint) $$,
  'pessoa física se cadastra pela organização pessoal');

select is(
  (select o.tipo::text from public.suppliers s join public.organizations o on o.id = s.organization_id),
  'pessoal', 'cadastro com CPF fica na organização pessoal');
select is((select status::text from public.suppliers), 'em_analise', 'cadastro começa em análise');
select is((select count(*)::int from public.supplier_categories), 2, 'categorias gravadas');
select is((select raio_km::int from public.supplier_areas), 15, 'área de atendimento gravada');

select throws_ok(
  $$ select public.cadastrar_fornecedor('fisica', 'De novo', '11144477735', '64999990000', null, null, false,
       array[1], 5218805, 10::smallint) $$,
  '23505', null, 'uma conta não faz dois cadastros');

update public.suppliers set status = 'aprovado', nome_publico = 'João Eletricista RV';
select is((select status::text from public.suppliers), 'em_analise', 'fornecedor não se aprova sozinho');
select is((select nome_publico from public.suppliers), 'João Eletricista RV', 'mas edita os próprios dados');

-- ---------------------------------------------------------------- Empresa
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000f2', true);

select throws_ok(
  $$ select public.cadastrar_fornecedor('juridica', 'CPF como empresa', '52998224725', '64999990000', null, null, false,
       array[1], 5218805, 10::smallint) $$,
  '23514', null, 'CPF não serve para pessoa jurídica');

select lives_ok(
  $$ select public.cadastrar_fornecedor('juridica', 'Loja de Móveis RV', '11222333000181', '6436210000', null,
       null, false, array[13], 5218805, 50::smallint) $$,
  'empresa se cadastra com CNPJ');
select is(
  (select o.tipo::text || ':' || o.documento from public.suppliers s join public.organizations o on o.id = s.organization_id),
  'empresa:11222333000181', 'CNPJ cria a organização da empresa');
select is((select count(*)::int from public.suppliers), 1, 'empresa só vê o próprio cadastro');



-- ---------------------------------------------------------------- Outro usuário
reset role;
create temp table alvo as select id from public.suppliers where nome_publico = 'Loja de Móveis RV';
grant select on alvo to authenticated, anon;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000f3', true);
select is((select count(*)::int from public.suppliers), 0, 'quem não é da organização não vê cadastros');
select is((select count(*)::int from public.supplier_categories), 0, 'nem as categorias');
select throws_ok(
  $$ insert into public.supplier_categories (supplier_id, category_id) select id, 3 from alvo $$,
  '42501', null, 'não adiciona categoria em cadastro alheio');

-- ---------------------------------------------------------------- Equipe
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000fa', true);
update public.suppliers set status = 'aprovado', analisado_por = auth.uid(), analisado_em = now()
  where nome_publico = 'Loja de Móveis RV';
select is((select status::text from public.suppliers where nome_publico = 'Loja de Móveis RV'), 'aprovado', 'equipe aprova');

reset role;
set local role anon;
select throws_ok($$ select count(*) from public.suppliers $$, '42501', null, 'visitante sem login não lê fornecedores');

select * from finish();
rollback;
