-- Atendimento pela equipe: negociação direta com o cliente e entrega (pgTAP).
begin;
select plan(16);

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000004c1', 'cliente-a@teste.local', '{"full_name": "Maria Cliente"}'),
  ('00000000-0000-0000-0000-0000000004ad', 'admin-a@teste.local', '{}');
insert into public.platform_admins (user_id, papel) values ('00000000-0000-0000-0000-0000000004ad', 'moderador');

insert into public.requests (id, organization_id, criado_por, resumo, descricao_original, tipo, city_id, status, publicada_em)
select '00000000-0000-0000-0000-0000000f4001', o.id, '00000000-0000-0000-0000-0000000004c1', 'Pizza grande', 'x',
       'produto', 5218805, 'publicada', now()
from public.organizations o where o.criada_por = '00000000-0000-0000-0000-0000000004c1';

set local role authenticated;

-- ---------------------------------------------------------------- Cliente
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000004c1', true);
select lives_ok($$ update public.profiles set telefone = '64999990001' where id = auth.uid() $$, 'cliente informa o WhatsApp');
select throws_ok($$ select * from public.atendimento_do_pedido('00000000-0000-0000-0000-0000000f4001') $$, '42501', null,
  'cliente não abre a ficha da equipe');
select throws_ok($$ select public.salvar_atendimento('00000000-0000-0000-0000-0000000f4001', 'entregue', 10) $$, '42501', null,
  'nem marca o próprio pedido como entregue');
select is((select count(*)::int from public.etapa_do_atendimento('00000000-0000-0000-0000-0000000f4001')), 0,
  'sem atendimento, o cliente não vê etapa');

-- ---------------------------------------------------------------- Equipe
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000004ad', true);
select is((select etapa::text || ' | ' || cliente_nome || ' | ' || cliente_email || ' | ' || cliente_telefone
           from public.atendimento_do_pedido('00000000-0000-0000-0000-0000000f4001')),
  'aguardando | Maria Cliente | cliente-a@teste.local | 64999990001', 'equipe vê o contato do cliente');
select lives_ok($$ select public.salvar_atendimento('00000000-0000-0000-0000-0000000f4001', 'negociando', null, 'Quer calabresa') $$,
  'equipe começa a negociar');
select is((select status::text from public.requests where id = '00000000-0000-0000-0000-0000000f4001'), 'em_negociacao',
  'pedido fica em negociação');
select throws_ok($$ select public.salvar_atendimento('00000000-0000-0000-0000-0000000f4001', 'fechado') $$, '22023', null,
  'fechar exige o valor');
select lives_ok($$ select public.salvar_atendimento('00000000-0000-0000-0000-0000000f4001', 'fechado', 60, 'Calabresa G', 'Rua 1, Gameleira') $$,
  'equipe fecha por R$ 60');
select is((select status::text from public.requests where id = '00000000-0000-0000-0000-0000000f4001'), 'contratada',
  'pedido fica contratado');
select lives_ok($$ select public.salvar_atendimento('00000000-0000-0000-0000-0000000f4001', 'em_entrega', null, 'Calabresa G',
  'Rua 1, Gameleira', 'João Moto Silva', '64988880001', 8) $$, 'manda o entregador (valor fechado continua)');
select is((select valor_fechado::text || ' ' || (saiu_em is not null) from public.request_handling), '60.00 true',
  'guarda valor e hora da saída');
select throws_ok($$ select public.salvar_atendimento('00000000-0000-0000-0000-0000000f4001', 'em_entrega', null, null, null, 'X', 'abc') $$,
  '23514', null, 'telefone do entregador fora do formato é recusado');
select lives_ok($$ select public.salvar_atendimento('00000000-0000-0000-0000-0000000f4001', 'entregue', null, null, 'Rua 1', 'João Moto Silva', '64988880001', 8) $$,
  'marca entregue');

-- ---------------------------------------------------------------- Cliente de novo
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000004c1', true);
select is((select etapa::text || ' | ' || entregador || ' | ' || (entregue_em is not null)
           from public.etapa_do_atendimento('00000000-0000-0000-0000-0000000f4001')),
  'entregue | João | true', 'cliente vê a etapa e só o primeiro nome do entregador');
select is((select count(*)::int from public.request_handling), 0, 'e não lê a ficha (telefone do entregador, observações)');

select * from finish();
rollback;
