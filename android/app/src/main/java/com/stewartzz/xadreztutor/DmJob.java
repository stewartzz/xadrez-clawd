package com.stewartzz.xadreztutor;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;

/** A cada ~15 min (o mínimo do Android), pergunta ao servidor se chegou mensagem e mostra a notificação. */
public class DmJob extends JobService {
    static final int JOB_ID = 4201;
    static final String PREFS = "dm";
    static final String CHANNEL = "mensagens";
    static final String URL_POLL = "https://zgflmbtjekqzojewfvfm.supabase.co/rest/v1/rpc/dm_poll";
    static final String ANON = "sb_publishable_IQSsENFDaxSCT2IWoKs1vg_sRuP07fG";
    /** o app está na tela: o aviso aparece lá dentro */
    static volatile boolean foreground = false;

    static void schedule(Context c, String key) {
        c.getSharedPreferences(PREFS, MODE_PRIVATE).edit().putString("key", key).apply();
        JobInfo job = new JobInfo.Builder(JOB_ID, new ComponentName(c, DmJob.class))
                .setPeriodic(15 * 60 * 1000L)
                .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                .setPersisted(true)
                .build();
        ((JobScheduler) c.getSystemService(Context.JOB_SCHEDULER_SERVICE)).schedule(job);
    }

    static void cancel(Context c) {
        c.getSharedPreferences(PREFS, MODE_PRIVATE).edit().remove("key").apply();
        ((JobScheduler) c.getSystemService(Context.JOB_SCHEDULER_SERVICE)).cancel(JOB_ID);
    }

    static boolean isOn(Context c) { return c.getSharedPreferences(PREFS, MODE_PRIVATE).getString("key", null) != null; }

    @Override
    public boolean onStartJob(final JobParameters params) {
        new Thread(() -> {
            try { check(); } catch (Exception ignored) { }
            jobFinished(params, false);
        }).start();
        return true;
    }

    @Override
    public boolean onStopJob(JobParameters params) { return true; }

    private void check() throws Exception {
        SharedPreferences sp = getSharedPreferences(PREFS, MODE_PRIVATE);
        String key = sp.getString("key", null);
        if (key == null) return;
        HttpURLConnection con = (HttpURLConnection) new URL(URL_POLL).openConnection();
        con.setConnectTimeout(15000);
        con.setReadTimeout(15000);
        con.setRequestMethod("POST");
        con.setDoOutput(true);
        con.setRequestProperty("apikey", ANON);
        con.setRequestProperty("Content-Type", "application/json");
        try (OutputStream os = con.getOutputStream()) {
            os.write(new JSONObject().put("p_key", key).toString().getBytes(StandardCharsets.UTF_8));
        }
        if (con.getResponseCode() != 200) return;
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        try (InputStream in = con.getInputStream()) { byte[] b = new byte[4096]; int n; while ((n = in.read(b)) > 0) out.write(b, 0, n); }
        JSONObject r = new JSONObject(out.toString("UTF-8"));
        if (r.optBoolean("gone")) { cancel(this); return; }
        int n = r.optInt("n", 0);
        if (n <= 0 || foreground) return;
        String peer = r.optString("peer", "");
        String name = r.optString("name", "");
        String who = name.isEmpty() ? "@" + peer : name;
        String text = "invite".equals(r.optString("kind")) ? who + " te chamou pra jogar"
                : n == 1 ? who + " te mandou uma mensagem" : n + " mensagens novas (a última de " + who + ")";
        notifyUser(text, peer);
    }

    private void notifyUser(String text, String peer) {
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        nm.createNotificationChannel(new NotificationChannel(CHANNEL, "Mensagens", NotificationManager.IMPORTANCE_DEFAULT));
        Intent open = new Intent(this, MainActivity.class)
                .putExtra("open", "#/mensagens/" + peer)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent pi = PendingIntent.getActivity(this, 1, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Notification nt = new Notification.Builder(this, CHANNEL)
                .setSmallIcon(android.R.drawable.stat_notify_chat)
                .setContentTitle("Xadrez Clawd")
                .setContentText(text)
                .setContentIntent(pi)
                .setAutoCancel(true)
                .build();
        nm.notify(7, nt);
    }
}
