package kr.ekodi.sms;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

/**
 * 앱 전용 저장소(다른 앱이 읽을 수 없음, 백업 제외).
 * 보관하는 것: 연결 주소, 아직 못 보낸 문자(인증번호는 이미 가린 상태), 마지막 상태.
 */
final class Store {
    private static final String PREFS = "ekodi_sms";
    private static final String KEY_URL = "ingest_url";
    private static final String KEY_QUEUE = "queue";
    private static final String KEY_LAST_OK = "last_ok_at";
    private static final String KEY_LAST_ERROR = "last_error";
    private static final String KEY_SENT = "sent_count";
    static final int MAX_QUEUE = 200;
    static final long MAX_AGE_MS = 7L * 24 * 60 * 60 * 1000;

    static final class Item {
        final String id;
        final String sender;
        final String text;
        final long at;
        final boolean otpMasked;

        Item(String id, String sender, String text, long at, boolean otpMasked) {
            this.id = id;
            this.sender = sender;
            this.text = text;
            this.at = at;
            this.otpMasked = otpMasked;
        }
    }

    private Store() {}

    private static SharedPreferences prefs(Context c) {
        return c.getApplicationContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    static synchronized String ingestUrl(Context c) {
        return BridgeCore.normalizeIngestUrl(prefs(c).getString(KEY_URL, null));
    }

    static synchronized void connect(Context c, String url) {
        String valid = BridgeCore.normalizeIngestUrl(url);
        if (valid == null) throw new IllegalArgumentException("invalid ingest url");
        prefs(c).edit().putString(KEY_URL, valid).remove(KEY_LAST_ERROR).apply();
    }

    /** 연결 해제: 주소와 못 보낸 문자를 모두 지운다. */
    static synchronized void disconnect(Context c, String reason) {
        SharedPreferences.Editor e = prefs(c).edit().remove(KEY_URL).remove(KEY_QUEUE);
        if (reason == null) e.remove(KEY_LAST_ERROR); else e.putString(KEY_LAST_ERROR, reason);
        e.apply();
    }

    static synchronized void enqueue(Context c, String sender, String rawText, long at) {
        if (ingestUrl(c) == null) return;
        String masked = BridgeCore.maskOtp(rawText);
        boolean otp = !masked.equals(rawText);
        List<Item> items = load(c);
        items.add(new Item(UUID.randomUUID().toString(), BridgeCore.clip(sender, BridgeCore.MAX_SENDER),
                BridgeCore.clip(masked, BridgeCore.MAX_TEXT), at, otp));
        while (items.size() > MAX_QUEUE) items.remove(0);
        save(c, items);
    }

    static synchronized List<Item> pending(Context c) {
        return load(c);
    }

    static synchronized int pendingCount(Context c) {
        return load(c).size();
    }

    static synchronized void remove(Context c, String id) {
        List<Item> items = load(c);
        for (int i = items.size() - 1; i >= 0; i--) if (items.get(i).id.equals(id)) items.remove(i);
        save(c, items);
    }

    static synchronized void markSent(Context c, String id, long now) {
        remove(c, id);
        SharedPreferences p = prefs(c);
        p.edit().putLong(KEY_LAST_OK, now).putInt(KEY_SENT, p.getInt(KEY_SENT, 0) + 1).remove(KEY_LAST_ERROR).apply();
    }

    static synchronized void setError(Context c, String message) {
        prefs(c).edit().putString(KEY_LAST_ERROR, message).apply();
    }

    static synchronized long lastOkAt(Context c) { return prefs(c).getLong(KEY_LAST_OK, 0L); }
    static synchronized String lastError(Context c) { return prefs(c).getString(KEY_LAST_ERROR, null); }
    static synchronized int sentCount(Context c) { return prefs(c).getInt(KEY_SENT, 0); }

    private static List<Item> load(Context c) {
        List<Item> items = new ArrayList<>();
        long cutoff = System.currentTimeMillis() - MAX_AGE_MS;
        try {
            JSONArray arr = new JSONArray(prefs(c).getString(KEY_QUEUE, "[]"));
            for (int i = 0; i < arr.length(); i++) {
                JSONObject o = arr.getJSONObject(i);
                long at = o.optLong("at", 0L);
                if (at < cutoff) continue; // 서버도 7일 지난 시각은 받지 않는다.
                items.add(new Item(o.getString("id"), o.optString("from", ""), o.optString("text", ""), at,
                        o.optBoolean("otp", false)));
            }
        } catch (Exception ignored) {
            // 손상된 대기열은 비운다(문자 원문은 휴대폰 문자함에 그대로 있다).
        }
        return items;
    }

    private static void save(Context c, List<Item> items) {
        JSONArray arr = new JSONArray();
        try {
            for (Item it : items) {
                JSONObject o = new JSONObject();
                o.put("id", it.id).put("from", it.sender).put("text", it.text).put("at", it.at).put("otp", it.otpMasked);
                arr.put(o);
            }
        } catch (Exception ignored) {
            // JSONObject.put는 유한한 값에서는 실패하지 않는다.
        }
        prefs(c).edit().putString(KEY_QUEUE, arr.toString()).apply();
    }
}
