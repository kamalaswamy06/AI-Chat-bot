package org.peerpulse.sync;

import android.app.Activity;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.text.InputFilter;
import android.text.InputType;
import android.text.format.DateUtils;
import android.view.Gravity;
import android.view.View;
import android.view.WindowInsets;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import java.time.LocalDate;
import java.util.Map;

/**
 * One screen, iOS-white styled like the PeerPulse web app:
 * 1. allow Usage access, 2. link with the code from PeerPulse → Settings, 3. see today's measured minutes.
 */
public class MainActivity extends Activity {

    private static final int BG = Color.parseColor("#F2F2F7");
    private static final int LABEL = Color.BLACK;
    private static final int LABEL2 = Color.parseColor("#6E6E73");
    private static final int BLUE = Color.parseColor("#007AFF");
    private static final int RED = Color.parseColor("#FF3B30");
    private static final int SEPARATOR = Color.parseColor("#D1D1D6");
    private static final String[] LABELS = {"Social media", "Video & streaming", "Games", "Study", "Other"};

    private TextView subtitle, accessStatus, linkError, syncStatus, total, linkHeader;
    private Button accessButton, linkButton, syncButton, unlinkButton;
    private EditText serverInput, codeInput;
    private LinearLayout accessCard, linkCard, linkedCard;
    private final TextView[] values = new TextView[5];
    private boolean confirmUnlink;

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        getWindow().setStatusBarColor(BG);
        getWindow().setNavigationBarColor(BG);
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR
                | (Build.VERSION.SDK_INT >= 26 ? View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR : 0));

        LinearLayout col = new LinearLayout(this);
        col.setOrientation(LinearLayout.VERTICAL);
        col.setPadding(dp(16), dp(20), dp(16), dp(32));

        // Header
        TextView title = text("PeerPulse Sync", 34, LABEL, true);
        title.setLetterSpacing(-0.02f);
        col.addView(title);
        subtitle = text("Measures screen time on this phone for the PeerPulse study.", 15, LABEL2, false);
        col.addView(subtitle, margins(0, dp(2), 0, dp(18)));

        // Step 1: usage access
        col.addView(header("STEP 1 · ALLOW ACCESS"));
        accessCard = card();
        accessStatus = text("", 17, LABEL, false);
        accessStatus.setPadding(dp(16), dp(12), dp(16), dp(4));
        accessCard.addView(accessStatus);
        TextView how = text("Settings → Usage access → PeerPulse Sync → Allow. This lets the app read how long each app is on screen, like Digital Wellbeing does.", 13, LABEL2, false);
        how.setPadding(dp(16), 0, dp(16), dp(10));
        accessCard.addView(how);
        accessButton = rowButton("Open Usage Access Settings", BLUE);
        accessButton.setOnClickListener(v -> startActivity(new Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS)));
        accessCard.addView(accessButton);
        col.addView(accessCard);

        // Step 2: link
        linkHeader = header("STEP 2 · LINK TO YOUR ACCOUNT");
        col.addView(linkHeader);
        linkCard = card();
        TextView steps = text("In PeerPulse open Settings → Connect a Device, then type the 6-letter code here.", 15, LABEL2, false);
        steps.setPadding(dp(16), dp(12), dp(16), dp(8));
        linkCard.addView(steps);
        codeInput = input("ABC123", InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_CAP_CHARACTERS | InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS);
        codeInput.setFilters(new InputFilter[]{new InputFilter.LengthFilter(8), new InputFilter.AllCaps()});
        codeInput.setTextSize(24);
        codeInput.setTypeface(Typeface.MONOSPACE, Typeface.BOLD);
        codeInput.setLetterSpacing(0.2f);
        codeInput.setGravity(Gravity.CENTER);
        linkCard.addView(codeInput, margins(dp(16), 0, dp(16), dp(8)));
        TextView serverLabel = text("PeerPulse server", 13, LABEL2, false);
        serverLabel.setPadding(dp(20), dp(4), dp(16), dp(2));
        linkCard.addView(serverLabel);
        serverInput = input("http://192.168.1.20:8000", InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        serverInput.setTextSize(15);
        linkCard.addView(serverInput, margins(dp(16), 0, dp(16), dp(4)));
        linkError = text("", 13, RED, false);
        linkError.setPadding(dp(20), dp(4), dp(16), dp(4));
        linkCard.addView(linkError);
        linkButton = filledButton("Link This Phone");
        linkButton.setOnClickListener(v -> link());
        linkCard.addView(linkButton, margins(dp(16), dp(4), dp(16), dp(16)));
        col.addView(linkCard);

        // Linked: today's numbers
        linkedCard = new LinearLayout(this);
        linkedCard.setOrientation(LinearLayout.VERTICAL);
        linkedCard.addView(header("TODAY ON THIS PHONE"));
        LinearLayout today = card();
        total = new TextView(this);
        today.addView(row("Total", total, true));
        for (int i = 0; i < LABELS.length; i++) {
            values[i] = new TextView(this);
            today.addView(divider());
            today.addView(row(LABELS[i], values[i], false));
        }
        linkedCard.addView(today);
        syncStatus = text("", 13, LABEL2, false);
        syncStatus.setPadding(dp(16), dp(6), dp(16), 0);
        linkedCard.addView(syncStatus);
        LinearLayout actions = card();
        syncButton = rowButton("Sync Now", BLUE);
        syncButton.setOnClickListener(v -> syncNow());
        actions.addView(syncButton);
        actions.addView(divider());
        unlinkButton = rowButton("Disconnect This Phone", RED);
        unlinkButton.setOnClickListener(v -> unlink());
        actions.addView(unlinkButton);
        linkedCard.addView(actions, margins(0, dp(18), 0, 0));
        col.addView(linkedCard);

        TextView privacy = text("Only minutes per category (social media, video, games, study, other) leave this phone. "
                + "Never which apps you use, messages, or anything you type. iPhones can’t be measured this way.", 13, LABEL2, false);
        privacy.setPadding(dp(16), dp(18), dp(16), 0);
        col.addView(privacy);

        ScrollView scroll = new ScrollView(this);
        scroll.setBackgroundColor(BG);
        scroll.setFillViewport(true);
        scroll.addView(col);
        scroll.setOnApplyWindowInsetsListener((v, insets) -> { // Android 15 draws edge to edge
            int top, bottom;
            if (Build.VERSION.SDK_INT >= 30) {
                android.graphics.Insets i = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.ime());
                top = i.top;
                bottom = i.bottom;
            } else {
                top = insets.getSystemWindowInsetTop();
                bottom = insets.getSystemWindowInsetBottom();
            }
            v.setPadding(0, top, 0, bottom);
            return insets;
        });
        setContentView(scroll);

        String server = Sync.prefs(this).getString("server", "");
        serverInput.setText(server.isEmpty() ? BuildConfig.DEFAULT_SERVER : server);
    }

    @Override
    protected void onResume() {
        super.onResume();
        refresh();
        if (Sync.isLinked(this) && UsageCollector.hasUsageAccess(this)) syncNow();
    }

    private void refresh() {
        boolean access = UsageCollector.hasUsageAccess(this);
        boolean linked = Sync.isLinked(this);
        SharedPreferences p = Sync.prefs(this);

        accessStatus.setText(access ? "✓  Usage access is on" : "Usage access is off");
        accessButton.setVisibility(access ? View.GONE : View.VISIBLE);
        linkCard.setVisibility(linked ? View.GONE : View.VISIBLE);
        linkHeader.setVisibility(linked ? View.GONE : View.VISIBLE);
        linkedCard.setVisibility(linked ? View.VISIBLE : View.GONE);
        String student = p.getString("student", "");
        subtitle.setText(linked
                ? "Linked" + (student.isEmpty() ? "" : " to " + student) + (access ? " · measuring" : " · waiting for usage access")
                : "Measures screen time on this phone for the PeerPulse study.");
        if (!linked && p.getString("error", null) != null) linkError.setText(p.getString("error", ""));

        if (linked) {
            long last = p.getLong("lastSync", 0);
            String err = p.getString("error", null);
            syncStatus.setText(err != null ? err : last > 0
                    ? "Last synced " + DateUtils.getRelativeTimeSpanString(last, System.currentTimeMillis(), DateUtils.MINUTE_IN_MILLIS) + ". Syncs about every hour."
                    : "Not synced yet.");
            if (access) {
                new Thread(() -> {
                    Map<String, Double> m = UsageCollector.minutesForDay(this, LocalDate.now());
                    runOnUiThread(() -> {
                        double sum = 0;
                        for (int i = 0; i < UsageCollector.CATEGORIES.length; i++) {
                            double v = m.get(UsageCollector.CATEGORIES[i]);
                            sum += v;
                            values[i].setText(fmt(v));
                        }
                        total.setText(fmt(sum));
                    });
                }).start();
            }
        }
    }

    private void link() {
        String code = codeInput.getText().toString().replaceAll("[^A-Za-z0-9]", "");
        String server = serverInput.getText().toString().trim();
        if (code.length() < 6) {
            linkError.setText("Enter the 6-letter code from PeerPulse → Settings → Connect a Device.");
            return;
        }
        if (!server.startsWith("http")) {
            linkError.setText("Enter the PeerPulse server address, e.g. http://192.168.1.20:8000");
            return;
        }
        linkError.setText("");
        linkButton.setEnabled(false);
        linkButton.setText("Linking…");
        new Thread(() -> {
            String error = null;
            try {
                Sync.link(this, server, code);
                try {
                    Sync.upload(this);
                } catch (Exception e) {
                    android.util.Log.w("PeerPulse", "first upload after linking failed", e); // hourly sync retries
                }
            } catch (Exception e) {
                android.util.Log.w("PeerPulse", "linking failed", e);
                error = e.getMessage() != null && !e.getMessage().isEmpty() ? e.getMessage()
                        : "Couldn’t reach the server. Check the address and that this phone is on the same Wi-Fi.";
                if (e instanceof java.net.ConnectException || e instanceof java.net.SocketTimeoutException
                        || e instanceof java.net.UnknownHostException) {
                    error = "Couldn’t reach " + server + ". Check the address and that this phone is on the same Wi-Fi.";
                }
            }
            String finalError = error;
            runOnUiThread(() -> {
                linkButton.setEnabled(true);
                linkButton.setText("Link This Phone");
                if (finalError != null) linkError.setText(finalError);
                refresh();
            });
        }).start();
    }

    private void syncNow() {
        syncStatus.setText("Syncing…");
        new Thread(() -> {
            try {
                Sync.upload(this);
            } catch (Exception e) {
                android.util.Log.w("PeerPulse", "sync failed", e); // message stored in prefs, shown by refresh()
            }
            runOnUiThread(this::refresh);
        }).start();
    }

    private void unlink() {
        if (!confirmUnlink) {
            confirmUnlink = true;
            unlinkButton.setText("Tap again to disconnect");
            return;
        }
        confirmUnlink = false;
        unlinkButton.setText("Disconnect This Phone");
        new Thread(() -> {
            Sync.unlink(this);
            runOnUiThread(this::refresh);
        }).start();
    }

    // ------------------------------------------------------------------ small UI kit

    private static String fmt(double minutes) {
        if (minutes > 0 && minutes < 1) return "<1m";
        long m = Math.round(minutes);
        return m >= 60 ? (m / 60) + "h " + (m % 60) + "m" : m + "m";
    }

    private int dp(int v) {
        return Math.round(v * getResources().getDisplayMetrics().density);
    }

    private LinearLayout.LayoutParams margins(int l, int t, int r, int b) {
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        lp.setMargins(l, t, r, b);
        return lp;
    }

    private TextView text(String s, int sp, int color, boolean bold) {
        TextView t = new TextView(this);
        t.setText(s);
        t.setTextSize(sp);
        t.setTextColor(color);
        if (bold) t.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
        t.setLineSpacing(0, 1.1f);
        return t;
    }

    private TextView header(String s) {
        TextView t = text(s, 13, LABEL2, false);
        t.setPadding(dp(16), dp(14), dp(16), dp(6));
        return t;
    }

    private LinearLayout card() {
        LinearLayout c = new LinearLayout(this);
        c.setOrientation(LinearLayout.VERTICAL);
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(Color.WHITE);
        bg.setCornerRadius(dp(12));
        c.setBackground(bg);
        c.setClipToOutline(true);
        return c;
    }

    private View divider() {
        View v = new View(this);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, 1);
        lp.setMargins(dp(16), 0, 0, 0);
        v.setLayoutParams(lp);
        v.setBackgroundColor(SEPARATOR);
        return v;
    }

    private LinearLayout row(String label, TextView value, boolean bold) {
        LinearLayout r = new LinearLayout(this);
        r.setOrientation(LinearLayout.HORIZONTAL);
        r.setGravity(Gravity.CENTER_VERTICAL);
        r.setPadding(dp(16), dp(12), dp(16), dp(12));
        TextView l = text(label, 17, LABEL, bold);
        r.addView(l, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1));
        value.setTextSize(17);
        value.setTextColor(bold ? LABEL : LABEL2);
        if (bold) value.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
        value.setText("–");
        r.addView(value);
        return r;
    }

    private EditText input(String hint, int type) {
        EditText e = new EditText(this);
        e.setHint(hint);
        e.setInputType(type);
        e.setTextColor(LABEL);
        e.setHintTextColor(Color.parseColor("#8E8E93"));
        e.setSingleLine(true);
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(Color.parseColor("#EFEFF4"));
        bg.setCornerRadius(dp(12));
        e.setBackground(bg);
        e.setPadding(dp(14), dp(12), dp(14), dp(12));
        return e;
    }

    private Button filledButton(String s) {
        Button b = new Button(this);
        b.setText(s);
        b.setAllCaps(false);
        b.setTextSize(17);
        b.setTextColor(Color.WHITE);
        b.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(BLUE);
        bg.setCornerRadius(dp(14));
        b.setBackground(bg);
        b.setMinHeight(dp(50));
        b.setStateListAnimator(null);
        return b;
    }

    private Button rowButton(String s, int color) {
        Button b = new Button(this);
        b.setText(s);
        b.setAllCaps(false);
        b.setTextSize(17);
        b.setTextColor(color);
        b.setBackgroundColor(Color.TRANSPARENT);
        b.setMinHeight(dp(48));
        b.setStateListAnimator(null);
        return b;
    }
}
