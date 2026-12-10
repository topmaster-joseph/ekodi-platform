package kr.ekodi.sms;

import android.app.job.JobInfo;
import android.app.job.JobScheduler;
import android.content.ComponentName;
import android.content.Context;

import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.concurrent.locks.ReentrantLock;

/** 대기 중인 문자를 본인 My EKODI 문자함으로 보낸다. 같은 문자가 두 번 가도 서버가 중복을 걸러 낸다. */
final class Sender {
    static final int JOB_ID = 4401;
    private static final ReentrantLock LOCK = new ReentrantLock();

    private Sender() {}

    /** @return 아직 남은(다시 보내야 할) 문자 수 */
    static int flush(Context context) {
        Context c = context.getApplicationContext();
        if (!LOCK.tryLock()) return Store.pendingCount(c);
        try {
            String url = Store.ingestUrl(c);
            if (url == null) return 0;
            List<Store.Item> items = Store.pending(c);
            for (Store.Item item : items) {
                int status = post(url, BridgeCore.buildPayload(item.sender, item.text, item.at, item.otpMasked));
                switch (BridgeCore.outcomeFor(status)) {
                    case SENT:
                        Store.markSent(c, item.id, System.currentTimeMillis());
                        break;
                    case DROP:
                        Store.remove(c, item.id);
                        Store.setError(c, "보낼 수 없는 문자 1건을 건너뛰었습니다 (" + status + ")");
                        break;
                    case DISCONNECT:
                        Store.disconnect(c, "연결 주소가 해제되었습니다. 에코디에서 새 주소로 다시 연결해 주세요.");
                        return 0;
                    case RETRY:
                    default:
                        Store.setError(c, status == 0 ? "인터넷 연결을 기다리는 중입니다" : "에코디가 잠시 바쁩니다 (" + status + "), 곧 다시 보냅니다");
                        return Store.pendingCount(c);
                }
            }
            return Store.pendingCount(c);
        } finally {
            LOCK.unlock();
        }
    }

    /** 인터넷이 연결되면 남은 문자를 보내도록 예약한다(재부팅 후에도 유지). */
    static void schedule(Context context) {
        Context c = context.getApplicationContext();
        JobScheduler js = (JobScheduler) c.getSystemService(Context.JOB_SCHEDULER_SERVICE);
        if (js == null) return;
        JobInfo job = new JobInfo.Builder(JOB_ID, new ComponentName(c, SendJobService.class))
                .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                .setBackoffCriteria(30_000L, JobInfo.BACKOFF_POLICY_EXPONENTIAL)
                .setPersisted(true)
                .build();
        js.schedule(job);
    }

    static int post(String url, String json) {
        HttpURLConnection conn = null;
        try {
            byte[] body = json.getBytes(StandardCharsets.UTF_8);
            conn = (HttpURLConnection) new URL(url).openConnection();
            conn.setRequestMethod("POST");
            conn.setConnectTimeout(15_000);
            conn.setReadTimeout(20_000);
            conn.setInstanceFollowRedirects(false);
            conn.setDoOutput(true);
            conn.setFixedLengthStreamingMode(body.length);
            conn.setRequestProperty("Content-Type", "application/json; charset=utf-8");
            conn.setRequestProperty("Accept", "application/json");
            conn.setRequestProperty("User-Agent", "EKODI-SMS-Android/" + BuildInfo.VERSION_NAME);
            try (OutputStream out = conn.getOutputStream()) {
                out.write(body);
            }
            int status = conn.getResponseCode();
            InputStream in = status >= 400 ? conn.getErrorStream() : conn.getInputStream();
            if (in != null) {
                byte[] buf = new byte[1024];
                while (in.read(buf) != -1) { /* 응답은 읽고 버린다 */ }
                in.close();
            }
            return status;
        } catch (Exception e) {
            return 0;
        } finally {
            if (conn != null) conn.disconnect();
        }
    }
}
