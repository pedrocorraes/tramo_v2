#!/usr/bin/env bash
# Diz ao medidor (container "medidor", abas Desempenho e Redis do painel) qual container e de qual programa. Ele le o uso de
# processador e memoria direto do Linux, e la so aparece o numero do container. Assim ele nao precisa de acesso ao Docker,
# que daria o controle do servidor inteiro. O aplicar.sh agenda este script no cron, a cada minuto. So le.
#
# Uso: /opt/tramo/<hml|prd>/medidor.sh     grava medidor/programas: servico|container|estado|saude|no ar desde|reinicios
set -uo pipefail
DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$DIR" || exit 1
[ -f .env ] || exit 0
PROJETO="$(grep -m1 '^COMPOSE_PROJECT_NAME=' .env | cut -d= -f2-)"
[ -n "$PROJETO" ] || exit 0
mkdir -p medidor && chmod 755 medidor
LISTA="$(docker ps -q --no-trunc --filter "label=com.docker.compose.project=$PROJETO" 2> /dev/null)"
[ -n "$LISTA" ] || exit 0
{
  echo "#$(date +%s)"
  # shellcheck disable=SC2086
  docker inspect --format '{{index .Config.Labels "com.docker.compose.service"}}|{{.Id}}|{{.State.Status}}|{{if .State.Health}}{{.State.Health.Status}}{{end}}|{{.State.StartedAt}}|{{.RestartCount}}' $LISTA 2> /dev/null
} > medidor/programas.novo
# troca de uma vez: o medidor nunca le o arquivo pela metade
chmod 644 medidor/programas.novo && mv medidor/programas.novo medidor/programas
