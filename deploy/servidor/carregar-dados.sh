#!/usr/bin/env bash
# Grava na HOMOLOGACAO os dados convertidos do Supabase (pacote montado por api/migrate-data/montar-carga.cjs).
#   /opt/tramo/hml/carga/carregar-dados.sh
# SUBSTITUI os dados e os arquivos do escritorio. O painel administrativo (banco tramo_admin) nao e tocado.
#
# Passos: confere o pacote e as migrations -> backup (obrigatorio) -> para a API -> grava numa UNICA transacao (falhou,
# nada muda) -> arquivos -> esquece as sessoes antigas -> sobe a API -> confere as contagens -> apaga o pacote.
set -euo pipefail

CARGA="$(cd "$(dirname "$0")" && pwd)"
DIR="$(dirname "$CARGA")"
cd "$DIR"
[ -f .env ] || { echo "ERRO: $DIR/.env nao existe" >&2; exit 1; }
val() { grep -m1 "^$1=" .env | cut -d= -f2- || true; }
[ "$(val AMBIENTE)" = hml ] || { echo "ERRO: a carga de dados so roda na homologacao (AMBIENTE=hml)" >&2; exit 1; }
PROJETO="$(val COMPOSE_PROJECT_NAME)"
PGUSER_="$(val POSTGRES_USER)"; PGUSER_="${PGUSER_:-tramo}"
PGDB_="$(val POSTGRES_DB)"; PGDB_="${PGDB_:-tramo}"
WEB_PORT="$(val WEB_PORT)"
DC=(docker compose -f "$DIR/compose.yml" --env-file "$DIR/.env")
psql_() { "${DC[@]}" exec -T postgres psql -U "$PGUSER_" -d "$PGDB_" -X -q -At -v ON_ERROR_STOP=1 "$@"; }
passo() { echo "### $*"; }

passo "1/6 conferindo o pacote"
(cd "$CARGA" && sha256sum -c --quiet SHA256SUMS) || { echo "ERRO: o pacote chegou incompleto. Envie de novo." >&2; exit 1; }
SERVIDOR="$(psql_ -c "SELECT coalesce(to_jsonb(m)->>'version', to_jsonb(m)->>'name', to_jsonb(m)->>'id') FROM public._schema_migrations m" | LC_ALL=C sort)"
if [ "$SERVIDOR" != "$(LC_ALL=C sort "$CARGA/migrations.txt")" ]; then
  echo "ERRO: a versao publicada tem um banco diferente do usado para converter os dados." >&2
  echo "Publique uma versao nova na homologacao e envie os dados de novo. Nada foi alterado." >&2
  exit 1
fi
echo "pacote e versao do banco conferem"

passo "2/6 backup do que existe hoje"
"$DIR/backup.sh" || { echo "ERRO: o backup falhou. Nada foi alterado." >&2; exit 1; }

passo "3/6 parando a API"
religar() { "${DC[@]}" up -d api > /dev/null 2>&1 || echo "AVISO: nao consegui religar a API; publique de novo" >&2; }
trap religar EXIT
"${DC[@]}" stop api

passo "4/6 gravando os dados (uma transacao so)"
{
  # gatilhos e chaves estrangeiras desligados: os dados ja foram conferidos, e os gatilhos reescreveriam o que esta pronto
  cat <<'SQL'
SET session_replication_role = replica;
DO $$
DECLARE l text;
BEGIN
  SELECT string_agg(format('%I.%I', schemaname, tablename), ', ') INTO l
  FROM pg_tables
  WHERE (schemaname = 'public' AND tablename NOT IN ('_schema_migrations', 'plan_catalog')) OR schemaname = 'auth';
  EXECUTE 'TRUNCATE ' || l;
END
$$;
SQL
  gzip -dc "$CARGA/dados.sql.gz"
} | psql_ --single-transaction > /dev/null 2> "$CARGA/erro.log" || {
  grep -vE 'DETAIL|CONTEXT' "$CARGA/erro.log" | head -n 8 >&2
  rm -f "$CARGA/erro.log"
  echo "ERRO: a gravacao falhou e foi desfeita. O banco continua como estava." >&2
  exit 1
}
rm -f "$CARGA/erro.log"
psql_ -c 'ANALYZE'

# antes de religar a API: cada tabela tem de estar identica a que foi conferida na conversao
psql_ -f - < "$CARGA/assinatura.sql" | grep '|' > "$CARGA/servidor.txt"
if ! diff <(LC_ALL=C sort "$CARGA/assinatura.txt") <(LC_ALL=C sort "$CARGA/servidor.txt") > "$CARGA/diferencas.txt"; then
  grep '^[<>]' "$CARGA/diferencas.txt" | cut -d'|' -f1,2 | sed 's/^</DIFERENCA esperado/; s/^>/DIFERENCA gravado /' >&2
  echo "ERRO: o conteudo gravado nao confere (o backup do passo 2 esta em $DIR/backups)" >&2
  exit 1
fi
echo "conteudo identico: $(wc -l < "$CARGA/servidor.txt" | tr -d ' ') tabelas, $(awk -F'|' '{s+=$2} END {print s}' "$CARGA/servidor.txt") registros"
rm -f "$CARGA/servidor.txt" "$CARGA/diferencas.txt"

passo "5/6 arquivos e sessoes"
docker run --rm -v "${PROJETO}_tramo_api_files:/data/files" -v "$CARGA:/carga:ro" alpine:3.20 \
  sh -c 'find /data/files -mindepth 1 -delete && tar xzf /carga/arquivos.tar.gz -C /data/files && chown -R 10001:10001 /data/files'
# as sessoes abertas sao de usuarios que deixaram de existir
"${DC[@]}" exec -T redis redis-cli FLUSHALL > /dev/null
trap - EXIT
"${DC[@]}" up -d api
for i in $(seq 1 60); do
  if curl -fs --max-time 5 -o /dev/null "http://127.0.0.1:$WEB_PORT/api/health"; then break; fi
  [ "$i" -lt 60 ] || { echo "ERRO: os dados foram gravados, mas a API nao respondeu. Veja: docker compose logs api" >&2; exit 1; }
  sleep 3
done
echo "API no ar"

passo "6/6 conferindo"
DIFERENCAS=0
confere() {
  local esperado obtido
  esperado="$(grep -m1 "^$1 " "$CARGA/contagens.txt" | cut -d' ' -f2)"
  obtido="$2"
  if [ "$esperado" = "$obtido" ]; then echo "$1: $obtido"; else echo "DIFERENCA $1: $obtido (esperado $esperado)"; DIFERENCAS=1; fi
}
contar() { psql_ -c "SELECT count(*) FROM $1"; }
confere escritorios "$(contar public.offices)"
confere usuarios "$(contar auth.users)"
confere perfis "$(contar public.profiles)"
confere projetos "$(contar public.projects)"
confere clientes "$(contar public.clients)"
confere tarefas "$(contar public.project_tasks)"
confere lancamentos "$(contar public.lancamentos)"
confere arquivos "$(docker run --rm -v "${PROJETO}_tramo_api_files:/data/files:ro" alpine:3.20 sh -c 'find /data/files -type f | wc -l' | tr -d ' ')"
[ "$DIFERENCAS" = 0 ] || { echo "ERRO: as contagens nao conferem (o backup do passo 2 esta em $DIR/backups)" >&2; exit 1; }
if curl -fs --max-time 10 -o /dev/null "http://127.0.0.1:$WEB_PORT/admin-api/health"; then echo "painel administrativo: responde"; else echo "AVISO: a API administrativa nao respondeu"; fi
LOGO="$(psql_ -c "SELECT u FROM (SELECT logo_url AS u FROM public.offices UNION ALL SELECT avatar_url FROM public.profiles) t WHERE u LIKE '%/api/v1/files/public?%' LIMIT 1")"
if [ -n "$LOGO" ]; then
  curl -fs --max-time 10 -o /dev/null "http://127.0.0.1:$WEB_PORT/api/${LOGO#*/api/}" || { echo "ERRO: uma imagem gravada nao e entregue pela API" >&2; exit 1; }
  echo "imagem de um escritorio: entregue"
fi

# o pacote tem dados reais e hashes de senha: nao fica no servidor
rm -f "$CARGA/dados.sql.gz" "$CARGA/arquivos.tar.gz"
echo "OK: dados carregados na homologacao"
