#!/usr/bin/env bash
# Prova que uma copia com senha serve: abre o zip, restaura os bancos em bancos descartaveis, le o pacote dos arquivos
# e apaga tudo. Nada do que esta no ar e tocado. A senha chega pela entrada.
#   printf '%s\n' "<senha>" | ./backup-testar.sh tramo-copia-<amb>-<carimbo>.zip
set -euo pipefail

DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$DIR"
NOME="${1:-}"
erro() { echo "ERRO: $*" >&2; exit 1; }
[[ "$NOME" =~ ^tramo-copia-[a-z]+-[0-9]{8}-[0-9]{6}\.zip$ ]] && [ -f "backups/$NOME" ] || erro "copia nao encontrada no servidor"
IFS= read -r SENHA || erro "sem a senha"
val() { grep -m1 "^$1=" .env | cut -d= -f2- || true; }
PGUSER_="$(val POSTGRES_USER)"; PGUSER_="${PGUSER_:-tramo}"
PGDB_="$(val POSTGRES_DB)"; PGDB_="${PGDB_:-tramo}"
DC=(docker compose -f "$DIR/compose.yml" --env-file "$DIR/.env")
pg() { "${DC[@]}" exec -T postgres "$@"; }
sql() { pg psql -U "$PGUSER_" -d "$1" -X -q -At -v ON_ERROR_STOP=1 -c "$2"; }

TRAB="$(mktemp -d "$DIR/backups/.teste.XXXXXX")"
limpar() {
  rm -rf "$TRAB"
  pg dropdb -U "$PGUSER_" --if-exists --force tramo_teste_restauracao > /dev/null 2>&1 || true
  pg dropdb -U "$PGUSER_" --if-exists --force tramo_teste_admin > /dev/null 2>&1 || true
}
trap limpar EXIT

echo "### 1/3 abrindo a copia com a senha"
printf '%s\n' "$SENHA" | docker run --rm -i --user "$(id -u):$(id -g)" -v "$DIR/backups:/s:ro" -v "$TRAB:/t" tramo-zip:1 \
  7zz x -y -o/t "/s/$NOME" > /dev/null 2>&1 || erro "a copia nao abriu: senha diferente ou arquivo danificado"
[ -s "$TRAB/.env" ] || erro "a copia nao tem o .env"
# cada tipo de dado pode estar desligado ou fora da vez: testa o que a copia traz
DUMP="$(ls "$TRAB"/backups/tramo-db-*.dump 2> /dev/null || true)"
ARQUIVOS="$(ls "$TRAB"/backups/tramo-files-*.tgz 2> /dev/null || true)"
[ -n "$DUMP$ARQUIVOS" ] || erro "a copia nao tem banco nem arquivos"
echo "copia aberta: $(find "$TRAB" -type f | wc -l | tr -d ' ') arquivos"

echo "### 2/3 restaurando em bancos descartaveis"
restaurar() {
  pg dropdb -U "$PGUSER_" --if-exists --force "$1" > /dev/null 2>&1
  pg createdb -U "$PGUSER_" "$1"
  pg pg_restore -U "$PGUSER_" -d "$1" --no-owner --no-privileges --exit-on-error < "$2" > /dev/null ||
    erro "o banco da copia nao restaura"
}
if [ -n "$DUMP" ]; then
  restaurar tramo_teste_restauracao "$DUMP"
  for t in public.offices auth.users public.projects public.project_tasks public.lancamentos; do
    echo "$t: $(sql tramo_teste_restauracao "SELECT count(*) FROM $t") na copia, $(sql "$PGDB_" "SELECT count(*) FROM $t") hoje"
  done
else
  echo "esta copia nao tem o banco"
fi
for f in "$TRAB"/backups/tramo-admin-db-*.dump; do
  [ -f "$f" ] || continue
  restaurar tramo_teste_admin "$f"
  echo "banco do painel: restaurado"
done

echo "### 3/3 lendo os arquivos dos clientes"
if [ -n "$ARQUIVOS" ]; then
  QTD="$(tar tzf "$ARQUIVOS" | grep -vc '/$' || true)"
  echo "arquivos na copia: $QTD"
else
  echo "esta copia nao tem os arquivos dos clientes"
fi
echo "OK: a copia $NOME abre e restaura"
