#!/usr/bin/env bash
# EKODI 중계서버: 한 테넌트 경로(예: church)의 방송을 등록된 송출처 모두에 동시에 보낸다.
# MediaMTX가 방송이 들어올 때 실행하고(runOnReady), 프로세스가 끝나면 다시 실행한다(runOnReadyRestart).
# - 영상은 다시 인코딩하지 않는다(copy). 브라우저 Opus 음성만 RTMP용 AAC로 바꾼다.
# - tee + onfail=ignore: 한 채널이 실패해도 다른 채널은 계속 나간다.
# - 송출 키는 /etc/ekodi-relay/destinations/<경로>.json(권한 600)에만 있고, 로그에는 남기지 않는다.
set -euo pipefail
path="${1:-}"
[[ "$path" =~ ^[a-z][a-z0-9-]{1,30}$ ]] || { echo "invalid path" >&2; exit 2; }
conf="/etc/ekodi-relay/destinations/${path}.json"
log="/var/log/ekodi-relay/${path}.log"
mkdir -p /var/log/ekodi-relay

if [[ ! -s "$conf" ]]; then
  echo "$(date -Is) ${path}: 송출처 없음 — 대기" >> "$log"
  sleep 30; exit 0
fi

# enabled 송출처만 'url/key' 로 합친다 (jq 필요). 키는 화면·로그에 출력하지 않는다.
mapfile -t outs < <(jq -r '.[] | select(.enabled != false) | (.url | rtrimstr("/")) + "/" + .streamKey' "$conf")
if (( ${#outs[@]} == 0 )); then
  echo "$(date -Is) ${path}: 켜진 송출처 없음 — 대기" >> "$log"
  sleep 30; exit 0
fi

tee_spec=""
for o in "${outs[@]}"; do
  [[ -n "$tee_spec" ]] && tee_spec+="|"
  tee_spec+="[f=flv:onfail=ignore]${o}"
done

echo "$(date -Is) ${path}: 송출 시작 (${#outs[@]}곳)" >> "$log"
exec ffmpeg -hide_banner -loglevel warning -nostdin \
  -rtsp_transport tcp -i "rtsp://127.0.0.1:8554/${path}" -max_muxing_queue_size 1024 \
  -map 0:v:0 -map 0:a:0? -c:v copy -c:a aac -b:a 160k -ar 44100 -ac 2 \
  -flvflags no_duration_filesize -f tee "$tee_spec" \
  2> >(sed -E 's#(rtmps?://[^ ]*/)[^ /]+#\1****#g' >> "$log")
