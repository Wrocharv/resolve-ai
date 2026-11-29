-- Dados de referência do piloto em Rio Verde (GO).
-- A carga completa de estados e municípios do IBGE entra em etapa própria;
-- aqui fica só o necessário para o piloto funcionar.

insert into public.states (id, sigla, nome) values (52, 'GO', 'Goiás')
on conflict (id) do nothing;

insert into public.cities (id, state_id, nome, ativa, centro)
values (5218805, 52, 'Rio Verde', true, extensions.st_point(-50.9281, -17.7923, 4326)::extensions.geography)
on conflict (id) do update set ativa = excluded.ativa;

-- Catálogo inicial: categorias de alta frequência para o piloto.
insert into public.category_areas (slug, nome, ordem) values
  ('casa-e-reparos', 'Casa e reparos', 1),
  ('eventos', 'Eventos', 2),
  ('transporte', 'Transporte', 3),
  ('compras', 'Compras e fornecimento', 4),
  ('rural', 'Serviços rurais', 5)
on conflict (slug) do nothing;

insert into public.categories (area_id, slug, nome, ordem)
select a.id, c.slug, c.nome, c.ordem
from (values
  ('casa-e-reparos', 'eletrica', 'Elétrica', 1),
  ('casa-e-reparos', 'hidraulica', 'Hidráulica e encanamento', 2),
  ('casa-e-reparos', 'refrigeracao', 'Refrigeração e ar-condicionado', 3),
  ('casa-e-reparos', 'eletrodomesticos', 'Conserto de eletrodomésticos', 4),
  ('casa-e-reparos', 'chaveiro', 'Chaveiro', 5),
  ('casa-e-reparos', 'reformas', 'Reformas e construção', 6),
  ('casa-e-reparos', 'energia-solar', 'Energia solar', 7),
  ('eventos', 'buffet', 'Buffet', 1),
  ('eventos', 'decoracao', 'Decoração', 2),
  ('eventos', 'som-e-iluminacao', 'Som e iluminação', 3),
  ('eventos', 'locacao-de-mobiliario', 'Locação de mobiliário', 4),
  ('transporte', 'fretes-e-mudancas', 'Fretes e mudanças', 1),
  ('compras', 'moveis-e-equipamentos', 'Móveis e equipamentos', 1),
  ('compras', 'pecas-automotivas', 'Peças automotivas', 2),
  ('rural', 'servicos-rurais', 'Serviços rurais', 1)
) as c (area_slug, slug, nome, ordem)
join public.category_areas a on a.slug = c.area_slug
on conflict (slug) do nothing;

-- Configurações iniciais (editáveis no painel admin).
insert into public.platform_settings (chave, valor, descricao, publica) values
  ('piloto.cidades_ativas', '[5218805]', 'Municípios (código IBGE) abertos para solicitações.', true),
  ('distribuicao.tamanho_onda', '8', 'Quantos fornecedores recebem cada oportunidade por onda.', false),
  ('distribuicao.max_notificacoes_dia', '20', 'Limite diário de oportunidades por fornecedor.', false),
  ('ia.limite_mensagens_minuto', '10', 'Mensagens ao assistente por minuto, por usuário.', false),
  ('monetizacao.comissao_percentual', '0', 'Comissão sobre negócios concluídos (Fase 2).', false)
on conflict (chave) do nothing;
