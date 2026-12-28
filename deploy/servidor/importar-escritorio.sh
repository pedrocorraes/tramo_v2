#!/usr/bin/env bash
# Leva UM escritorio para a PRODUCAO, da homologacao ou de um pacote do Supabase. O app TramoServices envia esta pasta.
#   /opt/tramo/prd/importar/importar-escritorio.sh <id do escritorio> hml <pasta da homologacao>
#   /opt/tramo/prd/importar/importar-escritorio.sh <id do escritorio> pacote
# So ACRESCENTA: escritorio ou usuario que ja existe na producao e recusado. A API continua no ar.
#
# Passos: monta a origem num banco temporario -> confere o que pode entrar -> separa o escritorio -> backup (obrigatorio)
# -> grava numa UNICA transacao -> arquivos -> confere registro por registro -> apaga o banco temporario e os pacotes.
set -euo pipefail

AQUI="$(cd "$(dirname "$0")" && pwd)"
DIR="$(dirname "$AQUI")"
ESCRITORIO="${1:-}"
ORIGEM="${2:-}"
HML="${3:-}"
erro() { echo "ERRO: $*" >&2; exit 1; }
[[ "$ESCRITORIO" =~ ^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$ ]] || erro "informe o id do escritorio"
[ "$ORIGEM" = pacote ] || { [ "$ORIGEM" = hml ] && [ -f "$HML/.env" ]; } || erro "origem invalida (hml <pasta> ou pacote)"
cd "$DIR"
[ -f .env ] || erro "$DIR/.env nao existe: instale a producao antes"
val() { grep -m1 "^$1=" "${2:-$DIR/.env}" | cut -d= -f2- || true; }
[ "$(val AMBIENTE)" = prd ] || erro "a importacao por escritorio so grava na producao (AMBIENTE=prd)"
PROJETO="$(val COMPOSE_PROJECT_NAME)"
PGUSER_="$(val POSTGRES_USER)"; PGUSER_="${PGUSER_:-tramo}"
PGDB_="$(val POSTGRES_DB)"; PGDB_="${PGDB_:-tramo}"
DC=(docker compose -f "$DIR/compose.yml" --env-file "$DIR/.env")
pg() { "${DC[@]}" exec -T postgres "$@"; }
psql_() { pg psql -U "$PGUSER_" -d "$PGDB_" -X -q -At -v ON_ERROR_STOP=1 "$@"; }
psql_imp() { pg psql -U "$PGUSER_" -d tramo_imp -X -q -At -v ON_ERROR_STOP=1 "$@"; }
passo() { echo "### $*"; }
MIGRACOES="SELECT coalesce(to_jsonb(m)->>'version', to_jsonb(m)->>'name', to_jsonb(m)->>'id') FROM public._schema_migrations m"

TRAB="$(mktemp -d)"
limpar() {
  pg dropdb -U "$PGUSER_" --if-exists --force tramo_imp > /dev/null 2>&1 || true
  rm -rf "$TRAB"
  # o pacote tem dados reais e hashes de senha: nao fica no servidor
  rm -f "$AQUI/dados.sql.gz" "$AQUI/arquivos.tar.gz"
}
trap limpar EXIT

passo "1/7 montando a origem num banco temporario"
limpar_banco() { pg dropdb -U "$PGUSER_" --if-exists --force tramo_imp; pg createdb -U "$PGUSER_" tramo_imp; }
limpar_banco
if [ "$ORIGEM" = hml ]; then
  H=(docker compose -f "$HML/compose.yml" --env-file "$HML/.env")
  HUSER="$(val POSTGRES_USER "$HML/.env")"; HUSER="${HUSER:-tramo}"
  HDB="$(val POSTGRES_DB "$HML/.env")"; HDB="${HDB:-tramo}"
  "${H[@]}" exec -T postgres pg_dump -U "$HUSER" -d "$HDB" --no-owner --no-privileges | psql_imp > /dev/null
else
  (cd "$AQUI" && sha256sum -c --quiet SHA256SUMS) || erro "o pacote chegou incompleto. Envie de novo."
  pg pg_dump -U "$PGUSER_" -d "$PGDB_" --schema-only --no-owner --no-privileges | psql_imp > /dev/null
  { echo 'SET session_replication_role = replica;'; gzip -dc "$AQUI/dados.sql.gz"; } | psql_imp > /dev/null
fi

passo "2/7 conferindo o que pode entrar"
if [ "$ORIGEM" = hml ]; then M_ORIGEM="$(psql_imp -c "$MIGRACOES" | LC_ALL=C sort)"; else M_ORIGEM="$(LC_ALL=C sort "$AQUI/migrations.txt")"; fi
[ "$(psql_ -c "$MIGRACOES" | LC_ALL=C sort)" = "$M_ORIGEM" ] || erro "a producao tem um banco de outra versao. Promova a mesma versao e tente de novo. Nada foi alterado."
NOME="$(psql_imp -c "SELECT name FROM public.offices WHERE id = '$ESCRITORIO'")"
[ -n "$NOME" ] || erro "o escritorio nao existe na origem. Nada foi alterado."
[ "$(psql_ -c "SELECT count(*) FROM public.offices WHERE id = '$ESCRITORIO'")" = 0 ] ||
  erro "o escritorio \"$NOME\" JA EXISTE na producao. Nada foi alterado."
PESSOAS="$(psql_imp -c "SELECT u.id || '|' || lower(u.email) FROM auth.users u JOIN public.profiles p ON p.id = u.id WHERE p.office_id = '$ESCRITORIO'")"
REPETIDOS="$({ echo 'CREATE TEMP TABLE chega (id uuid, email text);'; echo "COPY chega FROM STDIN WITH (DELIMITER '|');"
  [ -z "$PESSOAS" ] || printf '%s\n' "$PESSOAS"; echo '\.'
  echo 'SELECT count(*) FROM auth.users u JOIN chega c ON u.id = c.id OR lower(u.email) = c.email;'; } | psql_)"
[ "$REPETIDOS" = 0 ] || erro "$REPETIDOS usuario(s) deste escritorio ja existem na producao (mesmo e-mail). Nada foi alterado."
echo "escritorio: $NOME"

passo "3/7 separando o escritorio"
PLANOS=0
[ "$(psql_ -c 'SELECT count(*) FROM public.plan_limits')" != 0 ] || PLANOS=1
psql_imp -v office="$ESCRITORIO" -v planos="$PLANOS" -f - < "$AQUI/filtrar-escritorio.sql"
if [ "$ORIGEM" = hml ]; then
  # as fotos e os logotipos apontam para o endereco da homologacao
  DE="https://$(val DOMINIO "$HML/.env")/"; PARA="https://$(val DOMINIO)/"
  [[ "$DE$PARA" =~ ^[a-z0-9.:/-]+$ ]] || erro "DOMINIO invalido no .env"
  psql_imp -c "SET session_replication_role = replica;
    UPDATE public.offices SET logo_url = replace(logo_url, '$DE', '$PARA') WHERE logo_url LIKE '$DE%';
    UPDATE public.profiles SET avatar_url = replace(avatar_url, '$DE', '$PARA') WHERE avatar_url LIKE '$DE%';
    UPDATE public.profiles SET office_logo_url = replace(office_logo_url, '$DE', '$PARA') WHERE office_logo_url LIKE '$DE%';"
fi
pg pg_dump -U "$PGUSER_" -d tramo_imp --data-only --inserts --on-conflict-do-nothing -n public -n auth \
  -T public._schema_migrations -T public.plan_catalog > "$TRAB/escritorio.sql"

passo "4/7 backup da producao"
"$DIR/backup.sh" || erro "o backup falhou. Nada foi alterado."

passo "5/7 gravando (uma transacao so)"
{ echo 'SET session_replication_role = replica;'; cat "$TRAB/escritorio.sql"; } | psql_ --single-transaction > /dev/null 2> "$TRAB/erro.log" || {
  grep -vE 'DETAIL|CONTEXT' "$TRAB/erro.log" | head -n 8 >&2
  erro "a gravacao falhou e foi desfeita. A producao continua como estava."
}

passo "6/7 arquivos do escritorio"
mkdir -p "$TRAB/todos"
if [ "$ORIGEM" = hml ]; then
  docker run --rm -v "$(val COMPOSE_PROJECT_NAME "$HML/.env")_tramo_api_files:/data/files:ro" alpine:3.20 tar cf - -C /data/files . | tar xf - -C "$TRAB/todos"
else
  tar xzf "$AQUI/arquivos.tar.gz" -C "$TRAB/todos"
fi
# pertence ao escritorio o arquivo cujo caminho aparece nos dados dele, ou cuja pasta e o id dele, de um usuario ou projeto
DONOS=" $ESCRITORIO $(psql_imp -c "SELECT id FROM public.profiles UNION SELECT id FROM public.projects" | tr '\n' ' ') "
: > "$TRAB/lista"
(cd "$TRAB/todos" && find . -type f | sed 's|^\./||') | while IFS= read -r arq; do
  nome="${arq#*/}"
  pasta="${nome%%/*}"
  if [[ "$DONOS" == *" $pasta "* ]] || grep -qF -e "$nome" -e "${nome//\//%2F}" "$TRAB/escritorio.sql"; then
    printf '%s\n' "$arq" >> "$TRAB/lista"
  fi
done
QTD="$(wc -l < "$TRAB/lista" | tr -d ' ')"
if [ "$QTD" != 0 ]; then
  tar cf - -C "$TRAB/todos" -T "$TRAB/lista" | docker run --rm -i -v "${PROJETO}_tramo_api_files:/data/files" alpine:3.20 \
    sh -c 'tar xf - -C /data/files && chown -R 10001:10001 /data/files'
fi
echo "arquivos copiados: $QTD"

passo "7/7 conferindo registro por registro"
# cada registro separado tem de existir, identico, na producao. "g" marca o que nao e de um escritorio (planos, modelos gerais).
CONF="SET TIME ZONE 'UTC'; SET DateStyle = 'ISO, YMD';"
psql_imp -c "$CONF
  SELECT format('SELECT %L, md5(to_jsonb(x)::text), %s FROM %I.%I x;', n.nspname || '.' || c.relname,
    CASE WHEN c.relname LIKE 'plan\_%' THEN '''g'''
         WHEN EXISTS (SELECT 1 FROM pg_attribute a WHERE a.attrelid = c.oid AND a.attname = 'office_id' AND NOT a.attisdropped)
           THEN 'CASE WHEN x.office_id IS NULL THEN ''g'' ELSE ''e'' END' ELSE '''e''' END, n.nspname, c.relname)
  FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE c.relkind = 'r' AND (n.nspname = 'public' OR (n.nspname = 'auth' AND c.relname = 'users'))" > "$TRAB/consultas.sql"
psql_imp -F '|' -c "$CONF" -f - < "$TRAB/consultas.sql" > "$TRAB/esperado.txt"
[ -s "$TRAB/esperado.txt" ] || erro "a separacao nao deixou nenhum registro"
{
  echo "$CONF"
  echo 'CREATE TEMP TABLE esperado (tabela text, h text, tipo text);'
  echo "COPY esperado FROM STDIN WITH (DELIMITER '|');"
  cat "$TRAB/esperado.txt"
  echo '\.'
  cat <<'SQL'
CREATE TEMP TABLE resultado (tabela text, total bigint, faltam bigint, gerais bigint);
DO $$
DECLARE t text;
BEGIN
  FOR t IN SELECT DISTINCT tabela FROM esperado ORDER BY 1 LOOP
    EXECUTE format($q$
      WITH tem AS (SELECT DISTINCT md5(to_jsonb(y)::text) AS h FROM %s y)
      INSERT INTO resultado SELECT %L, count(*), count(*) FILTER (WHERE tem.h IS NULL AND e.tipo = 'e'),
        count(*) FILTER (WHERE tem.h IS NULL AND e.tipo = 'g')
      FROM esperado e LEFT JOIN tem USING (h) WHERE e.tabela = %L $q$, t, t, t);
  END LOOP;
END
$$;
SELECT CASE WHEN faltam > 0 THEN 'DIFERENCA ' || tabela || ': ' || faltam || ' de ' || total || ' nao conferem'
            WHEN gerais > 0 THEN 'AVISO ' || tabela || ': ' || gerais || ' registro(s) geral(is) ja existiam diferentes na producao'
            ELSE tabela || ': ' || total END
FROM resultado ORDER BY tabela;
SELECT 'RESUMO ' || sum(total) || ' registros em ' || count(*) || ' tabelas, ' || sum(faltam) || ' sem conferir' FROM resultado;
SQL
} | psql_ > "$TRAB/resultado.txt"
cat "$TRAB/resultado.txt"
psql_ -c 'ANALYZE'
grep -q ', 0 sem conferir$' "$TRAB/resultado.txt" || erro "a conferencia achou diferencas (o backup do passo 4 esta em $DIR/backups)"
echo "OK: escritorio \"$NOME\" importado na producao"
