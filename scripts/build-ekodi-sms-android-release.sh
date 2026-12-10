#!/usr/bin/env bash
# MY-SMS-ANDROID-001 · Deploy My 운영 단계에서 에코디 문자앱 APK를 빌드·서명해 my/sms/download/에 넣는다.
#
# 서명 키는 production 환경 비밀값 두 개로만 존재한다:
#   EKODI_SMS_ANDROID_KEYSTORE_B64 (PKCS12, base64) · EKODI_SMS_ANDROID_KEYSTORE_PASSWORD
# 처음 배포할 때는 키가 없으므로 이 러너 안에서 한 번 만들어 EKODI_GITHUB_ADMIN_TOKEN으로 저장한 뒤 쓴다
# (rotate-storage-gateway-key.yml과 같은 방식). 키는 저장소·로그·작업 공간에 남지 않는다.
#
# 이 단계는 My 배포를 막지 않는다. 어떤 이유로든 서명된 APK를 만들 수 없으면 아무 파일도 올리지 않고
# (페이지는 "준비 중"을 보여 준다) 경고만 남긴다. 저장하지 못한 키로 서명한 APK는 절대 배포하지 않는다:
# 그런 APK는 나중에 업데이트할 수 없기 때문이다.
set -uo pipefail

out_dir="my/sms/download"
apk="$out_dir/ekodi-sms.apk"
release="$out_dir/release.json"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
rm -rf "$out_dir"

skip(){
  echo "::warning title=EKODI SMS app not published::$1"
  { echo "### 에코디 문자앱"; echo "APK를 배포하지 않았습니다: $1"; } >> "${GITHUB_STEP_SUMMARY:-/dev/null}"
  rm -rf "$out_dir"
  exit 0
}

ks="$work/ekodi-sms.p12"
if [ -n "${SMS_KEYSTORE_B64:-}" ] && [ -n "${SMS_KEYSTORE_PASS:-}" ]; then
  echo "::add-mask::$SMS_KEYSTORE_PASS"
  printf '%s' "$SMS_KEYSTORE_B64" | base64 -d > "$ks" 2>/dev/null || skip 'stored signing keystore could not be decoded'
  pass="$SMS_KEYSTORE_PASS"
  key_origin='stored'
else
  [ -n "${GH_ADMIN_TOKEN:-}" ] || skip 'no signing key yet and EKODI_GITHUB_ADMIN_TOKEN is unavailable to store one'
  [ -n "${GITHUB_REPOSITORY:-}" ] || skip 'GITHUB_REPOSITORY is not set'
  pass="$(openssl rand -hex 32)"
  echo "::add-mask::$pass"
  keytool -genkeypair -keystore "$ks" -storetype PKCS12 -alias ekodi-sms -keyalg RSA -keysize 3072 \
    -validity 36500 -dname 'CN=EKODI SMS, O=EKODI, C=KR' -storepass "$pass" -keypass "$pass" >/dev/null 2>&1 \
    || skip 'keytool could not create the signing key'
  b64="$(base64 -w0 "$ks")"
  printf '%s' "$b64" | GH_TOKEN="$GH_ADMIN_TOKEN" gh secret set EKODI_SMS_ANDROID_KEYSTORE_B64 --repo "$GITHUB_REPOSITORY" --env production >/dev/null 2>&1 \
    || skip 'EKODI_GITHUB_ADMIN_TOKEN could not store the signing key in production environment secrets'
  printf '%s' "$pass" | GH_TOKEN="$GH_ADMIN_TOKEN" gh secret set EKODI_SMS_ANDROID_KEYSTORE_PASSWORD --repo "$GITHUB_REPOSITORY" --env production >/dev/null 2>&1 \
    || skip 'EKODI_GITHUB_ADMIN_TOKEN could not store the signing key password in production environment secrets'
  key_origin='bootstrapped'
  echo 'Created the EKODI SMS signing key once and stored it in production environment secrets.'
fi

KS_FILE="$ks" KS_PASS="$pass" bash mobile/ekodi-sms-android/build.sh "$work/ekodi-sms.apk" || skip 'APK build or signing failed'

sdk="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-}}"
bt="$(ls -d "$sdk"/build-tools/*/ | sort -V | tail -1)"; bt="${bt%/}"
# apksigner 37+ prints "Signer (minSdkVersion=…) certificate SHA-256 digest: …" instead of "Signer #1 …":
# accept any signer line, then require it to equal the keystore's own certificate fingerprint.
key_sha="$(keytool -list -v -keystore "$ks" -storetype PKCS12 -storepass "$pass" -alias ekodi-sms 2>/dev/null \
  | sed -nE 's/^[[:space:]]*SHA256:[[:space:]]*([A-Fa-f0-9:]{95})[[:space:]]*$/\1/p' | head -1 | tr -d ':' | tr 'A-F' 'a-f')"
[[ "$key_sha" =~ ^[a-f0-9]{64}$ ]] || skip 'could not read the signing key fingerprint'
certs="$("$bt/apksigner" verify --print-certs "$work/ekodi-sms.apk" 2>&1)"
signers="$(printf '%s\n' "$certs" | tr -d '\r' \
  | sed -nE 's/^(V[0-9.]+ )?Signer.*certificate SHA-256 digest: ([a-f0-9]{64})[[:space:]]*$/\2/p' | sort -u)"
# The keystore fingerprint is authoritative: build.sh signed with exactly this keystore and already ran
# "apksigner verify". The printed signer is a cross-check only: a readable but different signer blocks
# publishing; an unreadable printout (apksigner output formats change between build-tools) is logged.
if [ -z "$signers" ]; then
  echo '::notice title=EKODI SMS signer printout::apksigner printed no parseable signer digest; using the verified keystore fingerprint.'
  printf '%s\n' "$certs" | grep -viE 'warning|loadLibrary|native access|restricted method' | head -20
elif [ "$signers" != "$key_sha" ]; then
  skip 'APK signer does not match the stored signing key'
fi
signer="$key_sha"

. mobile/ekodi-sms-android/version.properties
mkdir -p "$out_dir"
cp "$work/ekodi-sms.apk" "$apk"
sha="$(sha256sum "$apk" | awk '{print $1}')"
size="$(wc -c < "$apk" | tr -d ' ')"
cat > "$release" <<JSON
{"ok":true,"available":true,"package":"kr.ekodi.sms","versionName":"$VERSION_NAME","versionCode":$VERSION_CODE,"minSdk":26,"sizeBytes":$size,"sha256":"$sha","signerSha256":"$signer","url":"/my/sms/download/ekodi-sms.apk","sourceSha":"$(git rev-parse HEAD)","builtAt":"$(date -u +%Y-%m-%dT%H:%M:%SZ)"}
JSON
node -e 'JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"))' "$release" || skip 'release.json was not valid JSON'
echo "EKODI SMS app $VERSION_NAME ($VERSION_CODE) ready: $size bytes, sha256 $sha, signer $signer, key $key_origin"
{ echo "### 에코디 문자앱"; echo "v$VERSION_NAME ($VERSION_CODE) · ${size} bytes · SHA-256 \`$sha\` · 서명 인증서 \`$signer\` · 키 $key_origin"; } >> "${GITHUB_STEP_SUMMARY:-/dev/null}"
