package com.ahmad.mushaf;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;

import androidx.core.app.NotificationCompat;

/**
 * Keeps recitation alive when the screen locks or the app goes to the background:
 * Android pauses WebView audio unless the app holds a foreground service, so while
 * audio plays the app shows this low-key persistent notification with a play/pause button.
 */
public class PlaybackService extends Service {
    public static final String ACTION_START = "com.ahmad.mushaf.PLAYBACK_START";
    public static final String ACTION_STOP = "com.ahmad.mushaf.PLAYBACK_STOP";
    public static final String ACTION_TOGGLE = "com.ahmad.mushaf.PLAYBACK_TOGGLE";
    public static final String CHANNEL = "mushaf_playback";
    public static final int NOTIF_ID = 4201;

    private String title = "Mushaf";
    private String artist = "";

    public static void startPlayback(Context ctx, String title, String artist) {
        Intent i = new Intent(ctx, PlaybackService.class)
                .setAction(ACTION_START)
                .putExtra("title", title)
                .putExtra("artist", artist);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) ctx.startForegroundService(i);
        else ctx.startService(i);
    }

    public static void stopPlayback(Context ctx) {
        ctx.startService(new Intent(ctx, PlaybackService.class).setAction(ACTION_STOP));
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent == null || intent.getAction() == null) return START_NOT_STICKY;
        String action = intent.getAction();
        if (ACTION_START.equals(action)) {
            String t = intent.getStringExtra("title");
            String a = intent.getStringExtra("artist");
            if (t != null && !t.isEmpty()) title = t;
            if (a != null) artist = a;
            showNotification();
        } else if (ACTION_TOGGLE.equals(action)) {
            AudioServicePlugin.emitCommand("toggle");
        } else if (ACTION_STOP.equals(action)) {
            stopSelfAndNotification();
        }
        return START_STICKY;
    }

    private void showNotification() {
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel ch = new NotificationChannel(CHANNEL, "Quran playback", NotificationManager.IMPORTANCE_LOW);
            ch.setDescription("Keeps recitation playing in the background");
            ch.setShowBadge(false);
            if (nm != null) nm.createNotificationChannel(ch);
        }

        Intent open = new Intent(this, MainActivity.class);
        open.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent openPi = PendingIntent.getActivity(this, 8100, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

        PendingIntent togglePi = PendingIntent.getService(
                this, 8101, new Intent(this, PlaybackService.class).setAction(ACTION_TOGGLE),
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

        Notification n = new NotificationCompat.Builder(this, CHANNEL)
                .setSmallIcon(R.mipmap.ic_launcher)
                .setContentTitle(title)
                .setContentText(artist)
                .setContentIntent(openPi)
                .addAction(0, "⏯ تشغيل / إيقاف", togglePi)
                .setOngoing(true)
                .setSilent(true)
                .setCategory(NotificationCompat.CATEGORY_TRANSPORT)
                .setPriority(NotificationCompat.PRIORITY_LOW)
                .build();

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(NOTIF_ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
        } else {
            startForeground(NOTIF_ID, n);
        }
    }

    private void stopSelfAndNotification() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            stopForeground(STOP_FOREGROUND_REMOVE);
        } else {
            stopForeground(true);
        }
        stopSelf();
    }
}
