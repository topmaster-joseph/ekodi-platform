#!/usr/bin/env bash
# EKODI 문자앱 에뮬레이터 실동작 확인 (MY-SMS-ANDROID-001)
#   emulator-smoke.sh <debuggable.apk> <evidence-dir>
# 실제 ekodi.kr에 '없는' 토큰으로 연결해, 문자 수신 → 휴대폰에서 인증번호 가림 → 대기열 →
# 네트워크 복구 후 재전송 → 운영 서버 401 → 앱이 스스로 연결 해제까지 한 번에 확인한다.
# 실제 사용자 문자함에는 아무것도 쓰지 않는다.
set -euo pipefail
apk="${1:?apk}"; out="${2:?evidence dir}"; mkdir -p "$out"
pkg=kr.ekodi.sms
prefs="/data/data/$pkg/shared_prefs/ekodi_sms.xml"
step(){ echo "::group::$1"; }
done_(){ echo "::endgroup::"; }
shot(){ adb exec-out screencap -p > "$out/$1.png" || true; }
read_prefs(){ adb shell run-as "$pkg" cat "$prefs" 2>/dev/null || true; }
fail(){
  echo "::error title=EKODI SMS emulator smoke::$1"
  read_prefs > "$out/prefs-at-failure.xml"; shot failure; adb logcat -d -t 400 > "$out/logcat.txt" || true
  # Evidence in the job log itself (artifacts are not always downloadable).
  echo '--- crash buffer'; adb logcat -d -b crash 2>/dev/null | tail -40 || true
  echo '--- app log'; adb logcat -d -t 300 2>/dev/null | grep -E 'kr\.ekodi\.sms|AndroidRuntime|FATAL' | tail -40 || true
  echo '--- resumed activity'; adb shell dumpsys activity activities 2>/dev/null | grep -E 'mResumedActivity|topResumedActivity' | head -3 || true
  echo '--- screen texts'; adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1; adb shell cat /sdcard/ui.xml 2>/dev/null | grep -o ' text="[^"]*"' | grep -v 'text=""' | head -25 || true
  exit 1
}
tap_text(){
  local label="$1" i xy
  for i in $(seq 1 15); do
    adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1 || true
    xy="$(adb shell cat /sdcard/ui.xml 2>/dev/null | python3 -c '
import re,sys
xml=sys.stdin.read(); label=sys.argv[1]
for node in re.findall(r"<node [^>]*>",xml):
    t=re.search(r" text=\"([^\"]*)\"",node)
    if t and t.group(1).strip().upper()==label.upper():
        b=re.search(r"bounds=\"\[(\d+),(\d+)\]\[(\d+),(\d+)\]\"",node)
        if b:
            x1,y1,x2,y2=map(int,b.groups()); print((x1+x2)//2,(y1+y2)//2); break
' "$label")"
    if [ -n "$xy" ]; then adb shell input tap $xy; return 0; fi
    sleep 1
  done
  return 1
}

token="eksms_$(openssl rand -hex 24)"
url="https://ekodi.kr/my/api/sms-bridge/in/$token"
enc="$(python3 -c 'import sys,urllib.parse;print(urllib.parse.quote(sys.argv[1],safe=""))' "$url")"

step 'Install and launch'
adb install -r -g "$apk"
adb shell am start -W -n "$pkg/.MainActivity" >/dev/null
rendered=''
for i in $(seq 1 15); do
  sleep 2
  adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1 || continue
  if adb shell cat /sdcard/ui.xml 2>/dev/null | grep -q 'MY EKODI'; then rendered=1; break; fi
done
shot 01-launch
[ -n "$rendered" ] || fail 'main screen did not render'
echo 'main screen rendered'
done_

step 'Foreign link is refused'
evil="$(python3 -c 'import sys,urllib.parse;print(urllib.parse.quote(sys.argv[1],safe=""))' "https://evil.example/my/api/sms-bridge/in/$token")"
adb shell am start -W -a android.intent.action.VIEW -d "\"ekodisms://connect?url=$evil\"" >/dev/null
sleep 2
read_prefs | grep -q 'ingest_url' && fail 'a foreign address was accepted'
echo 'foreign host refused'
done_

step 'EKODI link connects after confirmation'
adb shell am start -W -a android.intent.action.VIEW -d "\"ekodisms://connect?url=$enc\"" >/dev/null
sleep 2; shot 02-confirm
tap_text '연결' || fail 'confirmation dialog not found'
sleep 2; shot 03-connected
read_prefs | grep -Fq "$url" || fail 'connection was not stored'
echo 'connected to the EKODI inbox address'
done_

step 'Offline SMS is queued with the OTP already hidden'
adb shell svc wifi disable || true
adb shell svc data disable || true
offline=''
for i in $(seq 1 20); do
  if ! adb shell ping -c 1 -W 2 1.1.1.1 >/dev/null 2>&1; then offline=1; break; fi
  sleep 1
done
[ -n "$offline" ] || fail 'emulator network could not be turned off for the offline queue check'
adb emu sms send 15881234 '[Web발신] 인증번호 [482913] 타인에게 알려주지 마세요'
queued=''
for i in $(seq 1 30); do
  p="$(read_prefs)"
  if echo "$p" | grep -q '타인에게'; then queued="$p"; break; fi
  sleep 1
done
[ -n "$queued" ] || fail 'received SMS was not queued'
echo "$queued" | grep -q '482913' && fail 'OTP digits reached app storage unmasked'
echo "$queued" | grep -Fq '[****]' || fail 'OTP was not masked'
echo "$queued" > "$out/queued-prefs.xml"
echo 'queued with OTP masked on the phone'
done_

step 'Network returns: job retries, production refuses the unknown token, app disconnects'
adb shell svc wifi enable || true
adb shell svc data enable || true
ok=''
for i in $(seq 1 120); do
  p="$(read_prefs)"
  if ! echo "$p" | grep -q 'ingest_url' && echo "$p" | grep -q '연결 주소가 해제되었습니다'; then ok=1; break; fi
  sleep 2
done
[ -n "$ok" ] || fail 'queued SMS was not delivered to ekodi.kr (expected HTTP 401 for the unknown token)'
echo "$p" | grep -q '타인에게' && fail 'queue was not cleared after disconnect'
adb shell am start -W -n "$pkg/.MainActivity" >/dev/null; sleep 2; shot 04-disconnected
echo 'delivered to https://ekodi.kr, got 401, connection and queue cleared'
done_

echo '{"ok":true,"checks":["launch","foreign-link-refused","connect-confirmed","otp-masked-before-queue","retry-after-network","production-401-disconnect"]}' | tee "$out/result.json"
