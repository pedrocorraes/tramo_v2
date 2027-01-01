#!/usr/bin/env bash
# Atende os pedidos do painel (Armazenamento e backup): testar a conexao com um destino e copiar um tipo de dado agora. O
# painel nao tem acesso ao Docker: ele grava o pedido no banco dele e deixa um arquivo vazio em pedidos/ (a "campainha").
# Este script ve a campainha, busca o pedido, executa com os mesmos roteiros do backup de todo dia e devolve o resultado.
#
# Uso: /opt/tramo/<hml|prd>/pedidos.sh      (cron, a cada minuto: olha a campainha a cada 3 segundos e sai antes do minuto
#                                            seguinte; sem pedido, e so uma olhada na pasta)
set -uo pipefail
DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$DIR" || exit 1
[ -f .env ] || exit 0
OLHADAS="${PEDIDOS_OLHADAS:-18}"
INTERVALO="${PEDIDOS_INTERVALO:-3}"

# um de cada vez: se o do minuto anterior ainda atende um teste, este sai
exec 9> "$DIR/.pedidos.lock"
flock -n 9 || exit 0

DC=(docker compose -f "$DIR/compose.yml" --env-file "$DIR/.env")
admin_cli() { timeout 90 "${DC[@]}" exec -T admin /app/TramoAdmin "$@"; }
AMB="$(grep -m1 '^AMBIENTE=' .env | cut -d= -f2-)"

# o resultado e o que o painel mostra; se o painel estiver reiniciando, insiste um pouco. Na resposta do teste, as linhas
# cert_* depois da primeira descrevem o certificado que a pessoa pode confirmar.
informar() {
  local id="$1" situacao="$2" mensagem="${3%%$'\n'*}" extra vez
  extra="$(grep -E '^cert_[a-z0-9]+=' <<< "$3" || true)"
  for vez in 1 2 3; do
    printf 'id=%s\nstatus=%s\nmessage=%s\n%s\n' "$id" "$situacao" "$mensagem" "$extra" | admin_cli --backup-request-done > /dev/null 2>&1 && return 0
    sleep 5
  done
  echo "AVISO: não consegui informar o resultado do pedido $id ao painel" >&2
}

testar() {
  local id="${REQ[id]}" motivo
  # variaveis so deste subprocesso: o segredo nunca vai na linha de comando
  if motivo="$(
    export DESTINO="${REQ[type]:-}" DESTINO_HOST="${REQ[host]:-}" DESTINO_PORTA="${REQ[port]:-0}" \
      DESTINO_USUARIO="${REQ[username]:-}" DESTINO_PASTA="${REQ[folder]:-}" DESTINO_BUCKET="${REQ[bucket]:-}" \
      DESTINO_KEY_ID="${REQ[key_id]:-}" DESTINO_CERT="${REQ[cert_pin]:-}" DESTINO_SEGREDO="${REQ[secret]:-}"
    timeout 150 bash "$DIR/backup-enviar.sh" --testar "${AMB:-hml}" 2> /dev/null
  )"; then
    informar "$id" ok "$motivo"
  else
    informar "$id" failed "${motivo:-o destino não respondeu a tempo}"
  fi
}

copiar() {
  local id="${REQ[id]}" item="${REQ[item]:-}" motivo=""
  # a trava e da copia, nao deste script: uma copia longa nao segura os testes de conexao
  (
    exec 8> "$DIR/.pedidos-copia.lock"
    flock 8
    bash "$DIR/backup.sh" --agora "$item" >> "$DIR/backups/cron.log" 2>&1 || motivo="a cópia parou antes de terminar (detalhe em backups/cron.log)"
    informar "$id" ok "$motivo"
  ) 9>&- < /dev/null > /dev/null 2>&1 &
}

for ((n = 0; n < OLHADAS; n++)); do
  if compgen -G "pedidos/pedido-*" > /dev/null; then
    rm -f pedidos/pedido-*
    while :; do
      declare -A REQ=()
      while IFS= read -r linha; do
        linha="${linha%$'\r'}"
        [[ "$linha" == "REQ "*=* ]] || continue
        linha="${linha#REQ }"
        REQ["${linha%%=*}"]="${linha#*=}"
      done < <(admin_cli --backup-request < /dev/null 2> /dev/null || true)
      [ -n "${REQ[id]:-}" ] || break
      case "${REQ[kind]:-}" in
        test) testar ;;
        run) copiar ;;
        *) informar "${REQ[id]}" failed "pedido desconhecido" ;;
      esac
      unset REQ
    done
  fi
  sleep "$INTERVALO"
done
