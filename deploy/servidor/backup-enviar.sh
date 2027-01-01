#!/usr/bin/env bash
# Envia a copia com senha ao destino escolhido no painel: FTP com TLS pelo curl, SFTP e B2 pelo rclone em container. Chamado pelo
# backup.sh, que passa o destino nas variaveis DESTINO*. O segredo vai por variavel de ambiente, nunca na linha de
# comando. Em falha, a saida padrao leva UMA linha com o motivo (vai para o painel e para o e-mail de aviso).
#   ./backup-enviar.sh <arquivo.zip em backups/>
#   ./backup-enviar.sh --testar <hml|prd>          so testa: grava um arquivo pequeno no destino e o apaga (botao "Testar
#                                                  conexao" do painel, pelo pedidos.sh). A saida e uma linha; se parar
#                                                  no certificado, mais as linhas cert_*.
set -euo pipefail

DIR="$(cd "$(dirname "$0")" && pwd)"
TESTE=""
PRAZOS=(--contimeout 20s --timeout 5m --retries 2 --low-level-retries 3)
if [ "${1:-}" = --testar ]; then
  TESTE=1
  # quem testa esta esperando na tela
  PRAZOS=(--contimeout 15s --timeout 30s --retries 1 --low-level-retries 1)
  AMB="${2:-hml}"
  NOME="tramo-teste-$AMB-$(date -u +%Y%m%d-%H%M%S).txt"
else
  ARQUIVO="${1:-}"
  [ -f "$ARQUIVO" ] || { echo "a cópia a enviar não existe"; exit 1; }
  NOME="$(basename "$ARQUIVO")"
  [[ "$NOME" =~ ^tramo-(banco|arquivos|redis)-([a-z]+)-[0-9]{8}-[0-9]{6}\.zip$ ]] || { echo "nome de cópia inesperado"; exit 1; }
  TIPO="${BASH_REMATCH[1]}"
  AMB="${BASH_REMATCH[2]}"
fi
# ---------------------------------------------------------------- FTP com TLS (ftps)
# Pelo curl do servidor, e nao pelo rclone: muita hospedagem usa certificado proprio, que nenhuma autoridade reconhece, e o
# rclone so sabe aceitar qualquer um. O curl exige o certificado que a pessoa confirmou no painel (DESTINO_CERT), inclusive
# na conexao dos dados. Sem DESTINO_CERT, so certificado reconhecido. Usuario e senha vao pela entrada padrao.
if [ "$DESTINO" = ftps ]; then
  PORTA="${DESTINO_PORTA:-0}"
  [ "$PORTA" != 0 ] || PORTA=21
  ERRO="$(mktemp)"
  LOCAL="$DIR/backups/$NOME"
  trap 'rm -f "$ERRO"; [ -z "$TESTE" ] || rm -f "$LOCAL"' EXIT
  # TLS 1.2: no 1.3 o servidor manda avisos depois do aperto de mao; o curl as vezes fecha a conexao dos dados sem le-los, e o
  # servidor entende como queda (um envio em cada dez, no ensaio)
  TLS=(--tlsv1.2 --tls-max 1.2)
  [ -z "${DESTINO_CERT:-}" ] || TLS+=(--insecure --pinnedpubkey "sha256//$DESTINO_CERT")
  if [ -n "$TESTE" ]; then PRAZO=(--connect-timeout 15 --max-time 50); else PRAZO=(--connect-timeout 20 --speed-limit 1 --speed-time 300); fi

  na_url() {
    local LC_ALL=C s="$1" i c n
    for ((i = 0; i < ${#s}; i++)); do
      c="${s:i:1}"
      case "$c" in
        [A-Za-z0-9._/-]) printf '%s' "$c" ;;
        *) printf -v n '%d' "'$c"; printf '%%%02X' $((n & 255)) ;;
      esac
    done
  }
  # "/pasta" e a partir da raiz do servidor; "pasta", a partir da pasta inicial do usuario
  PASTA="${DESTINO_PASTA%/}"
  case "$DESTINO_PASTA" in /*) PASTA="%2F$(na_url "${PASTA#/}")" ;; *) PASTA="$(na_url "$PASTA")" ;; esac
  ALVO="ftp://$DESTINO_HOST:$PORTA/$PASTA/"

  ftps() {
    local cred="$DESTINO_USUARIO:$DESTINO_SEGREDO"
    cred="${cred//\\/\\\\}"
    printf 'user = "%s"\n' "${cred//\"/\\\"}" |
      curl -q --config - --silent --show-error --globoff --proto '=ftp' --ssl-reqd "${TLS[@]}" "${PRAZO[@]}" "$@" 2> "$ERRO"
  }

  # o certificado e publico: a tela o mostra para a pessoa comparar e confirmar
  certificado() {
    local pem pin
    pem="$(timeout 20 openssl s_client -starttls ftp -connect "$DESTINO_HOST:$PORTA" -servername "$DESTINO_HOST" < /dev/null 2> /dev/null | openssl x509 2> /dev/null)" || return 0
    pin="$(openssl x509 -pubkey -noout <<< "$pem" | openssl pkey -pubin -outform der 2> /dev/null | openssl dgst -sha256 -binary | base64)" || return 0
    echo "cert_pin=$pin"
    echo "cert_sha256=$(openssl x509 -noout -fingerprint -sha256 <<< "$pem" | cut -d= -f2)"
    echo "cert_name=$(openssl x509 -noout -subject -nameopt multiline <<< "$pem" | sed -n 's/^ *commonName *= //p' | tail -n1)"
    echo "cert_until=$(date -u -d "$(openssl x509 -noout -enddate <<< "$pem" | cut -d= -f2)" +%F 2> /dev/null || true)"
  }

  # do codigo de saida do curl ao motivo; a mensagem dele pode citar o usuario e o servidor, entao nao vai ao painel
  explicar() {
    local onde=""
    cat "$ERRO" >&2
    [ -n "$TESTE" ] || onde=": teste o destino de novo no painel e confirme"
    case "$1" in
      6) echo "não encontrei esse endereço: confira o nome do servidor" ;;
      7 | 28) echo "não consegui falar com o servidor de destino: confira o endereço e a porta" ;;
      51 | 60) echo "o certificado do servidor é próprio dele ou de outro endereço$onde"; [ -z "$TESTE" ] || certificado ;;
      90) echo "o certificado do servidor mudou$onde"; [ -z "$TESTE" ] || certificado ;;
      35 | 64) echo "o destino não aceitou a conexão segura: confira o endereço e a porta" ;;
      67) echo "o destino recusou o usuário ou a senha" ;;
      9 | 21 | 25) echo "o destino não deixou gravar na pasta" ;;
      *) echo "a conexão com o destino foi interrompida (código $1)" ;;
    esac
  }

  if [ -n "$TESTE" ]; then
    mkdir -p "$DIR/backups"
    echo "Teste de conexao do backup do Tramo. Pode apagar." > "$LOCAL"
  fi

  # sobe com outro nome e so troca no fim: uma copia pela metade nunca passa por boa
  enviar() { ftps --ftp-create-dirs --upload-file "$LOCAL" --quote "-RNFR $NOME.parte" --quote "-RNTO $NOME" "$ALVO$NOME.parte" > /dev/null; }
  rc=0
  enviar || rc=$?
  # queda no meio: mais uma tentativa. Fora de um teste, tambem quando o servidor nao responde.
  case "$rc" in
    18 | 52 | 55 | 56) sleep 2; rc=0; enviar || rc=$? ;;
    7 | 28 | 35) if [ -z "$TESTE" ]; then sleep 20; rc=0; enviar || rc=$?; fi ;;
  esac
  [ "$rc" = 0 ] || { explicar "$rc"; exit 1; }
  # servidor que nao informa o tamanho: vale a resposta do envio
  LA="$(ftps --head "$ALVO$NOME" | tr -d '\r' | sed -n 's/^Content-Length: *//p' || true)"
  [ -z "$LA" ] || [ "$LA" = "$(stat -c %s "$LOCAL")" ] || { echo "a cópia chegou incompleta ao destino"; exit 1; }

  if [ -n "$TESTE" ]; then
    if ftps --list-only --quote "-DELE $NOME" "$ALVO" > /dev/null; then
      echo "gravei e apaguei um arquivo de teste no destino"
    else
      echo "gravei no destino, mas ele não me deixou apagar: as cópias antigas vão se acumular lá, e o arquivo $NOME ficou"
    fi
    exit 0
  fi

  # retencao: so as copias deste tipo e deste ambiente, pela data que esta no nome
  CORTE="$(date -u -d "-${DESTINO_DIAS:-30} days" +%Y%m%d-%H%M%S)"
  APAGAR=()
  while IFS= read -r n; do
    n="${n%$'\r'}"
    n="${n##*/}"
    [[ "$n" =~ ^tramo-$TIPO-$AMB-([0-9]{8}-[0-9]{6})\.zip$ ]] && [[ "${BASH_REMATCH[1]}" < "$CORTE" ]] && APAGAR+=(--quote "-DELE $n")
  done < <(ftps --list-only "$ALVO" || true)
  [ "${#APAGAR[@]}" = 0 ] || ftps --list-only "${APAGAR[@]}" "$ALVO" > /dev/null ||
    { cat "$ERRO" >&2; echo "AVISO: nao consegui apagar copias antigas no destino" >&2; }
  exit 0
fi

# ---------------------------------------------------------------- SFTP e Backblaze B2 (rclone)
IMAGEM="${RCLONE_IMAGEM:-rclone/rclone:1}"

docker image inspect "$IMAGEM" > /dev/null 2>&1 || docker pull -q "$IMAGEM" > /dev/null 2>&1 ||
  { echo "não consegui baixar a ferramenta de envio (rclone)"; exit 1; }

# a senha do SFTP vai no formato "obscured" do rclone, gerado pela entrada padrao
esconder() { printf '%s' "$DESTINO_SEGREDO" | docker run --rm -i "$IMAGEM" obscure - 2> /dev/null; }

export RCLONE_CONFIG_D_TYPE RCLONE_CONFIG_D_HOST="$DESTINO_HOST" RCLONE_CONFIG_D_USER="$DESTINO_USUARIO" \
  RCLONE_CONFIG_D_PORT="" RCLONE_CONFIG_D_PASS="" RCLONE_CONFIG_D_ACCOUNT="" RCLONE_CONFIG_D_KEY=""
VARS=(RCLONE_CONFIG_D_TYPE)
case "$DESTINO" in
  sftp)
    RCLONE_CONFIG_D_TYPE=sftp
    RCLONE_CONFIG_D_PASS="$(esconder)" || { echo "não consegui preparar a senha do destino"; exit 1; }
    VARS+=(RCLONE_CONFIG_D_HOST RCLONE_CONFIG_D_USER RCLONE_CONFIG_D_PASS)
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
  [ "$PORTA" != 21 ] || { echo "a porta 21 é de FTP, e não de SFTP: troque o tipo do destino para FTP com TLS (FTPS)"; exit 1; }
  ENTRADA="$DESTINO_HOST"
  [ "$PORTA" = 22 ] || ENTRADA="[$DESTINO_HOST]:$PORTA"
  touch "$CONHECIDOS"
  if ! grep -qF "$ENTRADA " "$CONHECIDOS"; then
    docker image inspect tramo-scan:1 > /dev/null 2>&1 ||
      printf 'FROM alpine:3.20\nRUN apk add --no-cache openssh-client-default\n' | docker build -q -t tramo-scan:1 - > /dev/null 2>&1 ||
      { echo "não consegui preparar a conferência da chave do destino"; exit 1; }
    # o timeout de fora: um servidor que atende mas nao fala SSH deixaria o ssh-keyscan esperando
    CHAVES="$(timeout 40 docker run --rm tramo-scan:1 ssh-keyscan -T 15 -p "$PORTA" -- "$DESTINO_HOST" 2> /dev/null | grep -v '^#' || true)"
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
trap 'rm -f "$ERRO"; [ -z "$TESTE" ] || rm -f "$DIR/backups/$NOME"' EXIT
rc() {
  docker run --rm "${ENVS[@]}" ${MONTA[@]+"${MONTA[@]}"} -v "$DIR/backups:/b:ro" --user "$(id -u):$(id -g)" -e HOME=/tmp "$IMAGEM" \
    --config /dev/null "${PRAZOS[@]}" "$@" > /dev/null 2> "$ERRO"
}

if [ -n "$TESTE" ]; then
  mkdir -p "$DIR/backups"
  echo "Teste de conexao do backup do Tramo. Pode apagar." > "$DIR/backups/$NOME"
fi

if ! rc copy "/b/$NOME" "$ALVO"; then
  cat "$ERRO" >&2
  # sem repetir a mensagem do rclone no painel: ela pode citar o usuario e o servidor
  if grep -qiE 'unable to authenticate|unauthorized|bad_auth_token' "$ERRO"; then
    echo "o destino recusou o usuário ou a senha"
  elif grep -qiE 'no such host|connection refused|i/o timeout|no route to host|network is unreachable' "$ERRO"; then
    echo "não consegui falar com o servidor de destino: confira o endereço e a porta"
  elif grep -qiE 'knownhosts|key mismatch|host key' "$ERRO"; then
    echo "a chave do servidor de destino mudou; se a troca foi esperada, apague o arquivo .backup-known_hosts no servidor"
  elif grep -qiE 'permission denied' "$ERRO"; then
    echo "o destino não deixou gravar na pasta"
  else
    [ -z "$TESTE" ] || { echo "o destino não aceitou a gravação: confira os dados"; exit 1; }
    echo "o envio ao destino falhou (detalhe em backups/cron.log ou na saída do backup.sh)"
  fi
  exit 1
fi

if [ -n "$TESTE" ]; then
  # sem poder apagar, a conexao serve, mas a limpeza das copias antigas nao aconteceria
  if rc deletefile "$ALVO/$NOME"; then
    echo "gravei e apaguei um arquivo de teste no destino"
  else
    echo "gravei no destino, mas ele não me deixou apagar: as cópias antigas vão se acumular lá, e o arquivo $NOME ficou"
  fi
  exit 0
fi

# retencao no destino: so as copias deste tipo e deste ambiente
rc delete "$ALVO" --max-depth 1 --include "tramo-$TIPO-$AMB-*.zip" --min-age "${DESTINO_DIAS:-30}d" ||
  { cat "$ERRO" >&2; echo "AVISO: nao consegui apagar copias antigas no destino" >&2; }
