#!/usr/bin/env bash
# EKODI 문자앱 APK 빌드 (MY-SMS-ANDROID-001)
# Gradle·외부 라이브러리 없이 Android SDK 기본 도구(aapt2, javac, d8, zipalign, apksigner)만 쓴다.
#
#   KS_FILE=<keystore.p12> KS_PASS=<password> mobile/ekodi-sms-android/build.sh <out.apk>
#
# 서명 키 별칭은 항상 ekodi-sms. 같은 키로 서명해야 휴대폰에서 업데이트 설치가 된다.
set -euo pipefail

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
out="${1:?usage: build.sh <out.apk>}"
: "${KS_FILE:?KS_FILE (PKCS12 keystore) is required}"
: "${KS_PASS:?KS_PASS is required}"
sdk="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-}}"
[ -n "$sdk" ] && [ -d "$sdk" ] || { echo '::error::ANDROID_HOME is not set'; exit 2; }

bt="$(ls -d "$sdk"/build-tools/*/ 2>/dev/null | sort -V | tail -1)"; bt="${bt%/}"
[ -x "$bt/aapt2" ] && [ -x "$bt/d8" ] && [ -x "$bt/apksigner" ] && [ -x "$bt/zipalign" ] || { echo "::error::Android build-tools missing under $sdk"; exit 2; }
platform="$sdk/platforms/android-35"
[ -f "$platform/android.jar" ] || platform="$(ls -d "$sdk"/platforms/android-*/ | sort -V | tail -1)"; platform="${platform%/}"
jar="$platform/android.jar"
api="${platform##*-}"
[ -f "$jar" ] && [ "$api" -ge 35 ] 2>/dev/null || { echo "::error::Android platform 35+ is required (found $platform)"; exit 2; }

# shellcheck disable=SC1091
. "$here/version.properties"
[[ "$VERSION_CODE" =~ ^[1-9][0-9]{0,8}$ ]] || { echo '::error::invalid VERSION_CODE'; exit 2; }
[[ "$VERSION_NAME" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || { echo '::error::invalid VERSION_NAME'; exit 2; }

work="$(mktemp -d)"; trap 'rm -rf "$work"' EXIT
mkdir -p "$work/gen/kr/ekodi/sms" "$work/classes"
cat > "$work/gen/kr/ekodi/sms/BuildInfo.java" <<JAVA
package kr.ekodi.sms;
final class BuildInfo {
    private BuildInfo() {}
    static final String VERSION_NAME = "$VERSION_NAME";
    static final int VERSION_CODE = $VERSION_CODE;
}
JAVA

echo "build-tools: $bt"; echo "platform: $platform"; echo "version: $VERSION_NAME ($VERSION_CODE)"
"$bt/aapt2" compile --dir "$here/res" -o "$work/res.zip"
# DEBUGGABLE=1 is only for the emulator smoke test (adb run-as). Production never sets it.
debug_flag=(); [ "${DEBUGGABLE:-0}" = 1 ] && debug_flag=(--debug-mode)
"$bt/aapt2" link -o "$work/app.unsigned.apk" -I "$jar" "${debug_flag[@]}" \
  --manifest "$here/AndroidManifest.xml" --java "$work/gen" \
  --min-sdk-version 26 --target-sdk-version 35 \
  --version-code "$VERSION_CODE" --version-name "$VERSION_NAME" \
  "$work/res.zip"
javac -encoding UTF-8 -source 11 -target 11 -Xlint:-options -nowarn \
  -cp "$jar" -d "$work/classes" $(find "$here/src" "$work/gen" -name '*.java' | sort)
"$bt/d8" --release --min-api 26 --lib "$jar" --output "$work" $(find "$work/classes" -name '*.class' | sort)
(cd "$work" && zip -q -X app.unsigned.apk classes.dex)
"$bt/zipalign" -p -f 4 "$work/app.unsigned.apk" "$work/app.aligned.apk"
mkdir -p "$(dirname "$out")"
"$bt/apksigner" sign --ks "$KS_FILE" --ks-type PKCS12 --ks-key-alias ekodi-sms \
  --ks-pass env:KS_PASS --key-pass env:KS_PASS --out "$out" "$work/app.aligned.apk"
"$bt/apksigner" verify --min-sdk-version 26 "$out"
"$bt/aapt2" dump badging "$out" | head -3
echo "built $out ($(wc -c < "$out") bytes)"
