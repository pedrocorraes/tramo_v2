#!/usr/bin/env bash
# Backup de um ambiente do Tramo na VPS, por tipo de dado: banco (Tramo e painel), arquivos dos clientes e Redis, com o
# mesmo carimbo. O que se copia, com que frequencia, para onde vai e por quanto tempo fica e escolhido no painel
# (Armazenamento e backup); o resultado de cada tipo volta para o painel. O banco guarda so o caminho dos arquivos: sem a
# copia deles a restauracao fica sem os anexos.
#
# Uso: /opt/tramo/<hml|prd>/backup.sh                    o que esta ligado e na vez (cron)
#      /opt/tramo/<hml|prd>/backup.sh --tudo             tudo o que esta ligado, agora (TramoServices)
#      /opt/tramo/<hml|prd>/backup.sh --agora <tipo>     so esse tipo (database, files ou redis), agora, mesmo desligado (botao
#                                                        "Fazer agora" do painel, pelo pedidos.sh)
#      /opt/tramo/<hml|prd>/backup.sh --antes-do-deploy  como o primeiro, e o banco e copiado no servidor mesmo desligado
# Na producao, o aplicar.sh agenda este script no cron (todo dia, 03:30 UTC) e o roda antes de cada deploy.
#
# Restaurar (API parada, banco novo e vazio):
#   docker compose -f compose.yml exec -T postgres pg_restore -U tramo -d tramo --clean --if-exists < backups/tramo-db-<carimbo>.dump
#   docker run --rm -v <projeto>_tramo_api_files:/data/files -v "$PWD/backups:/b" alpine:3.20 \
#     sh -c "cd /data/files && tar xzf /b/tramo-files-<carimbo>.tgz"
# O banco da API administrativa (API parada; o papel tramo_admin ja existe, criado pelo aplicar.sh):
#   docker compose -f compose.yml exec -T postgres pg_restore -U tramo -d tramo_admin --clean --if-exists --no-owner --role=tramo_admin < backups/tramo-admin-db-<carimbo>.dump
# Sem destino no painel, copie os backups para FORA da VPS (docs/PENDENCIAS.md, secao 4).
set -Eeuo pipefail

MODO=agendado
SO_ESTE=""
case "${1:-}" in
  "") ;;
  --tudo) MODO=tudo ;;
  --antes-do-deploy) MODO=deploy ;;
  --agora)
    MODO=agora
    SO_ESTE="${2:-}"
    case "$SO_ESTE" in database | files | redis) ;; *) echo "uso: backup.sh --agora database|files|redis" >&2; exit 2 ;; esac
    ;;
  *) echo "uso: backup.sh [--tudo | --agora <tipo> | --antes-do-deploy]" >&2; exit 2 ;;
esac

DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$DIR"
[ -f .env ] || { echo "ERRO: $DIR/.env nao existe" >&2; exit 1; }
val() { grep -m1 "^$1=" .env | cut -d= -f2- || true; }

PROJETO="$(val COMPOSE_PROJECT_NAME)"
PGUSER_="$(val POSTGRES_USER)"; PGUSER_="${PGUSER_:-tramo}"
PGDB_="$(val POSTGRES_DB)"; PGDB_="${PGDB_:-tramo}"
AMB="$(val AMBIENTE)"; AMB="${AMB:-hml}"
MANTER="$(val BACKUP_MANTER_DIAS)"; MANTER="${MANTER:-14}"
[ -n "$PROJETO" ] || { echo "ERRO: COMPOSE_PROJECT_NAME vazio no .env" >&2; exit 1; }

DEST="$DIR/backups"
mkdir -p "$DEST"
chmod 700 "$DEST"
CARIMBO="$(date -u +%Y%m%d-%H%M%S)"
DUMP="$DEST/tramo-db-$CARIMBO.dump"
ADMIN_DUMP="$DEST/tramo-admin-db-$CARIMBO.dump"
FILES="$DEST/tramo-files-$CARIMBO.tgz"
REDIS="$DEST/tramo-redis-$CARIMBO.tgz"
DC=(docker compose -f "$DIR/compose.yml" --env-file "$DIR/.env")

# 0) O que o painel pediu (linhas "CFG chave=valor"; nada e executado como codigo). Sem resposta (versao antiga da API
#    administrativa, ou fora do ar) copia tudo e nada sai do servidor.
declare -A CFG=()
INICIO="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
admin_cli() { timeout 90 "${DC[@]}" exec -T admin /app/TramoAdmin "$@"; }
while IFS= read -r linha; do
  linha="${linha%$'\r'}"
  [[ "$linha" == "CFG "*=* ]] || continue
  linha="${linha#CFG }"
  CFG["${linha%%=*}"]="${linha#*=}"
done < <(admin_cli --backup-config < /dev/null 2> /dev/null || true)
TEM_PAINEL=""
if [ "${CFG[configured]:-}" = 1 ]; then
  TEM_PAINEL=1
else
  echo "AVISO: o painel não respondeu: a cópia fica só no servidor e o resultado não é informado" >&2
fi
# regra de um tipo: cfg <tipo> <chave> <padrao>
cfg() {
  local v="${CFG[item.$1.$2]:-}"
  printf '%s' "${v:-$3}"
}

TIPOS=(database files redis)
declare -A NOME=([database]=banco [files]=arquivos [redis]=redis)
declare -A FAZ=() SO_LOCAL=() FALHOU=() MOTIVO=() ENVIADO=() ARQUIVO=() TAMANHO=() DIAS=()
for t in "${TIPOS[@]}"; do
  FAZ[$t]=0 SO_LOCAL[$t]=0 FALHOU[$t]=0 MOTIVO[$t]="" ENVIADO[$t]=0 ARQUIVO[$t]="" TAMANHO[$t]=0
  DIAS[$t]="$(cfg "$t" keep_local_days "$MANTER")"
  [[ "${DIAS[$t]}" =~ ^[0-9]+$ ]] || DIAS[$t]=14
  if [ "$MODO" = agora ]; then
    [ "$t" != "$SO_ESTE" ] || FAZ[$t]=1
  elif [ "$(cfg "$t" enabled 1)" = 1 ] && { [ "$MODO" = tudo ] || [ "$(cfg "$t" due 1)" = 1 ]; }; then
    FAZ[$t]=1
  fi
done
# antes de um deploy o banco e copiado sempre: e o que permite voltar a versao
if [ "$MODO" = deploy ] && [ "${FAZ[database]}" = 0 ]; then
  FAZ[database]=1
  SO_LOCAL[database]=1
fi

# O resultado de cada tipo vai para o painel em qualquer saida, inclusive quando um passo falha no meio.
GERAL=""
LINHA_ERRO=""
COPIA=""
PROTEGIDO=0
[ ! -s "$DIR/.backup-senha" ] || PROTEGIDO=1
relatar() {
  local codigo=$? t situacao motivo
  [ -n "$TEM_PAINEL" ] || return 0
  [ "$codigo" = 0 ] || GERAL="${GERAL:-o backup parou na linha ${LINHA_ERRO:-?} do backup.sh}"
  for t in "${TIPOS[@]}"; do
    [ "${FAZ[$t]}" = 1 ] && [ "${SO_LOCAL[$t]}" = 0 ] || continue
    situacao=ok
    motivo="${MOTIVO[$t]}"
    if [ "${FALHOU[$t]}" = 1 ] || { [ "$codigo" != 0 ] && [ "${ENVIADO[$t]}" = 0 ]; }; then
      situacao=failed
      motivo="${motivo:-$GERAL}"
    fi
    printf 'item=%s\nstatus=%s\nstarted_at=%s\nfile_name=%s\nsize_bytes=%s\nsent=%s\nprotected=%s\nerror=%s\n' \
      "$t" "$situacao" "$INICIO" "${ARQUIVO[$t]}" "${TAMANHO[$t]}" "${ENVIADO[$t]}" "$PROTEGIDO" "$motivo" |
      admin_cli --backup-report > /dev/null 2>&1 || echo "AVISO: não consegui informar o resultado ao painel" >&2
  done
}
trap 'LINHA_ERRO=$LINENO' ERR
trap relatar EXIT
falhar() { GERAL="$1"; echo "ERRO: $1" >&2; exit 1; }
# guarda o nome e o tamanho do que foi gerado para um tipo
gerado() {
  local t="$1" f total=0
  shift
  ARQUIVO[$t]="$(basename "$1")"
  for f in "$@"; do total=$((total + $(stat -c %s "$f"))); done
  TAMANHO[$t]=$total
}

if [ "${FAZ[database]}${FAZ[files]}${FAZ[redis]}" = 000 ]; then
  echo "nada a copiar agora (tipos desligados ou fora da vez)"
  exit 0
fi

# 1) Banco, em formato custom (comprimido; restaura com pg_restore).
if [ "${FAZ[database]}" = 1 ]; then
  "${DC[@]}" exec -T postgres pg_dump -U "$PGUSER_" -d "$PGDB_" -Fc > "$DUMP"
  [ -s "$DUMP" ] || falhar "backup vazio do banco"
  "${DC[@]}" exec -T postgres pg_restore -l < "$DUMP" > /dev/null || falhar "o dump do banco não abre no pg_restore"
  chmod 600 "$DUMP"
  gerado database "$DUMP"
  # o banco da API administrativa so existe em ambiente que ja a tem. Dono proprio, mesmo superusuario aqui.
  if [ "$("${DC[@]}" exec -T postgres psql -U "$PGUSER_" -d postgres -X -At -c "SELECT 1 FROM pg_database WHERE datname = 'tramo_admin'")" = "1" ]; then
    "${DC[@]}" exec -T postgres pg_dump -U "$PGUSER_" -d tramo_admin -Fc > "$ADMIN_DUMP"
    [ -s "$ADMIN_DUMP" ] || falhar "backup vazio do banco do painel"
    "${DC[@]}" exec -T postgres pg_restore -l < "$ADMIN_DUMP" > /dev/null || falhar "o dump do banco do painel não abre no pg_restore"
    chmod 600 "$ADMIN_DUMP"
    gerado database "$DUMP" "$ADMIN_DUMP"
  fi
fi

# 2) Arquivos: o volume que a API monta em /data/files, lido por um container descartavel e so leitura. O tar sai
#    pela saida padrao e quem grava e este script: o arquivo fica do usuario do deploy (nao do root do container),
#    e a retencao consegue apaga-lo depois. .storage.json fica de fora: ele tem a chave do armazenamento externo.
#    Com os arquivos (ou parte deles) no armazenamento externo (painel), o que nao esta no disco e baixado de la antes
#    para uma pasta temporaria; sem essa parte a copia seria incompleta, entao a falha e do tipo inteiro.
copiar_arquivos() {
  local volume="${PROJETO}_tramo_api_files" rede=()
  if [ "${CFG[storage.external]:-}" != 1 ]; then
    docker run --rm -v "$volume:/data/files:ro" alpine:3.20 \
      tar czf - --exclude=.storage.json --exclude=.storage.json.tmp -C /data/files . > "$FILES"
    return
  fi
  [ -n "${CFG[storage.secret]:-}" ] || { MOTIVO[files]="grave de novo a chave do armazenamento externo no painel"; return 1; }
  [ -z "${RCLONE_REDE:-}" ] || rede=(--network "$RCLONE_REDE")
  EXTERNO="$DEST/.externo-$CARIMBO"
  mkdir -p "$EXTERNO"
  # a chave vai por variavel de ambiente, nunca na linha de comando
  if ! RCLONE_CONFIG_EXT_TYPE=s3 RCLONE_CONFIG_EXT_PROVIDER=Other RCLONE_CONFIG_EXT_FORCE_PATH_STYLE=true \
    RCLONE_CONFIG_EXT_NO_CHECK_BUCKET=true \
    RCLONE_CONFIG_EXT_ENDPOINT="${CFG[storage.endpoint]:-}" RCLONE_CONFIG_EXT_REGION="${CFG[storage.region]:-}" \
    RCLONE_CONFIG_EXT_ACCESS_KEY_ID="${CFG[storage.key_id]:-}" RCLONE_CONFIG_EXT_SECRET_ACCESS_KEY="${CFG[storage.secret]}" \
    timeout 3600 docker run --rm "${rede[@]}" --user "$(id -u):$(id -g)" \
      -e RCLONE_CONFIG_EXT_TYPE -e RCLONE_CONFIG_EXT_PROVIDER -e RCLONE_CONFIG_EXT_FORCE_PATH_STYLE \
      -e RCLONE_CONFIG_EXT_NO_CHECK_BUCKET -e RCLONE_CONFIG_EXT_ENDPOINT -e RCLONE_CONFIG_EXT_REGION \
      -e RCLONE_CONFIG_EXT_ACCESS_KEY_ID -e RCLONE_CONFIG_EXT_SECRET_ACCESS_KEY \
      -v "$volume:/disco:ro" -v "$EXTERNO:/externo" "${RCLONE_IMAGEM:-rclone/rclone:1}" \
      copy "ext:${CFG[storage.bucket]:-}/${CFG[storage.prefix]:-}" /externo --config /dev/null --compare-dest /disco \
      --size-only --exclude '.tramo-teste-*' > /dev/null 2>&1; then
    MOTIVO[files]="não consegui buscar os arquivos no armazenamento externo"
    return 1
  fi
  # junta o que esta no disco com o que veio de fora e esvazia a pasta temporaria (o container escreve como root)
  docker run --rm -v "$volume:/data/files:ro" -v "$EXTERNO:/juntos" alpine:3.20 sh -c '
    trap "find /juntos -mindepth 1 -delete" EXIT
    cp -a /data/files/. /juntos/ && rm -f /juntos/.storage.json /juntos/.storage.json.tmp && tar czf - -C /juntos .' > "$FILES"
}
EXTERNO=""
if [ "${FAZ[files]}" = 1 ]; then
  if copiar_arquivos && [ -s "$FILES" ]; then
    chmod 600 "$FILES"
    gerado files "$FILES"
  else
    rm -f "$FILES"
    FALHOU[files]=1
    MOTIVO[files]="${MOTIVO[files]:-a cópia dos arquivos falhou}"
    echo "AVISO: ${MOTIVO[files]}" >&2
  fi
  [ -z "$EXTERNO" ] || rmdir "$EXTERNO" 2> /dev/null || true
fi

# 3) Redis (copia do AOF: sessoes, limites e filas). Falhar aqui nao derruba o resto.
if [ "${FAZ[redis]}" = 1 ]; then
  if docker run --rm -v "${PROJETO}_tramo_api_redisdata:/data/redis:ro" alpine:3.20 tar czf - -C /data/redis . > "$REDIS"; then
    chmod 600 "$REDIS"
    gerado redis "$REDIS"
  else
    rm -f "$REDIS"
    FALHOU[redis]=1
    MOTIVO[redis]="a cópia do Redis falhou"
    echo "AVISO: ${MOTIVO[redis]}" >&2
  fi
fi

# 4) Copia unica com senha com tudo o que foi copiado agora (o app TramoServices grava a senha e a busca). No "Fazer agora" de
#    um tipo nao: o TramoServices buscaria a mais nova achando que ela tem tudo.
if [ "$PROTEGIDO" = 1 ] && [ "$MODO" != agora ] && [ -f "$DIR/backup-cifrar.sh" ]; then
  if bash "$DIR/backup-cifrar.sh" "$CARIMBO"; then
    COPIA="$DEST/tramo-copia-$AMB-$CARIMBO.zip"
  else
    echo "AVISO: a copia com senha NAO foi gerada" >&2
  fi
fi

# 5) Retencao local, antes do envio: destino com problema nao pode encher o disco.
limpar() { find "$DEST" -maxdepth 1 -type f -name "$1" -mtime +"$2" -delete; }
limpar 'tramo-db-*' "${DIAS[database]}"
limpar 'tramo-admin-db-*' "${DIAS[database]}"
limpar 'tramo-banco-*' "${DIAS[database]}"
limpar 'tramo-copia-*' "${DIAS[database]}"
limpar 'tramo-files-*' "${DIAS[files]}"
limpar 'tramo-arquivos-*' "${DIAS[files]}"
limpar 'tramo-redis-*' "${DIAS[redis]}"

# 6) Envio: cada tipo com destino leva o seu proprio zip com senha. Falha aqui NAO derruba o script: o backup local esta
#    feito (o deploy segue e o TramoServices ainda busca a copia); o motivo vai para o painel, que avisa por e-mail.
for t in "${TIPOS[@]}"; do
  [ "${FAZ[$t]}" = 1 ] && [ "${SO_LOCAL[$t]}" = 0 ] && [ "${FALHOU[$t]}" = 0 ] || continue
  id="$(cfg "$t" destination '')"
  [ -n "$id" ] || continue
  if [ "$PROTEGIDO" = 0 ]; then
    MOTIVO[$t]="nada foi enviado: falta a senha das cópias no servidor. No TramoServices, tela Backups, clique em Fazer o backup agora: ele cria a senha"
  elif [ -z "${CFG[dest.$id.secret]:-}" ]; then
    MOTIVO[$t]="nada foi enviado: grave de novo a senha do destino no painel"
  elif ! bash "$DIR/backup-cifrar.sh" "$CARIMBO" "${NOME[$t]}" > /dev/null; then
    MOTIVO[$t]="nada foi enviado: a cópia com senha não foi gerada"
  else
    zip="$DEST/tramo-${NOME[$t]}-$AMB-$CARIMBO.zip"
    gerado "$t" "$zip"
    export DESTINO="${CFG[dest.$id.type]:-}" DESTINO_HOST="${CFG[dest.$id.host]:-}" DESTINO_PORTA="${CFG[dest.$id.port]:-0}" \
      DESTINO_USUARIO="${CFG[dest.$id.username]:-}" DESTINO_PASTA="${CFG[dest.$id.folder]:-}" \
      DESTINO_BUCKET="${CFG[dest.$id.bucket]:-}" DESTINO_KEY_ID="${CFG[dest.$id.key_id]:-}" \
      DESTINO_CERT="${CFG[dest.$id.cert_pin]:-}" \
      DESTINO_SEGREDO="${CFG[dest.$id.secret]}" DESTINO_DIAS="$(cfg "$t" keep_remote_days 30)"
    if motivo="$(bash "$DIR/backup-enviar.sh" "$zip")"; then
      ENVIADO[$t]=1
      echo "enviado ao destino: $(basename "$zip")"
    else
      MOTIVO[$t]="${motivo:-o envio ao destino falhou}"
    fi
    unset DESTINO_SEGREDO
    rm -f "$zip"
  fi
  [ "${ENVIADO[$t]}" = 1 ] || echo "AVISO (${NOME[$t]}): ${MOTIVO[$t]}" >&2
done

echo "backup ok:"
for t in "${TIPOS[@]}"; do
  [ "${FAZ[$t]}" = 1 ] && [ "${FALHOU[$t]}" = 0 ] && echo "  ${NOME[$t]}" || true
done
