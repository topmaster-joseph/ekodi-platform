package kr.ekodi.sms;

import android.app.job.JobParameters;
import android.app.job.JobService;

/** 인터넷이 돌아오면 남은 문자를 다시 보낸다. */
public final class SendJobService extends JobService {
    @Override
    public boolean onStartJob(final JobParameters params) {
        new Thread(() -> {
            int left = Sender.flush(getApplicationContext());
            jobFinished(params, left > 0 && Store.ingestUrl(getApplicationContext()) != null);
        }, "ekodi-sms-job").start();
        return true;
    }

    @Override
    public boolean onStopJob(JobParameters params) {
        return true;
    }
}
