-- Desfaz a 002: so apaga a carga inicial se nada foi publicado nem acrescentado (rascunhos sem mudanca). Uma versao
-- publicada nao se apaga (gatilho), e a 001.down apaga tudo de qualquer jeito.
DELETE FROM plan_pack_targets;
DELETE FROM plan_version_resources;
DELETE FROM plan_version_prices;
DELETE FROM plan_versions WHERE status = 'draft';
DELETE FROM plans WHERE code IN ('basic', 'pro', 'premium', 'pacote-usuarios-pro', 'pacote-usuarios-premium');
DELETE FROM resources;
