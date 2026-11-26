package org.peerpulse.sync;

import android.app.AppOpsManager;
import android.app.usage.UsageEvents;
import android.app.usage.UsageStatsManager;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.os.Build;
import android.os.Process;

import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Arrays;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;

/**
 * Measures foreground screen time per app from Android's own usage records (the same data as
 * Digital Wellbeing), then turns it into minutes per category ON THE PHONE. App names never leave the
 * phone: only the five category totals are uploaded.
 */
public final class UsageCollector {

    public static final String[] CATEGORIES = {"social", "video", "games", "study", "other"};

    private static final Set<String> SOCIAL = set(
            "com.instagram.android", "com.instagram.barcelona", "com.facebook.katana", "com.facebook.lite",
            "com.facebook.orca", "com.whatsapp", "com.whatsapp.w4b", "com.snapchat.android",
            "com.zhiliaoapp.musically", "com.ss.android.ugc.trill", "com.twitter.android", "com.reddit.frontpage",
            "com.pinterest", "org.telegram.messenger", "com.discord", "com.linkedin.android", "in.mohalla.sharechat",
            "com.tumblr", "com.bereal.ft", "com.quora.android", "app.bsky", "jp.naver.line.android");
    private static final Set<String> VIDEO = set(
            "com.google.android.youtube", "com.google.android.apps.youtube.music", "com.netflix.mediaclient",
            "com.amazon.avod.thirdpartyclient", "in.startv.hotstar", "com.jio.media.ondemand", "tv.twitch.android.app",
            "com.mxtech.videoplayer.ad", "com.spotify.music", "com.disney.disneyplus", "com.graymatrix.did",
            "com.sonyliv", "com.crunchyroll.crunchyroid", "com.jio.media.jiobeats", "com.gaana");
    private static final Set<String> STUDY = set(
            "com.google.android.apps.classroom", "com.google.android.apps.docs", "com.google.android.apps.docs.editors.docs",
            "com.google.android.apps.docs.editors.sheets", "com.google.android.apps.docs.editors.slides",
            "com.microsoft.office.word", "com.microsoft.office.excel", "com.microsoft.office.powerpoint",
            "com.microsoft.office.onenote", "com.microsoft.teams", "com.notion.id", "com.duolingo",
            "org.coursera.android", "org.khanacademy.android", "com.byjus.thelearningapp", "com.unacademyapp",
            "com.instructure.candroid", "com.moodle.moodlemobile", "com.quizlet.quizletandroid", "com.adobe.reader",
            "com.google.android.keep", "com.chegg", "org.edx.mobile", "com.udemy.android", "us.zoom.videomeetings",
            "com.google.android.apps.meetings", "com.openai.chatgpt", "com.anthropic.claude",
            "com.google.android.apps.bard", "com.wolfram.android.alpha", "com.photomath");

    // Browsers: the app can't see which sites are open, so browser time is "other" (the laptop extension
    // categorises sites; phone browsing can't be split without reading history, which we never do).
    private static final Set<String> BROWSERS = set(
            "com.android.chrome", "com.chrome.beta", "org.mozilla.firefox", "com.microsoft.emmx",
            "com.brave.browser", "com.opera.browser", "com.opera.mini.native", "com.sec.android.app.sbrowser",
            "com.UCMobile.intl", "com.duckduckgo.mobile.android", "com.vivaldi.browser", "com.kiwibrowser.browser");

    private static Set<String> set(String... s) {
        return new HashSet<>(Arrays.asList(s));
    }

    private UsageCollector() {}

    /** True once the student has switched on Settings → Usage access → PeerPulse Sync. */
    public static boolean hasUsageAccess(Context ctx) {
        AppOpsManager ops = (AppOpsManager) ctx.getSystemService(Context.APP_OPS_SERVICE);
        int mode = Build.VERSION.SDK_INT >= 29
                ? ops.unsafeCheckOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), ctx.getPackageName())
                : ops.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), ctx.getPackageName());
        return mode == AppOpsManager.MODE_ALLOWED;
    }

    /** Minutes per category for one calendar day (today: so far). */
    public static Map<String, Double> minutesForDay(Context ctx, LocalDate day) {
        long start = day.atStartOfDay(ZoneId.systemDefault()).toInstant().toEpochMilli();
        long end = Math.min(day.plusDays(1).atStartOfDay(ZoneId.systemDefault()).toInstant().toEpochMilli(),
                System.currentTimeMillis());

        Map<String, Long> perApp = foregroundMillis(ctx, start, end);

        PackageManager pm = ctx.getPackageManager();
        Set<String> ignore = new HashSet<>(Arrays.asList(ctx.getPackageName(), "com.android.systemui", "android"));
        ignore.addAll(launchers(pm)); // the home screen isn't "using" an app

        Map<String, Double> out = new HashMap<>();
        for (String c : CATEGORIES) out.put(c, 0.0);
        for (Map.Entry<String, Long> e : perApp.entrySet()) {
            if (ignore.contains(e.getKey())) continue;
            String cat = category(pm, e.getKey());
            out.put(cat, out.get(cat) + e.getValue() / 60000.0);
        }
        return out;
    }

    /** Foreground time per package, from ACTIVITY_RESUMED → ACTIVITY_PAUSED/STOPPED pairs; screen-off closes everything. */
    private static Map<String, Long> foregroundMillis(Context ctx, long start, long end) {
        UsageStatsManager usm = (UsageStatsManager) ctx.getSystemService(Context.USAGE_STATS_SERVICE);
        Map<String, Long> total = new HashMap<>();
        Map<String, Long> openSince = new HashMap<>();
        if (end <= start) return total;

        UsageEvents events = usm.queryEvents(start, end);
        UsageEvents.Event ev = new UsageEvents.Event();
        while (events.hasNextEvent()) {
            events.getNextEvent(ev);
            String pkg = ev.getPackageName();
            long t = ev.getTimeStamp();
            switch (ev.getEventType()) {
                case UsageEvents.Event.MOVE_TO_FOREGROUND: // == ACTIVITY_RESUMED (1)
                    if (!openSince.containsKey(pkg)) openSince.put(pkg, Math.max(t, start));
                    break;
                case UsageEvents.Event.MOVE_TO_BACKGROUND: // == ACTIVITY_PAUSED (2)
                case 23: // ACTIVITY_STOPPED
                    close(pkg, t, openSince, total);
                    break;
                case 16: // SCREEN_NON_INTERACTIVE
                case 26: // DEVICE_SHUTDOWN
                    for (String p : new HashSet<>(openSince.keySet())) close(p, t, openSince, total);
                    break;
                default:
                    break;
            }
        }
        // Still on screen at the end of the window (only meaningful for "today so far").
        for (String p : new HashSet<>(openSince.keySet())) close(p, end, openSince, total);
        return total;
    }

    private static void close(String pkg, long t, Map<String, Long> openSince, Map<String, Long> total) {
        Long since = openSince.remove(pkg);
        if (since != null && t > since) total.put(pkg, total.getOrDefault(pkg, 0L) + (t - since));
    }

    private static Set<String> launchers(PackageManager pm) {
        Set<String> out = new HashSet<>();
        Intent home = new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME);
        for (ResolveInfo ri : pm.queryIntentActivities(home, 0)) out.add(ri.activityInfo.packageName);
        return out;
    }

    /** Known study/social/video apps first, then the category the developer declared on Google Play. */
    static String category(PackageManager pm, String pkg) {
        if (BROWSERS.contains(pkg)) return "other";
        if (STUDY.contains(pkg)) return "study";
        if (SOCIAL.contains(pkg)) return "social";
        if (VIDEO.contains(pkg)) return "video";
        try {
            ApplicationInfo ai = pm.getApplicationInfo(pkg, 0);
            switch (ai.category) {
                case ApplicationInfo.CATEGORY_GAME: return "games";
                case ApplicationInfo.CATEGORY_SOCIAL: return "social";
                case ApplicationInfo.CATEGORY_VIDEO:
                case ApplicationInfo.CATEGORY_AUDIO: return "video";
                case ApplicationInfo.CATEGORY_PRODUCTIVITY: return "study";
                default: return "other";
            }
        } catch (PackageManager.NameNotFoundException e) {
            return "other";
        }
    }
}
