#!/usr/bin/env bash
# Aplica uma versao do Tramo num ambiente da VPS. Quem chama e o app de deploy, depois de enviar o pacote:
#   /opt/tramo/<hml|prd>/aplicar.sh <versao>            (pacote em pacotes/tramo-<versao>.tar.gz)
#   /opt/tramo/<hml|prd>/aplicar.sh <versao> --voltar   (volta para uma versao cujas imagens ja estao na VPS)
#
# Passos: carrega as imagens -> backup (obrigatorio em producao, se ja ha versao no ar) -> troca VERSAO no .env ->
# cria o papel e o banco da API administrativa (admin-banco.sql, idempotente) -> docker compose up -> espera /api/health
# dar 200 (ate 180 s) -> confere o painel de auditoria e a API administrativa (so aviso) -> carga inicial (so hml, uma vez)
# -> registra em RELEASES.
# Se a saude nao vier, volta sozinho para a versao anterior. ATENCAO: migration nova NAO se desfaz sozinha; se a versao
# nova aplicou migration e falhou, restaure o backup do passo 2 (o caminho sai no log).
set -euo pipefail

DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$DIR"
VERSAO="${1:-}"
MODO="${2:-}"
[ -n "$VERSAO" ] || { echo "uso: aplicar.sh <versao> [--voltar]" >&2; exit 2; }
[[ "$VERSAO" =~ ^[0-9A-Za-z._-]+$ ]] || { echo "ERRO: versao invalida: $VERSAO" >&2; exit 2; }
[ -f .env ] || { echo "ERRO: $DIR/.env nao existe (aba Servidor > Criar .env)" >&2; exit 1; }
chmod 600 .env
val() { grep -m1 "^$1=" .env | cut -d= -f2- || true; }

AMBIENTE="$(val AMBIENTE)"
WEB_PORT="$(val WEB_PORT)"
SEED="$(val SEED_INICIAL)"
[ "$AMBIENTE" = hml ] || [ "$AMBIENTE" = prd ] || { echo "ERRO: AMBIENTE no .env deve ser hml ou prd" >&2; exit 1; }
[ -n "$WEB_PORT" ] || { echo "ERRO: WEB_PORT vazio no .env" >&2; exit 1; }
DC=(docker compose -f "$DIR/compose.yml" --env-file "$DIR/.env")
touch RELEASES
mkdir -p backups pacotes
chmod 700 backups
ANTERIOR="$(tail -n 1 RELEASES | cut -f2)"
# O vigia.sh nao reinicia ninguem enquanto esta trava existir: a API pode estar aplicando migrations
exec 9> .vigia.lock
flock -w 90 9 || echo "AVISO: o vigia.sh nao soltou a trava; seguindo"

# Ambiente criado antes da API administrativa: completa o .env (segredo do banco dela, Swagger so na homologacao, CORS vazio).
# Idempotente: o que ja existe nao e tocado.
garantir_env_admin() {
  local pw
  [ -z "$(tail -c1 .env)" ] || echo >> .env
  pw="$(val ADMIN_DB_PASSWORD)"
  if [ -z "$pw" ]; then
    pw="$(od -An -N24 -tx1 /dev/urandom | tr -d ' \n')"
    sed -i '/^ADMIN_DB_PASSWORD=/d' .env
    printf 'ADMIN_DB_PASSWORD=%s\n' "$pw" >> .env
    echo "ADMIN_DB_PASSWORD criada no .env (guarde uma copia do .env no cofre de senhas)"
  fi
  if ! grep -q '^ADMIN_SWAGGER_ENABLED=' .env; then
    if [ "$AMBIENTE" = hml ]; then echo 'ADMIN_SWAGGER_ENABLED=true' >> .env; else echo 'ADMIN_SWAGGER_ENABLED=false' >> .env; fi
  fi
  grep -q '^ADMIN_CORS_ORIGINS=' .env || echo 'ADMIN_CORS_ORIGINS=' >> .env
  # Cobranca (Etapa 3): chaves e segredos da integracao com o Tramo. O que ja existe nao e tocado.
  local k s
  grep -q '^INTEGRATION_APP_KEY=' .env || echo 'INTEGRATION_APP_KEY=tramo-api' >> .env
  grep -q '^LICENSE_WEBHOOK_APP_KEY=' .env || echo 'LICENSE_WEBHOOK_APP_KEY=tramo-admin' >> .env
  # Na homologacao o simulador assina os proprios avisos e precisa de um segredo (a Etapa 5 troca pelo do Mercado Pago).
  for k in INTEGRATION_SECRET LICENSE_WEBHOOK_SECRET MEDIDOR_SECRET $( [ "$AMBIENTE" = hml ] && echo MP_WEBHOOK_SECRET ); do
    if [ -z "$(val $k)" ]; then
      s="$(od -An -N24 -tx1 /dev/urandom | tr -d ' \n')"
      sed -i "/^$k=/d" .env
      printf '%s=%s\n' "$k" "$s" >> .env
      echo "$k criado no .env (guarde uma copia do .env no cofre de senhas)"
    fi
  done
  for k in MP_WEBHOOK_SECRET MANAGEMENT_FRONT_URL; do   # vazios: sem aviso do Mercado Pago ate a Etapa 5; a tela da assinatura usa o dominio do front
    grep -q "^$k=" .env || echo "$k=" >> .env
  done
  # Etapa 5 (Mercado Pago de verdade) e consulta de SKU no Bling. Tudo comeca simulado; o resto e trocado a mao no .env.
  # BLING_TOKEN_KEY cifra os tokens do Bling no banco: gerada UMA vez; trocar depois obriga a conectar o Bling de novo.
  if [ -z "$(val BLING_TOKEN_KEY)" ]; then
    s="$(od -An -N32 -tx1 /dev/urandom | tr -d ' \n')"
    sed -i '/^BLING_TOKEN_KEY=/d' .env
    printf 'BLING_TOKEN_KEY=%s\n' "$s" >> .env
    echo "BLING_TOKEN_KEY criada no .env (guarde uma copia do .env no cofre de senhas)"
  fi
  grep -q '^MP_MODE=' .env || echo 'MP_MODE=sim' >> .env
  grep -q '^BLING_LOOKUP=' .env || echo 'BLING_LOOKUP=sim' >> .env
  for k in MP_ACCESS_TOKEN BLING_CLIENT_ID BLING_CLIENT_SECRET; do
    grep -q "^$k=" .env || echo "$k=" >> .env
  done
  # Para onde o Mercado Pago manda os avisos e para onde o comprador volta: o proprio dominio do ambiente.
  local dom
  dom="$(val DOMINIO)"
  if [ -n "$dom" ]; then
    [ -n "$(val MP_NOTIFICATION_URL)" ] || { sed -i '/^MP_NOTIFICATION_URL=/d' .env; echo "MP_NOTIFICATION_URL=https://$dom/admin-api/v1/webhooks/mercadopago" >> .env; }
    # o comprador volta para o sistema: o endereco do front, quando ele fica na hospedagem
    local front
    front="$(val FRONT_DOMINIO)"
    if [ -z "$(val MP_RETURN_URL)" ] || { [ -n "$front" ] && [ "$(val MP_RETURN_URL)" = "https://$dom/" ]; }; then
      sed -i '/^MP_RETURN_URL=/d' .env
      echo "MP_RETURN_URL=https://${front:-$dom}/" >> .env
    fi
  fi
  if [ "$(val MP_MODE)" = real ] && [ -z "$(val MP_ACCESS_TOKEN)" ]; then
    echo "AVISO: MP_MODE=real sem MP_ACCESS_TOKEN no .env: a cobranca vai falhar ao gerar o link de pagamento"
  fi
  # Etapa 4: a licenca vai para a rota da API do Tramo, pela rede interna do compose (a rota confere a assinatura)
  if [ -z "$(val LICENSE_WEBHOOK_URL)" ]; then
    sed -i '/^LICENSE_WEBHOOK_URL=/d' .env
    echo 'LICENSE_WEBHOOK_URL=http://api:9100/api/v1/integration/license' >> .env
  fi
}
garantir_env_admin

passo() { echo "### $*"; }
saude() {
  local _
  for _ in $(seq 1 60); do
    if curl -fs --max-time 5 -o /dev/null "http://127.0.0.1:$WEB_PORT/api/health"; then return 0; fi
    sleep 3
  done
  return 1
}
trocar_versao() { sed -i "s/^VERSAO=.*/VERSAO=$1/" .env; grep -q "^VERSAO=$1\$" .env || echo "VERSAO=$1" >> .env; }
# Sobe a versao $1. Versao antiga sem a imagem do painel de auditoria (tramo-audit), da API administrativa
# (tramo-admin) ou do medidor (tramo-medidor) sobe sem eles: a volta para tras nunca falha por causa deles.
subir() {
  local excluir=() servico servicos
  # a pasta tem de existir antes: se o Docker a criasse, ela seria do root e o medidor.sh nao gravaria nela
  mkdir -p medidor && chmod 755 medidor
  # a API administrativa (outro usuario) so cria arquivos vazios aqui; quem os ve e apaga e o pedidos.sh
  mkdir -p pedidos && chmod 733 pedidos
  for servico in audit admin medidor; do
    if ! docker image inspect "tramo-$servico:$1" > /dev/null 2>&1; then
      echo "AVISO: a versao $1 nao tem a imagem tramo-$servico; sobe sem ele"
      excluir+=("$servico")
    fi
  done
  if [ "${#excluir[@]}" -eq 0 ]; then
    "${DC[@]}" up -d --remove-orphans
  else
    # --scale x=0 nao serve: o compose tenta baixar a imagem mesmo assim. Sobe so os outros servicos ativos.
    servicos="$("${DC[@]}" config --services | grep -vxF "$(printf '%s\n' "${excluir[@]}")")"
    # shellcheck disable=SC2086
    "${DC[@]}" up -d --remove-orphans $servicos
  fi
}
# O painel nao entra na decisao de voltar a versao: se nao responder, e so aviso.
saude_painel() {
  local _
  docker image inspect "tramo-audit:$1" > /dev/null 2>&1 || return 0
  for _ in $(seq 1 20); do
    if curl -fs --max-time 5 -o /dev/null "http://127.0.0.1:$WEB_PORT/auditoria/api/health"; then echo "painel de auditoria: ok"; return 0; fi
    sleep 3
  done
  echo "AVISO: o painel de auditoria (/auditoria/) nao respondeu; a API esta no ar. Veja: docker compose logs audit"
}

# Papel e banco da API administrativa no Postgres do ambiente (so se a versao traz a imagem). A senha entra pela entrada
# padrao do psql (nao aparece na lista de processos). Devolve erro se nao deu; quem chama so avisa.
preparar_banco_admin() {
  local _ pw pguser
  docker image inspect "tramo-admin:$1" > /dev/null 2>&1 || return 0
  pw="$(val ADMIN_DB_PASSWORD)"
  pguser="$(val POSTGRES_USER)"; pguser="${pguser:-tramo}"
  [ -n "$pw" ] || { echo "ADMIN_DB_PASSWORD vazio no .env" >&2; return 1; }
  [ -f admin-banco.sql ] || { echo "admin-banco.sql nao esta na pasta do ambiente" >&2; return 1; }
  "${DC[@]}" up -d postgres
  for _ in $(seq 1 60); do
    # pela rede: no arranque provisorio da primeira instalacao o Postgres so atende pelo socket e depois reinicia
    if "${DC[@]}" exec -T postgres pg_isready -h 127.0.0.1 -U "$pguser" -d postgres -q; then break; fi
    sleep 2
  done
  { printf "\\set pw '%s'\n" "$pw"; cat admin-banco.sql; } \
    | "${DC[@]}" exec -T postgres psql -U "$pguser" -d postgres -X -q
}
# A API administrativa tambem nao entra na decisao de voltar a versao: se nao responder, e so aviso.
saude_admin() {
  local _
  docker image inspect "tramo-admin:$1" > /dev/null 2>&1 || return 0
  for _ in $(seq 1 20); do
    if curl -fs --max-time 5 -o /dev/null "http://127.0.0.1:$WEB_PORT/admin-api/health"; then echo "API administrativa: ok"; return 0; fi
    sleep 3
  done
  echo "AVISO: a API administrativa (/admin-api/) nao respondeu; a API do Tramo esta no ar. Veja: docker compose logs admin"
}

passo "1/6 imagens da versao $VERSAO"
if [ "$MODO" != "--voltar" ]; then
  PACOTE="pacotes/tramo-$VERSAO.tar.gz"
  [ -f "$PACOTE" ] || { echo "ERRO: $PACOTE nao existe" >&2; exit 1; }
  docker load -i "$PACOTE"
fi
for img in tramo-api tramo-sendmail tramo-web; do
  docker image inspect "$img:$VERSAO" > /dev/null || { echo "ERRO: imagem $img:$VERSAO nao esta na VPS" >&2; exit 1; }
done

passo "2/6 backup"
BACKUP_OK=""
if [ -n "$ANTERIOR" ]; then
  if "$DIR/backup.sh" --antes-do-deploy; then BACKUP_OK=1
  elif [ "$AMBIENTE" = prd ]; then echo "ERRO: backup falhou; em producao o deploy nao segue sem backup" >&2; exit 1
  else echo "AVISO: backup falhou (homologacao segue mesmo assim)"
  fi
else
  echo "primeira instalacao deste ambiente: nada para guardar"
fi

passo "3/6 subindo a versao $VERSAO (antes: ${ANTERIOR:-nenhuma})"
trocar_versao "$VERSAO"
if ! preparar_banco_admin "$VERSAO"; then
  echo "AVISO: nao consegui preparar o banco da API administrativa; ela pode nao subir (a API do Tramo segue)"
fi
subir "$VERSAO"

passo "4/6 conferindo a saude (/api/health)"
if ! saude; then
  echo "ERRO: a versao $VERSAO nao ficou saudavel. Ultimas linhas da API:" >&2
  "${DC[@]}" logs --tail 60 api >&2 || true
  if [ -n "$ANTERIOR" ] && [ "$ANTERIOR" != "$VERSAO" ]; then
    echo "voltando para $ANTERIOR..." >&2
    trocar_versao "$ANTERIOR"
    subir "$ANTERIOR"
    if saude; then echo "VOLTOU para $ANTERIOR (no ar)." >&2; else echo "ERRO: $ANTERIOR tambem nao respondeu" >&2; fi
    if [ -n "$BACKUP_OK" ]; then
      echo "Se a $VERSAO aplicou migration, o banco ficou adiante do codigo: restaure o ultimo backup de $DIR/backups." >&2
    fi
  fi
  exit 1
fi
saude_painel "$VERSAO"
saude_admin "$VERSAO"

passo "5/6 carga inicial"
if [ "$SEED" = "1" ] && [ ! -f .seed-ok ]; then
  for f in seed/plan-catalog.sql seed/v1-system-content.sql; do
    [ -f "$f" ] || { echo "ERRO: $f nao existe" >&2; exit 1; }
    echo "carregando $f"
    "${DC[@]}" exec -T postgres sh -c 'psql -q -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v ON_ERROR_STOP=1' < "$f"
  done
  touch .seed-ok
else
  echo "nada a carregar"
fi

passo "6/6 registro"
printf '%s\t%s\n' "$(date -u '+%Y-%m-%d %H:%M:%S')" "$VERSAO" >> RELEASES
# Guarda os 3 pacotes mais recentes e apaga imagens sem uso (as das versoes do RELEASES continuam se houver container)
# sem pacote nenhum (producao promovida) o ls falha, e o pipefail derrubaria o roteiro
{ ls -1t pacotes/tramo-*.tar.gz 2>/dev/null || true; } | tail -n +4 | xargs -r rm -f
docker image prune -f > /dev/null || true
# A versao ja esta no ar: falha no cron vira aviso, nao derruba o deploy
if [ -f vigia.sh ]; then
  chmod 750 vigia.sh
  if ! ( crontab -l 2>/dev/null | grep -vF "$DIR/vigia.sh" || true; echo "* * * * * $DIR/vigia.sh > /dev/null 2>&1" ) | crontab -; then
    echo "AVISO: nao consegui agendar o vigia.sh no cron; um programa que travar nao sera reiniciado sozinho"
  fi
fi
if [ -f medidor.sh ]; then
  chmod 750 medidor.sh
  ./medidor.sh || true
  if ! ( crontab -l 2>/dev/null | grep -vF "$DIR/medidor.sh" || true; echo "* * * * * $DIR/medidor.sh > /dev/null 2>&1" ) | crontab -; then
    echo "AVISO: nao consegui agendar o medidor.sh no cron; a aba Desempenho ficara sem processador e memoria"
  fi
fi
if [ -f pedidos.sh ]; then
  chmod 750 pedidos.sh
  if ! ( crontab -l 2>/dev/null | grep -vF "$DIR/pedidos.sh" || true; echo "* * * * * $DIR/pedidos.sh > /dev/null 2>&1" ) | crontab -; then
    echo "AVISO: nao consegui agendar o pedidos.sh no cron; os botoes Testar conexao e Fazer agora do painel nao respondem"
  fi
fi
if [ -f monitor.sh ]; then
  chmod 750 monitor.sh
  if ! ( crontab -l 2>/dev/null | grep -vF "$DIR/monitor.sh" || true; echo "*/3 * * * * sleep 20; $DIR/monitor.sh > /dev/null 2>&1" ) | crontab -; then
    echo "AVISO: nao consegui agendar o monitor.sh no cron; o painel nao recebera a leitura do servidor"
  fi
fi
if [ "$AMBIENTE" = prd ]; then
  if ! ( crontab -l 2>/dev/null | grep -v "$DIR/backup.sh" || true; echo "30 3 * * * $DIR/backup.sh >> $DIR/backups/cron.log 2>&1" ) | crontab -; then
    echo "AVISO: nao consegui agendar o backup diario no cron; agende $DIR/backup.sh a mao"
  fi
fi
echo "OK: $AMBIENTE na versao $VERSAO"
