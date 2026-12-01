-- Optional demo data. Run in the SQL editor after the migrations. Safe to skip in production.
insert into public.delivery_zones (atoll, island, fee_laari) values
  ('HDh', 'Hanimaadhoo', 0),
  ('HDh', 'Kulhudhuffushi', 5000),
  ('Male', 'Male', 3000)
on conflict do nothing;

insert into public.categories (slug, name_en, name_dv, sort_order) values
  ('groceries', 'Groceries', 'ގްރޯސަރީ', 1),
  ('household', 'Household', 'ގޭގެއަށް', 2)
on conflict do nothing;

with c as (select id from public.categories where slug = 'groceries'),
     p as (
       insert into public.products (category_id, slug, name_en, name_dv, desc_en, status)
       select c.id, 'basmati-rice', 'Basmati Rice', 'ބާސްމަތީ ބަތް', 'Long grain basmati rice.', 'active' from c
       on conflict (slug) do update set name_en = excluded.name_en
       returning id)
insert into public.variants (product_id, sku, options, price_laari, stock, position)
select p.id, v.sku, v.options::jsonb, v.price, v.stock, v.pos
  from p, (values
    ('RICE-1KG', '{"Size":"1 kg"}', 4500, 50, 1),
    ('RICE-5KG', '{"Size":"5 kg"}', 20000, 20, 2)
  ) as v(sku, options, price, stock, pos)
on conflict (sku) do nothing;
