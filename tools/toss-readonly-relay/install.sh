#!/usr/bin/env bash
# EKODI Toss read-only relay installer (Ubuntu 22.04/24.04, run as root on the fixed-IP server).
# Usage: sudo bash install.sh
# Afterwards: put credentials in /etc/ekodi-toss-relay.env (chmod 600) and register the printed IP in Toss WTS.
set -euo pipefail
[ "$(id -u)" = 0 ] || { echo "root로 실행하세요: sudo bash install.sh"; exit 1; }
apt-get update -qq
apt-get install -y -qq curl ca-certificates ufw debian-keyring debian-archive-keyring apt-transport-https gnupg >/dev/null
if ! command -v node >/dev/null || [ "$(node -p 'process.versions.node.split(".")[0]')" -lt 20 ]; then
  curl -fsSL https://deb.nodesource.com/setup_20.x | bash - >/dev/null && apt-get install -y -qq nodejs >/dev/null
fi
if ! command -v caddy >/dev/null; then
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' > /etc/apt/sources.list.d/caddy-stable.list
  apt-get update -qq && apt-get install -y -qq caddy >/dev/null
fi
id ekodi-relay >/dev/null 2>&1 || useradd --system --no-create-home --shell /usr/sbin/nologin ekodi-relay
install -d -o root -g root /opt/ekodi-toss-relay
install -m 0644 "$(dirname "$0")/relay.mjs" /opt/ekodi-toss-relay/relay.mjs
if [ ! -f /etc/ekodi-toss-relay.env ]; then
  umask 077
  cat > /etc/ekodi-toss-relay.env <<ENV
TOSS_CLIENT_ID=
TOSS_CLIENT_SECRET=
TOSS_RELAY_SHARED_SECRET=$(openssl rand -hex 32)
TOSS_RELAY_HOST=127.0.0.1
TOSS_RELAY_PORT=8790
ENV
  chown root:ekodi-relay /etc/ekodi-toss-relay.env; chmod 640 /etc/ekodi-toss-relay.env
fi
cat > /etc/systemd/system/ekodi-toss-relay.service <<UNIT
[Unit]
Description=EKODI Toss Securities read-only relay
After=network-online.target
[Service]
User=ekodi-relay
EnvironmentFile=/etc/ekodi-toss-relay.env
ExecStart=/usr/bin/node /opt/ekodi-toss-relay/relay.mjs
Restart=always
RestartSec=5
NoNewPrivileges=true
ProtectSystem=strict
ProtectHome=true
PrivateTmp=true
[Install]
WantedBy=multi-user.target
UNIT
IP=$(curl -fsS https://api.ipify.org)
HOSTNAME_TLS="${IP//./-}.sslip.io"
cat > /etc/caddy/Caddyfile <<CADDY
${HOSTNAME_TLS} {
  reverse_proxy 127.0.0.1:8790
}
CADDY
ufw allow OpenSSH >/dev/null; ufw allow 80/tcp >/dev/null; ufw allow 443/tcp >/dev/null; ufw --force enable >/dev/null
systemctl daemon-reload
systemctl enable --now ekodi-toss-relay >/dev/null
systemctl restart caddy
echo
echo "== 설치 완료 =="
echo "1) 토스증권 WTS > 설정 > Open API > 허용 IP 에 등록할 IP: ${IP}"
echo "2) /etc/ekodi-toss-relay.env 에 TOSS_CLIENT_ID / TOSS_CLIENT_SECRET 입력 후: systemctl restart ekodi-toss-relay"
echo "3) Cloudflare ekodi-auth-api 비밀값:"
echo "   TOSS_RELAY_URL=https://${HOSTNAME_TLS}"
echo "   TOSS_RELAY_SHARED_SECRET=(/etc/ekodi-toss-relay.env 의 같은 값)"
echo "   INVEST_TOSS_READONLY_ENABLED=true"
echo "확인: curl https://${HOSTNAME_TLS}/health"
