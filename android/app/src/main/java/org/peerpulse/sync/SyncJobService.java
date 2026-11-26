package org.peerpulse.sync;

import android.app.job.JobParameters;
import android.app.job.JobService;

/** Runs about once an hour (Android decides the exact time) and uploads the latest category minutes. */
public class SyncJobService extends JobService {

    @Override
    public boolean onStartJob(JobParameters params) {
        new Thread(() -> {
            boolean retry = false;
            try {
                Sync.upload(getApplicationContext());
            } catch (Exception e) {
                retry = Sync.isLinked(getApplicationContext()); // offline etc.: try again later
            }
            jobFinished(params, retry);
        }).start();
        return true;
    }

    @Override
    public boolean onStopJob(JobParameters params) {
        return true;
    }
}
