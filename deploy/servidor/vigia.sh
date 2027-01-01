#!/usr/bin/env bash
# Reinicia sozinho o programa que travou: no ar, mas sem responder. O que cai o Docker ja sobe de novo (restart:
# unless-stopped); um travado ele so marca como "unhealthy" e deixa la. O aplicar.sh agenda este script no cron, a cada minuto.
#
# Uso: /opt/tramo/<hml|prd>/vigia.sh          (o que fez fica em vigia.log)
#
# Regras:
#   - so os programas do Tramo; o Postgres e o Redis nunca sao reiniciados daqui (guardam dado: uma pessoa decide);
#   - com o Postgres ou o Redis fora do ar ninguem e reiniciado: reiniciar a API nao conserta o banco;
#   - precisa estar sem responder em duas conferencias seguidas (uma lentidao de segundos passa sozinha);
#   - no maximo 3 vezes por hora cada um: se nao resolveu, reiniciar nao e o remedio, e so se registra;
#   - parado enquanto o aplicar.sh troca a versao (a API pode estar aplicando migrations).
set -uo pipefail
DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$DIR" || exit 1
[ -f .env ] || exit 0
PROJETO="$(grep -m1 '^COMPOSE_PROJECT_NAME=' .env | cut -d= -f2-)"
[ -n "$PROJETO" ] || exit 0
exec 9> .vigia.lock
flock -n 9 || exit 0

LOG=vigia.log
ESTADO=.vigia        # <servico>.suspeito = nome do container visto sem responder; <servico>.vezes = quando foi reiniciado
mkdir -p "$ESTADO"
touch "$LOG"
AGORA="$(date +%s)"
diz() { printf '%s %s\n' "$(date -u '+%Y-%m-%d %H:%M:%S')" "$*" >> "$LOG"; }

# container com o servico $1 deste ambiente e a saude dele: healthy, unhealthy, starting ou vazio (parado ou inexistente)
container() { docker ps -q --filter "label=com.docker.compose.project=$PROJETO" --filter "label=com.docker.compose.service=$1" 2> /dev/null | head -n 1; }
saude() { [ -n "$1" ] && docker inspect -f '{{if .State.Health}}{{.State.Health.Status}}{{end}}' "$1" 2> /dev/null; }

for s in postgres redis; do
  if [ "$(saude "$(container "$s")")" != healthy ]; then
    # uma linha por queda, nao uma por minuto
    [ -f "$ESTADO/$s.fora" ] || diz "$s nao esta respondendo: nenhum programa sera reiniciado ate ele voltar"
    touch "$ESTADO/$s.fora"
    rm -f "$ESTADO"/*.suspeito
    exit 0
  fi
  [ ! -f "$ESTADO/$s.fora" ] || { rm -f "$ESTADO/$s.fora"; diz "$s voltou"; }
done

for s in api admin audit sendmail web medidor; do
  c="$(container "$s")"
  if [ "$(saude "$c")" != unhealthy ]; then
    rm -f "$ESTADO/$s.suspeito" "$ESTADO/$s.desistiu"
    continue
  fi
  if [ "$(cat "$ESTADO/$s.suspeito" 2> /dev/null)" != "$c" ]; then
    printf '%s\n' "$c" > "$ESTADO/$s.suspeito"
    continue
  fi
  touch "$ESTADO/$s.vezes"
  awk -v corte="$((AGORA - 3600))" '$1 > corte' "$ESTADO/$s.vezes" > "$ESTADO/$s.vezes.novo" && mv "$ESTADO/$s.vezes.novo" "$ESTADO/$s.vezes"
  if [ "$(wc -l < "$ESTADO/$s.vezes")" -ge 3 ]; then
    [ -f "$ESTADO/$s.desistiu" ] || diz "$s continua sem responder depois de 3 reinicios em uma hora: precisa de uma pessoa (docker compose logs $s)"
    touch "$ESTADO/$s.desistiu"
    continue
  fi
  printf '%s\n' "$AGORA" >> "$ESTADO/$s.vezes"
  rm -f "$ESTADO/$s.suspeito"
  diz "$s travou (no ar, sem responder): reiniciando"
  # as ultimas linhas antes de reiniciar ajudam a achar a causa
  docker logs --tail 20 "$c" 2>&1 | cut -c1-300 | sed 's/^/    /' >> "$LOG"
  if docker restart -t 20 "$c" > /dev/null 2>&1; then diz "$s reiniciado"; else diz "$s nao reiniciou"; fi
done

# o registro nao cresce sem fim
if [ "$(wc -l < "$LOG" 2> /dev/null || echo 0)" -gt 5000 ]; then tail -n 2000 "$LOG" > "$LOG.novo" && mv "$LOG.novo" "$LOG"; fi
exit 0
