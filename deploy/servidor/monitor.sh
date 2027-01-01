#!/usr/bin/env bash
# Le a saude e a seguranca deste ambiente e manda os numeros para a tramo-admin, que decide o que e alerta e avisa por
# e-mail (painel: Sistema, Monitor e alertas). O aplicar.sh agenda no cron, a cada 3 minutos. So le: nao muda nada.
#
# Uso: /opt/tramo/<hml|prd>/monitor.sh            (falhas ficam em monitor.log)
#      /opt/tramo/<hml|prd>/monitor.sh --mostrar  (mostra a leitura, sem enviar)
#
# Se a tramo-admin nao responder em duas leituras seguidas, o aviso sai daqui mesmo, pelo container de e-mail, com a conta que
# ela deixou em .monitor/conta (so o dono le). Um servidor que cai inteiro nao avisa: para isso, so um servico de fora.
# O que o usuario do deploy nao pode conferir vai como "unknown" e nao gera alerta.
set -uo pipefail
DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$DIR" || exit 1
[ -f .env ] || exit 0
umask 077
do_env() { grep -m1 "^$1=" .env | cut -d= -f2-; }
PROJETO="$(do_env COMPOSE_PROJECT_NAME)"
DOMINIO="$(do_env DOMINIO)"
[ -n "$PROJETO" ] || exit 0

exec 8> .monitor.lock
flock -n 8 || exit 0
if [ "${1:-}" != --mostrar ]; then
  # deploy em andamento: programas parados sao esperados. O vigia.sh usa a mesma trava por alguns segundos.
  exec 9> .vigia.lock
  flock -w 30 9 || exit 0
  flock -u 9
  exec 9>&-
fi

ESTADO=.monitor
mkdir -p "$ESTADO"
LOG=monitor.log
touch "$LOG"
AGORA="$(date +%s)"
diz() { printf '%s %s\n' "$(date -u '+%Y-%m-%d %H:%M:%S')" "$*" >> "$LOG"; }
no_ar() { docker ps -q --filter "label=com.docker.compose.project=$PROJETO" --filter "label=com.docker.compose.service=$1" 2> /dev/null | head -n 1; }

# ---- programas
servicos() {
  local lista s linha estado
  lista="$(docker ps -a --filter "label=com.docker.compose.project=$PROJETO" \
    --format '{{.Label "com.docker.compose.service"}}|{{.State}}|{{.Status}}' 2> /dev/null)"
  for s in postgres redis sendmail api admin audit web $(case ",$(do_env COMPOSE_PROFILES)," in *,mailpit,*) echo mailpit ;; esac) \
    $(docker image inspect "tramo-medidor:$(do_env VERSAO)" > /dev/null 2>&1 && echo medidor); do
    linha="$(printf '%s\n' "$lista" | grep -m1 "^$s|")"
    case "$linha" in
      '') estado=missing ;;
      *'(unhealthy)'*) estado=unhealthy ;;
      *'(health: starting)'*) estado=starting ;;
      *'(healthy)'*) estado=healthy ;;
      *) estado="$(printf '%s' "$linha" | cut -d'|' -f2)" ;;
    esac
    echo "service.$s=$estado"
  done
}

vigia() {
  local corte f
  corte="$(date -u -d '1 hour ago' '+%Y-%m-%d %H:%M:%S')"
  echo "restarts=$(awk -v c="$corte" 'substr($0, 1, 19) >= c && / reiniciado$/ { n++ } END { print n + 0 }' vigia.log 2> /dev/null || echo 0)"
  echo "gave_up=$(for f in .vigia/*.desistiu; do [ -e "$f" ] && basename "$f" .desistiu; done | paste -sd, -)"
}

# ---- servidor
servidor() {
  local fim dias
  echo "disk=$(df -P "$DIR" | awk 'NR == 2 { sub("%", "", $5); print $5 }')"
  awk '/^MemTotal:/ { t = $2 } /^MemAvailable:/ { a = $2 } END { if (t > 0 && a != "") printf "memory=%d\n", (t - a) * 100 / t }' /proc/meminfo
  if [ -n "$DOMINIO" ]; then
    fim="$(timeout 10 openssl s_client -connect 127.0.0.1:443 -servername "$DOMINIO" < /dev/null 2> /dev/null | openssl x509 -noout -enddate 2> /dev/null | cut -d= -f2-)"
    [ -z "$fim" ] || echo "cert_days=$(( ($(date -d "$fim" +%s) - AGORA) / 86400 ))"
    # pelo caminho do cliente: nginx do servidor, certificado, web e API
    echo "site=$(curl -s -o /dev/null --max-time 15 --resolve "$DOMINIO:443:127.0.0.1" -w '%{http_code}' "https://$DOMINIO/api/health")"
  fi
  dias=-1
  [ ! -f /var/run/reboot-required ] || dias=$(( (AGORA - $(stat -c %Y /var/run/reboot-required)) / 86400 ))
  echo "reboot_days=$dias"
}

# ---- acesso
sim_nao() { if "$@" > /dev/null 2>&1; then echo yes; else echo no; fi; }
acesso() {
  local porta portas so_chave
  if [ -r /etc/ufw/ufw.conf ]; then echo "firewall=$(sim_nao grep -qi '^ENABLED=yes' /etc/ufw/ufw.conf)"; else echo firewall=unknown; fi
  if command -v systemctl > /dev/null; then
    echo "fail2ban=$(sim_nao systemctl is-active --quiet fail2ban)"
    echo "updates=$(sim_nao grep -rqsE '^[[:space:]]*APT::Periodic::Unattended-Upgrade[[:space:]]+"[1-9]' /etc/apt/apt.conf.d)"
  else
    echo fail2ban=unknown
    echo updates=unknown
  fi

  # As portas que o sshd escuta de fato. Sem root nao da para ler a configuracao dele, mas ele proprio diz o que aceita: uma
  # entrada sem credencial e recusada com a lista dos metodos. Uma vez por hora, para nao encher o log do servidor.
  porta="$(cat /etc/ssh/sshd_config /etc/ssh/sshd_config.d/*.conf 2> /dev/null | awk 'tolower($1) == "port" { print $2; exit }')"
  porta="${porta:-22}"
  if [ -n "$(find "$ESTADO/ssh" -mmin -60 2> /dev/null)" ]; then
    so_chave="$(cat "$ESTADO/ssh")"
  else
    so_chave=unknown
    case "$(timeout 15 ssh -F /dev/null -p "$porta" -o BatchMode=yes -o PreferredAuthentications=none -o StrictHostKeyChecking=no \
      -o UserKnownHostsFile=/dev/null -o ConnectTimeout=8 monitor@127.0.0.1 true 2>&1 < /dev/null | grep -i 'permission denied')" in
      '') ;;
      *password* | *keyboard-interactive*) so_chave=no ;;
      *publickey*) so_chave=yes ;;
    esac
    echo "$so_chave" > "$ESTADO/ssh"
  fi
  echo "ssh_key_only=$so_chave"

  if portas="$(ss -Hltn 2> /dev/null)"; then
    echo "ports=$(printf '%s\n' "$portas" | awk -v ssh="$porta" '
      { a = $4; p = a; sub(/.*:/, "", p); sub(/:[0-9]+$/, "", a); sub(/%.*/, "", a); gsub(/[][]/, "", a)
        if (a ~ /^127\./ || a == "::1" || a ~ /^::ffff:127\./ || p == "" || p == ssh || p == 80 || p == 443) next
        if (!(p in v)) { v[p] = 1; print p } }' | sort -n | head -n 20 | paste -sd, -)"
  else
    echo ports=unknown
  fi
}

# ---- API do Tramo: os ultimos 15 minutos do log de acesso
api_do_tramo() {
  local c
  c="$(no_ar api)"
  [ -n "$c" ] || return 0
  docker exec "$c" sh -c 'tail -q -c 8000000 /var/log/tramo/api.jsonl' 2> /dev/null | awk -v corte="$(date -u -d '15 minutes ago' '+%Y-%m-%dT%H:%M:%S')" '
    # o texto que vem do visitante chega com as aspas escapadas: nao se confunde com os campos do registro
    function campo(nome,   i, r) { i = index($0, "\"" nome "\":"); if (!i) return ""; r = substr($0, i + length(nome) + 3)
      if (substr(r, 1, 1) == "\"") { r = substr(r, 2); return substr(r, 1, index(r, "\"") - 1) } sub(/[,}].*/, "", r); return r }
    index($0, "\"kind\":\"access\"") && substr(campo("timestamp"), 1, 19) >= corte {
      s = campo("status")
      # 503 e resposta prevista (ex.: cobranca desligada)
      if (s == 500 || s == 502 || s == 504) erros++
      if (s == 429) barrados++
      if ((s == 401 || s == 429) && campo("path") ~ /^\/api\/v1\/auth\/login\/?$/) { logins++; ip = campo("ip"); if (ip != "") de[ip]++ }
    }
    END { m = ""; for (i in de) if (m == "" || de[i] > de[m]) m = i
      printf "api_errors=%d\napi_limited=%d\napi_login_failures=%d\napi_login_top=%s\n", erros, barrados, logins, m }'
}

LEITURA="$(servicos; vigia; servidor; acesso; api_do_tramo)"
if [ "${1:-}" = --mostrar ]; then printf '%s\n' "$LEITURA"; exit 0; fi

# ---- entrega a tramo-admin
ADMIN="$(no_ar admin)"
# voltou para uma versao que ainda nao tem o monitor: nada a entregar, e nao e falha
if [ -n "$ADMIN" ] && ! docker exec "$ADMIN" sh -c '[ -e /app/migrations/027_monitor.sql ] || [ ! -d /app/migrations ]' 2> /dev/null \
  && docker exec "$ADMIN" true 2> /dev/null; then exit 0; fi
if [ -n "$ADMIN" ] && RESPOSTA="$(printf '%s\n' "$LEITURA" | timeout 60 docker exec -i "$ADMIN" /app/TramoAdmin --monitor-report 2> /dev/null)"; then
  # a conta dos alertas de emergencia; sem ela (avisos desligados no painel) nada sai daqui
  printf '%s\n' "$RESPOSTA" | tr -d '\r' | sed -n 's/^MAIL //p' > "$ESTADO/conta.novo" && mv "$ESTADO/conta.novo" "$ESTADO/conta"
  rm -f "$ESTADO/falhas"
  FORA=0
else
  echo "$(( $(cat "$ESTADO/falhas" 2> /dev/null || echo 0) + 1 ))" > "$ESTADO/falhas"
  FORA="$(cat "$ESTADO/falhas")"
  [ "$FORA" -ne 1 ] || diz "a tramo-admin nao recebeu a leitura"
fi

# assunto na 1a linha, texto nas demais; quem envia e o container sendmail, com a chave que ja esta nele
enviar() {
  local s
  s="$(no_ar sendmail)"
  [ -n "$s" ] && [ -s "$ESTADO/conta" ] || return 1
  { sed -n '/^to=/p; /^smtp=/p; /^from=/p' "$ESTADO/conta"; cat; } | timeout 60 docker exec -i "$s" node -e '
    let t = ""; process.stdin.on("data", (d) => { t += d; }).on("end", async () => {
      const c = {}, corpo = [];
      for (const l of t.split("\n")) { const m = /^(to|smtp|from)=(.*)$/.exec(l); if (m && !(m[1] in c)) c[m[1]] = m[2]; else if (l) corpo.push(l); }
      const esc = (x) => x.replace(/&/g, "&amp;").replace(/</g, "&lt;");
      const r = await fetch("http://127.0.0.1:8025/v1/send", { method: "POST", signal: AbortSignal.timeout(50000),
        headers: { "Content-Type": "application/json", "X-Api-Key": process.env.SENDMAIL_API_KEY },
        body: JSON.stringify({ ...c, subject: corpo[0], html: corpo.map((l) => "<p>" + esc(l) + "</p>").join("") }) }).catch(() => ({ ok: false }));
      process.exit(r.ok ? 0 : 1);
    });' > /dev/null 2>&1
}

case "$(sed -n 's/^environment=//p' "$ESTADO/conta" 2> /dev/null)" in
  prd) AMBIENTE=Produção ;;
  hml) AMBIENTE=Homologação ;;
  *) AMBIENTE="$PROJETO" ;;
esac

if [ "$FORA" -ge 2 ]; then
  # so repete a cada 6 horas; um envio que falhou e tentado de novo na proxima leitura
  if [ -z "$(find "$ESTADO/avisado" -mmin -360 2> /dev/null)" ]; then
    if {
      echo "Tramo ($AMBIENTE): o painel e o monitor não estão respondendo"
      echo "O servidor está ligado, mas a API do painel administrativo não recebeu as duas últimas leituras do monitor. Os alertas do painel estão parados até ela voltar."
      echo "Situação dos programas: $(printf '%s\n' "$LEITURA" | sed -n 's/^service\.//p' | paste -sd' ' -)"
      echo "Disco: $(printf '%s\n' "$LEITURA" | sed -n 's/^disk=//p')% em uso. Memória: $(printf '%s\n' "$LEITURA" | sed -n 's/^memory=//p')% em uso."
    } | enviar; then touch "$ESTADO/avisado"; diz "aviso de emergencia enviado"; else diz "o aviso de emergencia nao saiu"; fi
  fi
elif [ "$FORA" -eq 0 ] && [ -f "$ESTADO/avisado" ]; then
  if {
    echo "Tramo ($AMBIENTE): o painel e o monitor voltaram"
    echo "A API do painel administrativo voltou a receber as leituras do monitor."
  } | enviar; then diz "aviso de retorno enviado"; fi
  rm -f "$ESTADO/avisado"
fi

if [ "$(wc -l < "$LOG" 2> /dev/null || echo 0)" -gt 2000 ]; then tail -n 500 "$LOG" > "$LOG.novo" && mv "$LOG.novo" "$LOG"; fi
exit 0
