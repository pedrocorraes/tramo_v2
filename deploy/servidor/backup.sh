#!/usr/bin/env bash
# Backup de um ambiente do Tramo na VPS: dump do Postgres + volume de arquivos, JUNTOS e com o mesmo carimbo.
# Tambem guarda o banco da API administrativa (tramo_admin: planos, precos, auditoria e, adiante, assinaturas), se existir.
# O banco guarda so o caminho dos arquivos: um sem o outro nao restaura o sistema. Versao Linux do
# api/tramo-api/tools/backup.ps1.
#
# Uso: /opt/tramo/<hml|prd>/backup.sh            (grava em backups/ da pasta do ambiente)
# Na producao, o aplicar.sh agenda este script no cron (todo dia, 03:30 UTC) e o roda antes de cada deploy.
#
# Restaurar (API parada, banco novo e vazio):
#   docker compose -f compose.yml exec -T postgres pg_restore -U tramo -d tramo --clean --if-exists < backups/tramo-db-<carimbo>.dump
#   docker run --rm -v <projeto>_tramo_api_files:/data/files -v "$PWD/backups:/b" alpine:3.20 \
#     sh -c "cd /data/files && tar xzf /b/tramo-files-<carimbo>.tgz"
# O banco da API administrativa (API parada; o papel tramo_admin ja existe, criado pelo aplicar.sh):
#   docker compose -f compose.yml exec -T postgres pg_restore -U tramo -d tramo_admin --clean --if-exists --no-owner --role=tramo_admin < backups/tramo-admin-db-<carimbo>.dump
# Copie os backups para FORA da VPS (docs/PENDENCIAS.md, secao 4).
set -euo pipefail

DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$DIR"
[ -f .env ] || { echo "ERRO: $DIR/.env nao existe" >&2; exit 1; }
val() { grep -m1 "^$1=" .env | cut -d= -f2- || true; }

PROJETO="$(val COMPOSE_PROJECT_NAME)"
PGUSER_="$(val POSTGRES_USER)"; PGUSER_="${PGUSER_:-tramo}"
PGDB_="$(val POSTGRES_DB)"; PGDB_="${PGDB_:-tramo}"
MANTER="$(val BACKUP_MANTER_DIAS)"; MANTER="${MANTER:-14}"
[ -n "$PROJETO" ] || { echo "ERRO: COMPOSE_PROJECT_NAME vazio no .env" >&2; exit 1; }

DEST="$DIR/backups"
mkdir -p "$DEST"
chmod 700 "$DEST"
CARIMBO="$(date -u +%Y%m%d-%H%M%S)"
DUMP="$DEST/tramo-db-$CARIMBO.dump"
FILES="$DEST/tramo-files-$CARIMBO.tgz"
DC=(docker compose -f "$DIR/compose.yml" --env-file "$DIR/.env")

# 1) Banco, em formato custom (comprimido; restaura com pg_restore).
"${DC[@]}" exec -T postgres pg_dump -U "$PGUSER_" -d "$PGDB_" -Fc > "$DUMP"

# 1b) Banco da API administrativa (so se ja existe: ambiente antigo ainda nao tem). Dono proprio, mesmo superusuario aqui.
ADMIN_DUMP=""
if [ "$("${DC[@]}" exec -T postgres psql -U "$PGUSER_" -d postgres -X -At -c "SELECT 1 FROM pg_database WHERE datname = 'tramo_admin'")" = "1" ]; then
  ADMIN_DUMP="$DEST/tramo-admin-db-$CARIMBO.dump"
  "${DC[@]}" exec -T postgres pg_dump -U "$PGUSER_" -d tramo_admin -Fc > "$ADMIN_DUMP"
fi

# 2) Arquivos: o volume que a API monta em /data/files, lido por um container descartavel e so leitura. O tar sai
#    pela saida padrao e quem grava e este script: o arquivo fica do usuario do deploy (nao do root do container),
#    e a retencao consegue apaga-lo depois.
docker run --rm -v "${PROJETO}_tramo_api_files:/data/files:ro" alpine:3.20 \
  tar czf - -C /data/files . > "$FILES"

# 3) Conferencia: os dois existem, nao estao vazios e o dump abre no pg_restore.
for f in "$DUMP" "$FILES" $ADMIN_DUMP; do
  [ -s "$f" ] || { echo "ERRO: backup vazio: $f" >&2; exit 1; }
done
"${DC[@]}" exec -T postgres pg_restore -l < "$DUMP" > /dev/null || { echo "ERRO: o dump nao abre no pg_restore" >&2; exit 1; }
if [ -n "$ADMIN_DUMP" ]; then
  "${DC[@]}" exec -T postgres pg_restore -l < "$ADMIN_DUMP" > /dev/null || { echo "ERRO: o dump do tramo_admin nao abre no pg_restore" >&2; exit 1; }
  chmod 600 "$ADMIN_DUMP"
fi
chmod 600 "$DUMP" "$FILES"

# 3b) Copia unica com senha, para levar para fora do servidor (o app TramoServices grava a senha e a busca).
if [ -s "$DIR/.backup-senha" ] && [ -f "$DIR/backup-cifrar.sh" ]; then
  bash "$DIR/backup-cifrar.sh" "$CARIMBO" || echo "AVISO: a copia com senha NAO foi gerada" >&2
fi

# 4) Retencao
find "$DEST" -maxdepth 1 -type f -name 'tramo-*' -mtime +"$MANTER" -delete

echo "backup ok: $DUMP"
echo "           $FILES"
[ -z "$ADMIN_DUMP" ] || echo "           $ADMIN_DUMP"
