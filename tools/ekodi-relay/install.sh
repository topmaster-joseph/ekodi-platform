#!/usr/bin/env bash
# EKODI 중계서버 설치 (EKODI-RELAY-001). Ubuntu 22.04/24.04 (amd64·arm64) 새 서버에서 root로 한 번 실행:
#   curl -fsSL https://raw.githubusercontent.com/topmaster-joseph/ekodi-platform/main/tools/ekodi-relay/install.sh | sudo bash
# 결과: 브라우저 방송 준비실 → (WHIP) → 이 서버 → 유튜브·페이스북·인스타그램 등 동시 송출.
# 끝에 나오는 「연결 정보」(주소·관리 토큰·방송 비밀번호)를 에코디에 등록하면 된다. 이 값들은 저장소에 넣지 않는다.
set -euo pipefail
MEDIAMTX_VERSION="${MEDIAMTX_VERSION:-v1.9.3}"
REPO_RAW="${REPO_RAW:-https://raw.githubusercontent.com/topmaster-joseph/ekodi-platform/main/tools/ekodi-relay}"
[[ $EUID -eq 0 ]] || { echo "root로 실행해 주세요 (sudo)"; exit 1; }

arch=$(dpkg --print-architecture)
case "$arch" in amd64) mtx_arch=amd64 ;; arm64) mtx_arch=arm64v8 ;; *) echo "지원하지 않는 CPU: $arch"; exit 1 ;; esac

echo "[1/6] 기본 패키지"
apt-get update -qq
DEBIAN_FRONTEND=noninteractive apt-get install -y -qq ffmpeg jq curl ca-certificates debian-keyring debian-archive-keyring apt-transport-https gnupg nodejs ufw >/dev/null
node -e 'process.exit(Number(process.versions.node.split(".")[0])>=18?0:1)' || {
  curl -fsSL https://deb.nodesource.com/setup_20.x | bash - >/dev/null && apt-get install -y -qq nodejs >/dev/null; }

echo "[2/6] Caddy (HTTPS 자동 인증서)"
if ! command -v caddy >/dev/null; then
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' > /etc/apt/sources.list.d/caddy-stable.list
  apt-get update -qq && apt-get install -y -qq caddy >/dev/null
fi

echo "[3/6] MediaMTX ${MEDIAMTX_VERSION} (공식 체크섬 확인)"
tmp=$(mktemp -d)
file="mediamtx_${MEDIAMTX_VERSION}_linux_${mtx_arch}.tar.gz"
base="https://github.com/bluenviron/mediamtx/releases/download/${MEDIAMTX_VERSION}"
curl -fsSL -o "$tmp/$file" "$base/$file"
curl -fsSL -o "$tmp/checksums.sha256" "$base/checksums.sha256"
(cd "$tmp" && grep " ${file}\$" checksums.sha256 | sha256sum -c -) || { echo "체크섬 불일치 — 중단"; exit 1; }
mkdir -p /opt/ekodi-relay
tar -xzf "$tmp/$file" -C "$tmp" mediamtx
install -m 755 "$tmp/mediamtx" /opt/ekodi-relay/mediamtx
rm -rf "$tmp"

echo "[4/6] 에코디 중계 파일"
for f in mediamtx.yml fanout.sh relay-agent.mjs; do curl -fsSL -o "/opt/ekodi-relay/$f" "$REPO_RAW/$f"; done
chmod 755 /opt/ekodi-relay/fanout.sh
mkdir -p /etc/ekodi-relay/destinations /var/log/ekodi-relay
chmod 700 /etc/ekodi-relay /etc/ekodi-relay/destinations
[[ -s /etc/ekodi-relay/admin.token ]] || head -c 32 /dev/urandom | od -An -tx1 | tr -d ' \n' > /etc/ekodi-relay/admin.token
[[ -s /etc/ekodi-relay/publish.secret ]] || head -c 24 /dev/urandom | od -An -tx1 | tr -d ' \n' > /etc/ekodi-relay/publish.secret
chmod 600 /etc/ekodi-relay/admin.token /etc/ekodi-relay/publish.secret
sed -i "s/__PUBLISH_SECRET__/$(cat /etc/ekodi-relay/publish.secret)/" /opt/ekodi-relay/mediamtx.yml
chmod 600 /opt/ekodi-relay/mediamtx.yml

ip=$(curl -fsS https://api.ipify.org)
host="${RELAY_HOST:-${ip//./-}.sslip.io}"
cat > /etc/caddy/Caddyfile <<CADDY
${host} {
  encode gzip
  handle /agent/* { reverse_proxy 127.0.0.1:8890 }
  handle { reverse_proxy 127.0.0.1:8889 }
  header -Server
}
CADDY

echo "[5/6] 서비스 등록 (죽으면 자동 재시작)"
cat > /etc/systemd/system/ekodi-relay-mediamtx.service <<UNIT
[Unit]
Description=EKODI relay engine (MediaMTX)
After=network-online.target
[Service]
ExecStart=/opt/ekodi-relay/mediamtx /opt/ekodi-relay/mediamtx.yml
Restart=always
RestartSec=3
[Install]
WantedBy=multi-user.target
UNIT
cat > /etc/systemd/system/ekodi-relay-agent.service <<UNIT
[Unit]
Description=EKODI relay AI agent
After=ekodi-relay-mediamtx.service
[Service]
ExecStart=/usr/bin/node /opt/ekodi-relay/relay-agent.mjs
Restart=always
RestartSec=3
[Install]
WantedBy=multi-user.target
UNIT
systemctl daemon-reload
systemctl enable --now ekodi-relay-mediamtx ekodi-relay-agent >/dev/null
systemctl restart caddy

echo "[6/6] 방화벽: 22(SSH), 80·443(HTTPS), 8189(방송 영상 UDP/TCP)"
ufw allow 22/tcp >/dev/null; ufw allow 80/tcp >/dev/null; ufw allow 443/tcp >/dev/null
ufw allow 8189/udp >/dev/null; ufw allow 8189/tcp >/dev/null
ufw --force enable >/dev/null

echo
echo "===== 에코디 중계서버 연결 정보 (에코디에 등록, 다른 곳에 공유 금지) ====="
echo "주소:          https://${host}"
echo "관리 토큰:      $(cat /etc/ekodi-relay/admin.token)"
echo "방송 비밀번호:  $(cat /etc/ekodi-relay/publish.secret)"
echo "확인:          curl https://${host}/agent/health"
echo "클라우드 방화벽(보안 목록)에서도 80·443/tcp, 8189/udp·tcp를 열어 주세요."
