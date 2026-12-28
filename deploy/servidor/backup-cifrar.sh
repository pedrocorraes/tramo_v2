#!/usr/bin/env bash
# Junta as copias de um backup num unico zip AES-256, para levar para FORA do servidor. Chamado pelo backup.sh quando
# existe o arquivo .backup-senha (o app TramoServices grava). Abre no 7-Zip ou no WinRAR.
#   ./backup-cifrar.sh <carimbo>
# Vao junto o .env e o compose.yml: sem as chaves do .env, as senhas guardadas no banco do painel nao abrem.
set -euo pipefail

DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$DIR"
CARIMBO="${1:-}"
[[ "$CARIMBO" =~ ^[0-9]{8}-[0-9]{6}$ ]] || { echo "ERRO: informe o carimbo do backup" >&2; exit 1; }
[ -s .backup-senha ] || { echo "ERRO: a senha da copia nao esta no servidor" >&2; exit 1; }
AMB="$(grep -m1 '^AMBIENTE=' .env | cut -d= -f2-)"
NOME="tramo-copia-${AMB:-hml}-$CARIMBO.zip"

docker image inspect tramo-zip:1 > /dev/null 2>&1 ||
  printf 'FROM alpine:3.20\nRUN apk add --no-cache 7zip\n' | docker build -q -t tramo-zip:1 - > /dev/null

ITENS=("backups/tramo-db-$CARIMBO.dump" "backups/tramo-files-$CARIMBO.tgz" .env compose.yml)
[ ! -f "backups/tramo-admin-db-$CARIMBO.dump" ] || ITENS+=("backups/tramo-admin-db-$CARIMBO.dump")
[ ! -f RELEASES ] || ITENS+=(RELEASES)

rm -f backups/.parcial.zip
# a senha vai pela entrada, nunca pela linha de comando
docker run --rm -i --user "$(id -u):$(id -g)" -v "$DIR:/d:ro" -v "$DIR/backups:/s" -w /d tramo-zip:1 \
  7zz a -tzip -mem=AES256 -mx=1 -p /s/.parcial.zip "${ITENS[@]}" < .backup-senha > /dev/null
mv backups/.parcial.zip "backups/$NOME"
chmod 600 "backups/$NOME"
echo "copia com senha: $DIR/backups/$NOME"
