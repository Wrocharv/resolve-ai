-- Nova área do catálogo: Tecnologia e informática (TI).
-- Pedido do piloto: quem desenvolve aplicativos não achava categoria no cadastro.
-- Só insere dados; pode rodar mais de uma vez sem duplicar.

insert into public.category_areas (slug, nome, ordem) values
  ('tecnologia', 'Tecnologia e informática (TI)', 6)
on conflict (slug) do nothing;

insert into public.categories (area_id, slug, nome, ordem)
select a.id, c.slug, c.nome, c.ordem
from (values
  ('tecnologia', 'desenvolvimento-de-aplicativos', 'Desenvolvimento de aplicativos e sistemas', 1),
  ('tecnologia', 'criacao-de-sites', 'Criação de sites e lojas virtuais', 2),
  ('tecnologia', 'suporte-de-informatica', 'Suporte de informática e computadores', 3),
  ('tecnologia', 'redes-e-internet', 'Internet, Wi-Fi e cabeamento de rede', 4),
  ('tecnologia', 'marketing-digital', 'Marketing digital e redes sociais', 5)
) as c (area_slug, slug, nome, ordem)
join public.category_areas a on a.slug = c.area_slug
on conflict (slug) do nothing;
