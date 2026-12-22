-- Papel e banco da API administrativa (tramo-admin) dentro do Postgres do ambiente.
-- So a API administrativa usa este banco: o Tramo (banco "tramo") nao enxerga os dados de cobranca e vice-versa.
--
-- Idempotente: o aplicar.sh roda a cada deploy. Quem chama define a senha do papel antes, como variavel do psql:
--   { printf "\\set pw '%s'\n" "$ADMIN_DB_PASSWORD"; cat admin-banco.sql; } | docker compose exec -T postgres psql -U tramo -d postgres -X -q
-- (a senha entra pela entrada padrao: nao aparece na lista de processos). Rodar como superusuario, no banco "postgres".
--
-- O papel nao e superusuario e nao cria papel nem banco. E dono do banco "tramo_admin" e aplica as proprias migrations
-- com o mesmo usuario com que serve (as trilhas imutaveis sao garantidas por gatilhos, que valem para o dono tambem).
\set ON_ERROR_STOP on

SELECT 'CREATE ROLE tramo_admin LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION'
 WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'tramo_admin')
\gexec

ALTER ROLE tramo_admin PASSWORD :'pw';

SELECT 'CREATE DATABASE tramo_admin OWNER tramo_admin'
 WHERE NOT EXISTS (SELECT 1 FROM pg_database WHERE datname = 'tramo_admin')
\gexec

ALTER DATABASE tramo_admin OWNER TO tramo_admin;
REVOKE CONNECT ON DATABASE tramo_admin FROM PUBLIC;
GRANT CONNECT ON DATABASE tramo_admin TO tramo_admin;
