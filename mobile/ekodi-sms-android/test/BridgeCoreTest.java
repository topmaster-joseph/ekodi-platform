import kr.ekodi.sms.BridgeCore;

/** 의존성 없는 단위 테스트: java -cp out BridgeCoreTest */
public final class BridgeCoreTest {
    private static int failures = 0;

    private static void check(String name, boolean ok) {
        System.out.println((ok ? "ok   " : "FAIL ") + name);
        if (!ok) failures++;
    }

    public static void main(String[] args) {
        String token = "eksms_" + "ab12".repeat(12);
        String good = BridgeCore.INGEST_PREFIX + token;

        check("accepts the EKODI inbox address", good.equals(BridgeCore.normalizeIngestUrl("  " + good + "\n")));
        check("rejects another host", BridgeCore.normalizeIngestUrl("https://evil.example/my/api/sms-bridge/in/" + token) == null);
        check("rejects lookalike host", BridgeCore.normalizeIngestUrl("https://ekodi.kr.evil.example/my/api/sms-bridge/in/" + token) == null);
        check("rejects http", BridgeCore.normalizeIngestUrl(good.replace("https://", "http://")) == null);
        check("rejects userinfo trick", BridgeCore.normalizeIngestUrl("https://ekodi.kr@evil.example/my/api/sms-bridge/in/" + token) == null);
        check("rejects extra path or query", BridgeCore.normalizeIngestUrl(good + "?x=1") == null && BridgeCore.normalizeIngestUrl(good + "/x") == null);
        check("rejects short token", BridgeCore.normalizeIngestUrl(BridgeCore.INGEST_PREFIX + "eksms_abc") == null);
        check("rejects null", BridgeCore.normalizeIngestUrl(null) == null);

        check("deep link accepted", good.equals(BridgeCore.ingestUrlFromDeepLink("ekodisms", "connect", good)));
        check("deep link wrong host refused", BridgeCore.ingestUrlFromDeepLink("ekodisms", "other", good) == null);
        check("deep link wrong scheme refused", BridgeCore.ingestUrlFromDeepLink("https", "connect", good) == null);

        String label = BridgeCore.tokenLabel(good);
        check("label hides most of the token", label.startsWith("eksms_ab12") && label.endsWith("ab12") && !label.contains(token));

        check("masks OTP digits", BridgeCore.maskOtp("[Web발신] 인증번호 [482913]를 입력하세요").equals("[Web발신] 인증번호 [****]를 입력하세요"));
        check("masks OTP followed by comma", BridgeCore.maskOtp("verification code 1234, valid 3 min").equals("verification code ****, valid 3 min"));
        check("keeps amounts in OTP text", BridgeCore.maskOtp("승인번호 5521 결제 15000원").equals("승인번호 **** 결제 15000원"));
        check("keeps long numbers", BridgeCore.maskOtp("인증 계좌 123456789012").equals("인증 계좌 123456789012"));
        check("leaves non-OTP text", BridgeCore.maskOtp("택배가 1234 번 보관함에 도착").equals("택배가 1234 번 보관함에 도착"));

        String payload = BridgeCore.buildPayload("010-1234-5678", "줄\n바꿈 \"따옴표\" \\", 0L, true);
        check("payload is escaped JSON", payload.equals("{\"from\":\"010-1234-5678\",\"text\":\"줄\\n바꿈 \\\"따옴표\\\" \\\\\",\"receivedAt\":\"1970-01-01T00:00:00.000Z\",\"otpMasked\":true,\"source\":\"ekodi-sms-android\"}"));
        check("control chars escaped", BridgeCore.jsonString("a\u0001b").equals("\"a\\u0001b\""));
        StringBuilder longText = new StringBuilder();
        for (int i = 0; i < 2500; i++) longText.append('가');
        check("payload text clipped to 2000", BridgeCore.buildPayload("x", longText.toString(), 0L, false).length() < 2200);

        check("2xx sent", BridgeCore.outcomeFor(200) == BridgeCore.Outcome.SENT);
        check("401 disconnects", BridgeCore.outcomeFor(401) == BridgeCore.Outcome.DISCONNECT);
        check("400 dropped", BridgeCore.outcomeFor(400) == BridgeCore.Outcome.DROP);
        check("429 retried", BridgeCore.outcomeFor(429) == BridgeCore.Outcome.RETRY);
        check("503 retried", BridgeCore.outcomeFor(503) == BridgeCore.Outcome.RETRY);
        check("network error retried", BridgeCore.outcomeFor(0) == BridgeCore.Outcome.RETRY);

        if (failures > 0) {
            System.out.println(failures + " failure(s)");
            System.exit(1);
        }
        System.out.println("all BridgeCore tests passed");
    }
}
