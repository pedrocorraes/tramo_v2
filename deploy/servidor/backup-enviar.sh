#!/usr/bin/env bash
# Envia a copia com senha ao destino escolhido no painel, pelo rclone em container (nada se instala na VPS). Chamado pelo
# backup.sh, que passa o destino nas variaveis DESTINO*. O segredo vai por variavel de ambiente, nunca na linha de
# comando. Em falha, a saida padrao leva UMA linha com o motivo (vai para o painel e para o e-mail de aviso).
#   ./backup-enviar.sh <arquivo.zip em backups/>
set -euo pipefail

DIR="$(cd "$(dirname "$0")" && pwd)"
ARQUIVO="${1:-}"
[ -f "$ARQUIVO" ] || { echo "a cópia a enviar não existe"; exit 1; }
NOME="$(basename "$ARQUIVO")"
[[ "$NOME" =~ ^tramo-(banco|arquivos|redis)-([a-z]+)-[0-9]{8}-[0-9]{6}\.zip$ ]] || { echo "nome de cópia inesperado"; exit 1; }
TIPO="${BASH_REMATCH[1]}"
AMB="${BASH_REMATCH[2]}"
IMAGEM="${RCLONE_IMAGEM:-rclone/rclone:1}"

docker image inspect "$IMAGEM" > /dev/null 2>&1 || docker pull -q "$IMAGEM" > /dev/null 2>&1 ||
  { echo "não consegui baixar a ferramenta de envio (rclone)"; exit 1; }

# senha em SFTP e FTP vai no formato "obscured" do rclone, gerado pela entrada padrao
esconder() { printf '%s' "$DESTINO_SEGREDO" | docker run --rm -i "$IMAGEM" obscure - 2> /dev/null; }

export RCLONE_CONFIG_D_TYPE RCLONE_CONFIG_D_HOST="$DESTINO_HOST" RCLONE_CONFIG_D_USER="$DESTINO_USUARIO" \
  RCLONE_CONFIG_D_PORT="" RCLONE_CONFIG_D_PASS="" RCLONE_CONFIG_D_EXPLICIT_TLS="" RCLONE_CONFIG_D_ACCOUNT="" RCLONE_CONFIG_D_KEY=""
VARS=(RCLONE_CONFIG_D_TYPE)
case "$DESTINO" in
  sftp | ftps)
    RCLONE_CONFIG_D_PASS="$(esconder)" || { echo "não consegui preparar a senha do destino"; exit 1; }
    VARS+=(RCLONE_CONFIG_D_HOST RCLONE_CONFIG_D_USER RCLONE_CONFIG_D_PASS)
    if [ "$DESTINO" = sftp ]; then
      RCLONE_CONFIG_D_TYPE=sftp
    else
      RCLONE_CONFIG_D_TYPE=ftp
      RCLONE_CONFIG_D_EXPLICIT_TLS=true
      VARS+=(RCLONE_CONFIG_D_EXPLICIT_TLS)
    fi
    if [ "${DESTINO_PORTA:-0}" != 0 ]; then
      RCLONE_CONFIG_D_PORT="$DESTINO_PORTA"
      VARS+=(RCLONE_CONFIG_D_PORT)
    fi
    ALVO="D:${DESTINO_PASTA%/}"
    ;;
  b2)
    RCLONE_CONFIG_D_TYPE=b2
    RCLONE_CONFIG_D_ACCOUNT="$DESTINO_KEY_ID"
    RCLONE_CONFIG_D_KEY="$DESTINO_SEGREDO"
    VARS+=(RCLONE_CONFIG_D_ACCOUNT RCLONE_CONFIG_D_KEY)
    PASTA="${DESTINO_PASTA#/}"
    ALVO="D:$DESTINO_BUCKET${PASTA:+/${PASTA%/}}"
    ;;
  *)
    echo "destino desconhecido"
    exit 1
    ;;
esac

# SFTP: a chave do servidor e guardada no primeiro acesso e conferida nos seguintes (sem isso a senha iria a quem
# se passasse pelo destino).
MONTA=()
if [ "$DESTINO" = sftp ]; then
  CONHECIDOS="$DIR/.backup-known_hosts"
  PORTA="${DESTINO_PORTA:-0}"
  [ "$PORTA" != 0 ] || PORTA=22
  ENTRADA="$DESTINO_HOST"
  [ "$PORTA" = 22 ] || ENTRADA="[$DESTINO_HOST]:$PORTA"
  touch "$CONHECIDOS"
  if ! grep -qF "$ENTRADA " "$CONHECIDOS"; then
    docker image inspect tramo-scan:1 > /dev/null 2>&1 ||
      printf 'FROM alpine:3.20\nRUN apk add --no-cache openssh-client-default\n' | docker build -q -t tramo-scan:1 - > /dev/null 2>&1 ||
      { echo "não consegui preparar a conferência da chave do destino"; exit 1; }
    CHAVES="$(docker run --rm tramo-scan:1 ssh-keyscan -T 20 -p "$PORTA" "$DESTINO_HOST" 2> /dev/null | grep -v '^#' || true)"
    [ -n "$CHAVES" ] || { echo "não consegui falar com o servidor de destino: confira o endereço e a porta"; exit 1; }
    printf '%s\n' "$CHAVES" >> "$CONHECIDOS"
  fi
  chmod 644 "$CONHECIDOS"
  export RCLONE_CONFIG_D_KNOWN_HOSTS_FILE=/known_hosts
  VARS+=(RCLONE_CONFIG_D_KNOWN_HOSTS_FILE)
  MONTA=(-v "$CONHECIDOS:/known_hosts:ro")
fi

ENVS=()
for v in "${VARS[@]}"; do ENVS+=(-e "$v"); done
ERRO="$(mktemp)"
trap 'rm -f "$ERRO"' EXIT
rc() {
  docker run --rm "${ENVS[@]}" ${MONTA[@]+"${MONTA[@]}"} -v "$DIR/backups:/b:ro" --user "$(id -u):$(id -g)" -e HOME=/tmp "$IMAGEM" \
    --config /dev/null --contimeout 20s --timeout 5m --retries 2 --low-level-retries 3 "$@" > /dev/null 2> "$ERRO"
}

if ! rc copy "/b/$NOME" "$ALVO"; then
  cat "$ERRO" >&2
  # sem repetir a mensagem do rclone no painel: ela pode citar o usuario e o servidor
  if grep -qiE 'unable to authenticate|530 |login authentication failed|unauthorized|bad_auth_token' "$ERRO"; then
    echo "o destino recusou o usuário ou a senha"
  elif grep -qiE 'no such host|connection refused|i/o timeout|no route to host|network is unreachable' "$ERRO"; then
    echo "não consegui falar com o servidor de destino: confira o endereço e a porta"
  elif grep -qiE 'x509|certificate' "$ERRO"; then
    echo "o certificado do destino não confere com o endereço informado"
  elif [ "$DESTINO" = ftps ] && grep -qi 'failed to make FTP connection' "$ERRO"; then
    echo "o destino não aceitou a conexão segura (FTPS): confira o endereço e a porta"
  elif grep -qiE 'knownhosts|key mismatch|host key' "$ERRO"; then
    echo "a chave do servidor de destino mudou; se a troca foi esperada, apague o arquivo .backup-known_hosts no servidor"
  elif grep -qiE 'permission denied|553 |550 ' "$ERRO"; then
    echo "o destino não deixou gravar na pasta"
  else
    echo "o envio ao destino falhou (detalhe em backups/cron.log ou na saída do backup.sh)"
  fi
  exit 1
fi

# retencao no destino: so as copias deste tipo e deste ambiente
rc delete "$ALVO" --max-depth 1 --include "tramo-$TIPO-$AMB-*.zip" --min-age "${DESTINO_DIAS:-30}d" ||
  { cat "$ERRO" >&2; echo "AVISO: nao consegui apagar copias antigas no destino" >&2; }
