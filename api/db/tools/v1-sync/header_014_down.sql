-- 014_v1_versao_2026_12_13.down.sql: desfaz a 014 (volta o banco ao v2 com 001..013).
--
-- GERADO pela mesma comparacao de catalogo da 014, no sentido contrario (e passado pelo filter_014.mjs). As tabelas
-- novas da 014 (ajuda_respostas, transaction_category_dre_periods, work_shift_changes) e o que foi gravado nelas se
-- perdem; as colunas novas tambem (pode_corrigir_ponto, socio_profile_id, continued_from, continued_from_project_name).
-- Os dados preenchidos pela 014 ficam: a raiz "Aportes dos socios" marcada, a linha da DRE dos socios e a
-- "Distribuicao de lucros", e os nomes dos papeis sem o "Socio-administrador".

SET LOCAL check_function_bodies = off;
