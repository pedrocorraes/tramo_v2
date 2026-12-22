-- Desfaz a 013: o tramo_app volta a ter BYPASSRLS e o schema app sai.
-- So use junto com o codigo da API anterior a 013 (o codigo novo chama as funcoes de app.*).

ALTER ROLE tramo_app BYPASSRLS;
DROP SCHEMA IF EXISTS app CASCADE;
