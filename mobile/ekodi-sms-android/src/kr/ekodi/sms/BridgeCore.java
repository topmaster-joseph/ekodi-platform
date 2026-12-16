package kr.ekodi.sms;

import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.TimeZone;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * 안드로이드에 의존하지 않는 핵심 규칙(단위 테스트 대상).
 * 서버(my-sms-bridge.js)와 같은 규칙을 쓰되, 인증번호는 휴대폰 밖으로 나가기 전에 여기서 먼저 가린다.
 */
public final class BridgeCore {
    private BridgeCore() {}

    public static final String SETUP_PAGE = "https://ekodi.kr/my/sms/";
    public static final String INGEST_PREFIX = "https://ekodi.kr/my/api/sms-bridge/in/";
    public static final int MAX_TEXT = 2000;
    public static final int MAX_SENDER = 80;

    // 연결 주소는 에코디 My 문자함 주소 하나만 받는다. 다른 서버로 문자를 보내게 만드는 링크를 막는다.
    private static final Pattern INGEST_URL = Pattern.compile(
            "^https://ekodi\\.kr/my/api/sms-bridge/in/eksms_[a-f0-9]{48}$");
    private static final Pattern OTP_KEYWORD = Pattern.compile(
            "(인증\\s*번호|인증\\s*코드|인증|본인\\s*확인|승인\\s*번호|보안\\s*코드|비밀\\s*번호|OTP|verification|passcode|\\bcode\\b)",
            Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE);
    private static final Pattern OTP_DIGITS = Pattern.compile("(?<!\\d)\\d{4,8}(?!\\d|\\s*원)");

    /** 붙여넣거나 링크로 받은 주소를 검사한다. 맞지 않으면 null. */
    public static String normalizeIngestUrl(String raw) {
        if (raw == null) return null;
        String value = raw.trim();
        if (value.length() > 200) return null;
        return INGEST_URL.matcher(value).matches() ? value : null;
    }

    /** ekodisms://connect?url=... 링크에서 주소를 꺼낸다. */
    public static String ingestUrlFromDeepLink(String scheme, String host, String urlParam) {
        if (!"ekodisms".equals(scheme) || !"connect".equals(host)) return null;
        return normalizeIngestUrl(urlParam);
    }

    /** 화면 표시용: 주소 전체 대신 앞뒤 몇 글자만 보여 준다. */
    public static String tokenLabel(String ingestUrl) {
        String url = normalizeIngestUrl(ingestUrl);
        if (url == null) return "";
        String token = url.substring(INGEST_PREFIX.length());
        return token.substring(0, 10) + "…" + token.substring(token.length() - 4);
    }

    public static boolean looksLikeOtp(String body) {
        return body != null && OTP_KEYWORD.matcher(body).find();
    }

    /** 인증·OTP 문자 안의 4~8자리 숫자를 ****로 가린다. 금액(원)과 9자리 이상 번호는 둔다. */
    public static String maskOtp(String body) {
        if (body == null) return "";
        if (!looksLikeOtp(body)) return body;
        Matcher m = OTP_DIGITS.matcher(body);
        return m.replaceAll("****");
    }

    public static String clip(String value, int max) {
        if (value == null) return "";
        String v = value.replace("\u0000", "").trim();
        return v.length() > max ? v.substring(0, max) : v;
    }

    public static String isoUtc(long millis) {
        SimpleDateFormat f = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US);
        f.setTimeZone(TimeZone.getTimeZone("UTC"));
        return f.format(new Date(millis));
    }

    public static String jsonString(String value) {
        String v = value == null ? "" : value;
        StringBuilder out = new StringBuilder(v.length() + 16).append('"');
        for (int i = 0; i < v.length(); i++) {
            char c = v.charAt(i);
            switch (c) {
                case '"': out.append("\\\""); break;
                case '\\': out.append("\\\\"); break;
                case '\n': out.append("\\n"); break;
                case '\r': out.append("\\r"); break;
                case '\t': out.append("\\t"); break;
                default:
                    if (c < 0x20 || c == 0x2028 || c == 0x2029) out.append(String.format(Locale.US, "\\u%04x", (int) c));
                    else out.append(c);
            }
        }
        return out.append('"').toString();
    }

    /** 서버로 보내는 본문. 인증번호는 이미 가려진 상태여야 한다(otpMasked로 알린다). */
    public static String buildPayload(String sender, String maskedText, long receivedAtMillis, boolean otpMasked) {
        return "{\"from\":" + jsonString(clip(sender, MAX_SENDER))
                + ",\"text\":" + jsonString(clip(maskedText, MAX_TEXT))
                + ",\"receivedAt\":" + jsonString(isoUtc(receivedAtMillis))
                + ",\"otpMasked\":" + (otpMasked ? "true" : "false")
                + ",\"source\":\"ekodi-sms-android\"}";
    }

    /** 응답 코드별 처리. */
    public enum Outcome { SENT, DROP, DISCONNECT, RETRY }

    public static Outcome outcomeFor(int status) {
        if (status >= 200 && status < 300) return Outcome.SENT;
        if (status == 401 || status == 403) return Outcome.DISCONNECT;
        if (status == 400 || status == 413 || status == 422) return Outcome.DROP;
        return Outcome.RETRY; // 0(네트워크), 408, 429, 5xx
    }
}
