-- TV+ Afrique specific content categories for the headless CMS.
insert into public.cms_categories (key, label, description) values
  ('politique-gabonaise', 'Politique gabonaise', 'Actualité politique du Gabon'),
  ('economie-gabonaise', 'Économie gabonaise', 'Économie et développement du Gabon'),
  ('societe-gabonaise', 'Société gabonaise', 'Société, culture et vie quotidienne au Gabon'),
  ('international', 'International', 'Actualité internationale et diplomatique'),
  ('sport-gabonais', 'Sport gabonais', 'Sport et résultats des équipes gabonaises'),
  ('culture-gabonaise', 'Culture gabonaise', 'Culture, arts et patrimoine du Gabon'),
  ('technologie-innovation', 'Technologie et innovation', 'Technologie, numérique et innovation'),
  ('environnement-climat', 'Environnement et climat', 'Environnement, écologie et changement climatique'),
  ('education', 'Éducation', 'Éducation et formation'),
  ('sante', 'Santé', 'Santé et bien-être'),
  ('justice-securite', 'Justice et sécurité', 'Justice, sécurité et défense'),
  ('medias-communication', 'Médias et communication', 'Médias, communication et journalisme'),
  ('regions-provinces', 'Régions et provinces', 'Actualité des provinces et régions du Gabon'),
  ('evenements', 'Événements', 'Événements et cérémonies'),
  ('opinion-debat', 'Opinion et débat', 'Opinions, éditoriaux et débats')
on conflict (key) do nothing;
