package org.peerpulse.sync;

import android.app.job.JobInfo;
import android.app.job.JobScheduler;
import android.content.ComponentName;
import android.content.Context;
import android.content.SharedPreferences;
import android.os.Build;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.Map;

/** Talks to the PeerPulse backend: linking, uploading daily category minutes, disconnecting. */
public final class Sync {

    private static final int JOB_ID = 4201;
    private static final String PREFS = "peerpulse";

    private Sync() {}

    public static SharedPreferences prefs(Context ctx) {
        return ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    public static boolean isLinked(Context ctx) {
        return prefs(ctx).getString("token", null) != null;
    }

    /** Exchanges the 6-letter code from PeerPulse → Settings for this phone's own upload token. */
    public static String link(Context ctx, String server, String code) throws IOException {
        server = server.trim().replaceAll("/+$", "");
        try {
            JSONObject body = new JSONObject()
                    .put("code", code.trim())
                    .put("kind", "android")
                    .put("name", (Build.MANUFACTURER + " " + Build.MODEL).trim());
            JSONObject res = new JSONObject(http("POST", server + "/devices/pair", body.toString(), null));
            String name = res.optString("name", "");
            prefs(ctx).edit()
                    .putString("server", server)
                    .putString("token", res.getString("token"))
                    .putString("student", "null".equals(name) ? "" : name)
                    .remove("error")
                    .apply();
            schedule(ctx);
            return name;
        } catch (org.json.JSONException e) {
            throw new IOException("Unexpected reply from the server");
        }
    }

    /** Uploads today and the two previous days (re-sending lets late usage and corrections land). */
    public static void upload(Context ctx) throws IOException {
        SharedPreferences p = prefs(ctx);
        String token = p.getString("token", null);
        if (token == null || !UsageCollector.hasUsageAccess(ctx)) return;
        try {
            JSONArray days = new JSONArray();
            LocalDate today = LocalDate.now();
            for (int back = 2; back >= 0; back--) {
                LocalDate d = today.minusDays(back);
                Map<String, Double> m = UsageCollector.minutesForDay(ctx, d);
                double total = 0;
                JSONObject day = new JSONObject().put("day", d.toString());
                for (String c : UsageCollector.CATEGORIES) {
                    double v = Math.round(m.get(c) * 10) / 10.0;
                    total += v;
                    day.put(c + "_min", v);
                }
                day.put("total_min", Math.min(1440, Math.round(total * 10) / 10.0));
                days.put(day);
            }
            http("POST", p.getString("server", "") + "/usage", new JSONObject().put("days", days).toString(), token);
            p.edit().putLong("lastSync", System.currentTimeMillis()).remove("error").apply();
        } catch (HttpError e) {
            if (e.status == 401) { // disconnected from the PeerPulse side
                p.edit().remove("token").putString("error", "This phone was disconnected. Link it again with a new code.").apply();
                cancel(ctx);
            } else {
                p.edit().putString("error", e.getMessage()).apply();
            }
            throw e;
        } catch (org.json.JSONException e) {
            throw new IOException(e);
        } catch (IOException e) { // offline / server unreachable: show it, the hourly job retries
            p.edit().putString("error", "Couldn’t reach PeerPulse. It will try again automatically.").apply();
            throw e;
        }
    }

    public static void unlink(Context ctx) {
        SharedPreferences p = prefs(ctx);
        String token = p.getString("token", null);
        if (token != null) {
            try {
                http("DELETE", p.getString("server", "") + "/devices/self", null, token);
            } catch (IOException ignored) {
                // Offline: the researcher can still remove it; uploads stop anyway because the token is gone.
            }
        }
        p.edit().remove("token").remove("student").remove("lastSync").remove("error").apply();
        cancel(ctx);
    }

    /** Hourly background sync that survives restarts. */
    public static void schedule(Context ctx) {
        try {
            JobScheduler js = (JobScheduler) ctx.getSystemService(Context.JOB_SCHEDULER_SERVICE);
            int result = js.schedule(new JobInfo.Builder(JOB_ID, new ComponentName(ctx, SyncJobService.class))
                    .setPeriodic(60 * 60 * 1000L)
                    .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                    .setPersisted(true)
                    .build());
            if (result != JobScheduler.RESULT_SUCCESS) android.util.Log.w("PeerPulse", "hourly sync not scheduled");
        } catch (RuntimeException e) { // never let scheduling break linking; opening the app also syncs
            android.util.Log.w("PeerPulse", "could not schedule hourly sync", e);
        }
    }

    private static void cancel(Context ctx) {
        ((JobScheduler) ctx.getSystemService(Context.JOB_SCHEDULER_SERVICE)).cancel(JOB_ID);
    }

    // ------------------------------------------------------------------ HTTP

    static final class HttpError extends IOException {
        final int status;

        HttpError(int status, String message) {
            super(message);
            this.status = status;
        }
    }

    private static String http(String method, String url, String json, String deviceToken) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setRequestMethod(method);
        c.setConnectTimeout(15000);
        c.setReadTimeout(20000);
        c.setRequestProperty("Accept", "application/json");
        if (deviceToken != null) c.setRequestProperty("Authorization", "Device " + deviceToken);
        if (json != null) {
            c.setDoOutput(true);
            c.setRequestProperty("Content-Type", "application/json");
            try (OutputStream os = c.getOutputStream()) {
                os.write(json.getBytes(StandardCharsets.UTF_8));
            }
        }
        int status = c.getResponseCode();
        String text = read(status < 400 ? c.getInputStream() : c.getErrorStream());
        c.disconnect();
        if (status >= 400) {
            String msg = "Server error " + status;
            try {
                Object detail = new JSONObject(text).opt("detail");
                if (detail instanceof String) msg = (String) detail;
            } catch (Exception ignored) {
                // not JSON
            }
            throw new HttpError(status, msg);
        }
        return text;
    }

    private static String read(InputStream in) throws IOException {
        if (in == null) return "";
        try (InputStream is = in; ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            byte[] buf = new byte[4096];
            int n;
            while ((n = is.read(buf)) > 0) out.write(buf, 0, n);
            return out.toString("UTF-8");
        }
    }
}
