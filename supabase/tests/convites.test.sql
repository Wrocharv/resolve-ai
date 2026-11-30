-- Convites a prestadores do Google Maps (pgTAP).
begin;
select plan(18);

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000003c1', 'cliente-c@teste.local', '{}'),
  ('00000000-0000-0000-0000-0000000003ad', 'admin-c@teste.local', '{}');
insert into public.platform_admins (user_id, papel) values ('00000000-0000-0000-0000-0000000003ad', 'moderador');

insert into public.requests (id, organization_id, criado_por, resumo, descricao_original, tipo, category_id, city_id, status, publicada_em, detalhes)
select '00000000-0000-0000-0000-0000000f3001', o.id, '00000000-0000-0000-0000-0000000003c1', 'Geladeira não gela', 'x',
       'servico', 3, 5218805, 'publicada', now(), '{"termo_busca": "conserto de geladeira"}'
from public.organizations o where o.criada_por = '00000000-0000-0000-0000-0000000003c1';

set local role authenticated;

-- ---------------------------------------------------------------- Cliente
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000003c1', true);
select throws_ok($$ select * from public.painel_convites() $$, '42501', null, 'cliente não abre o painel de convites');
select throws_ok($$ select public.registrar_busca_prestadores('00000000-0000-0000-0000-0000000f3001', 'xx', '[]') $$,
  '42501', null, 'nem grava busca (não consegue pôr telefones para a equipe chamar)');
select is((select buscado::text || ' ' || encontrados || ' ' || convidados from public.resumo_convites('00000000-0000-0000-0000-0000000f3001')),
  'false 0 0', 'antes da busca o cliente vê zero');

-- ---------------------------------------------------------------- Equipe
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000003ad', true);
select is((select termo_sugerido || ' | ' || cidade || ' | ' || round(cidade_lat::numeric, 2) from public.painel_convites()),
  'conserto de geladeira | Rio Verde | -17.79', 'equipe vê o pedido com o termo sugerido e o centro da cidade');
select is(public.registrar_busca_prestadores('00000000-0000-0000-0000-0000000f3001', ' conserto de geladeira ', $j$[
  {"place_id": "g1", "nome": "Frio Bom", "telefone": "5564999990001", "nota": 4.8, "avaliacoes": 120, "distancia_km": 2.1, "maps_url": "https://maps.google.com/?cid=1"},
  {"place_id": "g2", "nome": "Gela Já", "telefone": "5564999990002", "nota": 4.1, "avaliacoes": 15, "distancia_km": 5.4, "maps_url": "https://maps.google.com/?cid=2"},
  {"place_id": "g3", "nome": "Sem Fone", "telefone": null, "nota": 3.9, "avaliacoes": 3}
]$j$), 3, 'grava 3 encontrados');
select is((select string_agg(nome, ',' order by ordem) from public.prospects), 'Frio Bom,Gela Já,Sem Fone', 'na ordem recomendada');
select throws_ok($$ select public.registrar_busca_prestadores('00000000-0000-0000-0000-0000000f3001', 'xx', '[{"place_id": "g9", "telefone": "abc"}]') $$,
  '23514', null, 'telefone fora do formato é recusado');

select lives_ok($$ select public.marcar_convite((select id from public.prospects where place_id = 'g1'), 'convidado') $$, 'marca convidado');
select lives_ok($$ select public.marcar_convite((select id from public.prospects where place_id = 'g2'), 'pediu_sair') $$, 'marca pediu para sair');
select is((select convidado_em is not null from public.prospects where place_id = 'g1'), true, 'guarda quando foi convidado');
select is((select telefone from public.prospects where place_id = 'g2'), null, 'quem pediu para sair perde o telefone');

-- Refazer a busca não traz de volta quem saiu e mantém quem já foi convidado
select is(public.registrar_busca_prestadores('00000000-0000-0000-0000-0000000f3001', 'geladeira', $j$[
  {"place_id": "g1", "nome": "Frio Bom", "telefone": "5564999990001"},
  {"place_id": "g2", "nome": "Gela Já", "telefone": "5564999990002"}
]$j$), 3, 'busca repetida não duplica');
select is((select status::text from public.prospects where place_id = 'g1'), 'convidado', 'convidado continua convidado');
select is((select telefone from public.prospects where place_id = 'g2'), null, 'quem saiu não volta a ter telefone');

-- ---------------------------------------------------------------- Servidor (busca automática ao publicar)
select set_config('request.jwt.claim.sub', '', true);
select set_config('request.jwt.claim.role', 'service_role', true);
select is((select count(*)::int from public.painel_convites()), 1, 'servidor lê o pedido para buscar sozinho');
select is(public.registrar_busca_prestadores('00000000-0000-0000-0000-0000000f3001', 'geladeira', $j$[
  {"place_id": "g4", "nome": "Novo Frio", "telefone": "5564999990004"}
]$j$), 4, 'e grava a busca sem ninguém da equipe');
select set_config('request.jwt.claim.role', 'authenticated', true);

-- ---------------------------------------------------------------- Cliente de novo
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000003c1', true);
select is((select buscado::text || ' ' || encontrados || ' ' || convidados from public.resumo_convites('00000000-0000-0000-0000-0000000f3001')),
  'true 3 1', 'cliente vê só os números: 3 encontrados, 1 convidado');
select is((select count(*)::int from public.prospects), 0, 'e não lê nome nem telefone de ninguém');

select * from finish();
rollback;
