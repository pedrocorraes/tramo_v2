#!/usr/bin/env bash
# Prepara uma VPS Ubuntu 24.04 (ou Debian 12) para o Tramo. Roda UMA vez, como root (o app usa sudo):
#   sudo bash preparar-vps.sh <usuario-do-deploy>
# Instala: Docker (repositorio oficial) com o plugin compose, nginx, certbot, ufw (so 22, 80 e 443), fail2ban e
# atualizacoes automaticas de seguranca. Cria /opt/tramo/hml e /opt/tramo/prd, do usuario do deploy, que entra no
# grupo docker. Pode rodar de novo: o que ja existe fica.
set -euo pipefail
[ "$(id -u)" -eq 0 ] || { echo "ERRO: rode com sudo" >&2; exit 1; }
USUARIO="${1:-}"
[ -n "$USUARIO" ] && id "$USUARIO" > /dev/null 2>&1 || { echo "uso: preparar-vps.sh <usuario-existente>" >&2; exit 2; }
export DEBIAN_FRONTEND=noninteractive

echo "### 1/6 pacotes do sistema"
apt-get update -q
apt-get install -y -q ca-certificates curl gnupg nginx certbot python3-certbot-nginx ufw fail2ban unattended-upgrades cron

echo "### 2/6 Docker"
if ! command -v docker > /dev/null; then
  . /etc/os-release
  install -m 0755 -d /etc/apt/keyrings
  curl -fsSL "https://download.docker.com/linux/$ID/gpg" -o /etc/apt/keyrings/docker.asc
  chmod a+r /etc/apt/keyrings/docker.asc
  echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/$ID $VERSION_CODENAME stable" \
    > /etc/apt/sources.list.d/docker.list
  apt-get update -q
  apt-get install -y -q docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
fi
systemctl enable --now docker
usermod -aG docker "$USUARIO"
# Logs dos containers com teto (sem isso enchem o disco)
if [ ! -f /etc/docker/daemon.json ]; then
  printf '{\n  "log-driver": "json-file",\n  "log-opts": { "max-size": "20m", "max-file": "5" }\n}\n' > /etc/docker/daemon.json
  systemctl restart docker
fi

echo "### 3/6 firewall (22, 80, 443)"
ufw allow OpenSSH
ufw allow 80/tcp
ufw allow 443/tcp
ufw --force enable

echo "### 4/6 fail2ban e atualizacoes de seguranca"
systemctl enable --now fail2ban
dpkg-reconfigure -f noninteractive unattended-upgrades

echo "### 5/6 pastas /opt/tramo/{hml,prd}"
for amb in hml prd; do
  install -d -m 750 -o "$USUARIO" -g "$USUARIO" "/opt/tramo/$amb"
done

echo "### 6/6 nginx"
systemctl enable --now nginx
echo "OK. Saia e entre de novo no SSH para o grupo docker valer para $USUARIO."
