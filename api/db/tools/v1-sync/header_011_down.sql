-- 011_v1_versao_2026_11_14.down.sql: desfaz a 011 (volta o banco ao v2 com 001..010).
--
-- GERADO pela mesma comparacao de catalogo da 011, no sentido contrario. As tabelas novas da 011 (Cotacoes, Meu
-- Kanban, atas, valor/hora por periodo, chave do Titular, margem por escritorio) e o que foi gravado nelas se perdem;
-- as colunas novas tambem. Os dados preenchidos pela 011 (escritorio dos itens de checklist) ficam.

SET LOCAL check_function_bodies = off;
