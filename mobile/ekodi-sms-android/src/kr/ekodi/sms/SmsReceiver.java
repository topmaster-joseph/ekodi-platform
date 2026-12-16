package kr.ekodi.sms;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.provider.Telephony;
import android.telephony.SmsMessage;

import java.util.LinkedHashMap;
import java.util.Map;

/** 문자를 받는 순간에만 동작한다. 연결 전에는 아무것도 저장하지 않는다. */
public final class SmsReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null || !Telephony.Sms.Intents.SMS_RECEIVED_ACTION.equals(intent.getAction())) return;
        if (Store.ingestUrl(context) == null) return;
        SmsMessage[] parts = Telephony.Sms.Intents.getMessagesFromIntent(intent);
        if (parts == null || parts.length == 0) return;

        // 긴 문자는 여러 조각으로 온다: 보낸 번호별로 이어 붙인다.
        Map<String, StringBuilder> bodies = new LinkedHashMap<>();
        Map<String, Long> times = new LinkedHashMap<>();
        for (SmsMessage part : parts) {
            if (part == null) continue;
            String from = part.getDisplayOriginatingAddress();
            if (from == null) from = "";
            StringBuilder sb = bodies.get(from);
            if (sb == null) {
                sb = new StringBuilder();
                bodies.put(from, sb);
                long ts = part.getTimestampMillis();
                times.put(from, ts > 0 ? ts : System.currentTimeMillis());
            }
            String body = part.getDisplayMessageBody();
            if (body != null) sb.append(body);
        }
        for (Map.Entry<String, StringBuilder> e : bodies.entrySet()) {
            if (e.getValue().length() == 0) continue;
            Store.enqueue(context, e.getKey(), e.getValue().toString(), times.get(e.getKey()));
        }

        Sender.schedule(context);
        final PendingResult pending = goAsync();
        final Context app = context.getApplicationContext();
        new Thread(() -> {
            try {
                Sender.flush(app);
            } finally {
                pending.finish();
            }
        }, "ekodi-sms-send").start();
    }
}
