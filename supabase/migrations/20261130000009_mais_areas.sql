-- Novas áreas do catálogo: Alimentação, Beleza, Saúde e entregas rápidas.
-- Visão do produto: o cliente pede de tudo no mesmo lugar.
-- Só insere dados; pode rodar mais de uma vez sem duplicar.
-- Nomes escolhidos para casar com o que a IA costuma sugerir (ex.: "Pizza", "Corte de cabelo", "Médico").

insert into public.category_areas (slug, nome, ordem) values
  ('alimentacao', 'Alimentação', 7),
  ('beleza', 'Beleza e estética', 8),
  ('saude', 'Saúde', 9)
on conflict (slug) do nothing;

insert into public.categories (area_id, slug, nome, ordem)
select a.id, c.slug, c.nome, c.ordem
from (values
  ('alimentacao', 'pizza', 'Pizza e pizzaria', 1),
  ('alimentacao', 'lanches', 'Lanche e hambúrguer', 2),
  ('alimentacao', 'marmitas', 'Marmita e refeição', 3),
  ('alimentacao', 'bolos-e-doces', 'Bolo, doces e salgados', 4),
  ('alimentacao', 'acai-e-sorvete', 'Açaí e sorvete', 5),
  ('beleza', 'cabelo-e-barbearia', 'Corte de cabelo e barbearia', 1),
  ('beleza', 'manicure', 'Manicure e pedicure', 2),
  ('beleza', 'estetica', 'Estética e depilação', 3),
  ('beleza', 'maquiagem', 'Maquiagem', 4),
  ('saude', 'medico', 'Médico (consulta)', 1),
  ('saude', 'dentista', 'Dentista', 2),
  ('saude', 'psicologo', 'Psicólogo', 3),
  ('saude', 'exames', 'Exame e laboratório', 4),
  ('transporte', 'entregas-rapidas', 'Entrega rápida (motoboy)', 2)
) as c (area_slug, slug, nome, ordem)
join public.category_areas a on a.slug = c.area_slug
on conflict (slug) do nothing;
