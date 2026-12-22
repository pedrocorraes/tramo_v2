#!/usr/bin/env bash
# Configura o nginx do host para um ambiente, a partir do .env dele. Roda como root (o app usa sudo):
#   sudo /opt/tramo/<hml|prd>/configurar-nginx.sh [email-para-o-certbot]
# Sem e-mail: so http (para conferir antes do DNS). Com e-mail: pede o certificado (o DNS ja deve apontar para a VPS).
set -euo pipefail
[ "$(id -u)" -eq 0 ] || { echo "ERRO: rode com sudo" >&2; exit 1; }

DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$DIR"
EMAIL="${1:-}"
[ -f .env ] || { echo "ERRO: $DIR/.env nao existe" >&2; exit 1; }
val() { grep -m1 "^$1=" .env | cut -d= -f2- || true; }

AMBIENTE="$(val AMBIENTE)"; DOMINIO="$(val DOMINIO)"; WEB_PORT="$(val WEB_PORT)"; MAILPIT_PORT="$(val MAILPIT_PORT)"
[[ "$AMBIENTE" =~ ^(hml|prd)$ ]] || { echo "ERRO: AMBIENTE invalido" >&2; exit 1; }
[[ "$DOMINIO" =~ ^[A-Za-z0-9.-]+$ ]] || { echo "ERRO: DOMINIO invalido: $DOMINIO" >&2; exit 1; }
[[ "$WEB_PORT" =~ ^[0-9]+$ ]] || { echo "ERRO: WEB_PORT invalida" >&2; exit 1; }

install -m 644 nginx-limites.conf /etc/nginx/conf.d/tramo-limites.conf

DESTINO="/etc/nginx/sites-available/tramo-$AMBIENTE"
CONF="$(sed -e "s/__AMBIENTE__/$AMBIENTE/g" -e "s/__DOMINIO__/$DOMINIO/g" -e "s/__WEB_PORT__/$WEB_PORT/g" \
             -e "s/__MAILPIT_PORT__/${MAILPIT_PORT:-8091}/g" nginx-host.conf.modelo)"
if [ "$AMBIENTE" = prd ]; then
  CONF="$(printf '%s\n' "$CONF" | sed '/__MAILPIT_INICIO__/,/__MAILPIT_FIM__/d')"
fi
# Se o certbot ja tinha posto o TLS neste arquivo, nao sobrescreve: so confere.
if [ -f "$DESTINO" ] && grep -q "managed by Certbot" "$DESTINO"; then
  echo "$DESTINO ja tem o TLS do certbot: mantido (apague-o para gerar de novo)"
else
  printf '%s\n' "$CONF" > "$DESTINO"
fi
ln -sf "$DESTINO" "/etc/nginx/sites-enabled/tramo-$AMBIENTE"
rm -f /etc/nginx/sites-enabled/default
nginx -t
systemctl reload nginx
echo "nginx: http://$DOMINIO -> 127.0.0.1:$WEB_PORT"

if [ -n "$EMAIL" ]; then
  certbot --nginx -d "$DOMINIO" --non-interactive --agree-tos -m "$EMAIL" --redirect
  nginx -t
  systemctl reload nginx
  echo "TLS ok: https://$DOMINIO"
fi
