package com.ahmad.mushaf;

import com.ahmad.mushaf.R;
import com.ahmad.mushaf.MainActivity;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.media.MediaMetadata;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.util.Log;

/** Android media controls for the recitation playing in the app's WebView. */
public class PlaybackService extends Service {
    private static final String TAG = "MushafPlayback";
    private static final String CHANNEL = "mushaf_playback";
    private static final int NOTIF_ID = 4201;
    private static final String UPDATE = "com.ahmad.mushaf.PLAYBACK_UPDATE";
    private static final String PLAY = "com.ahmad.mushaf.PLAYBACK_PLAY";
    private static final String PAUSE = "com.ahmad.mushaf.PLAYBACK_PAUSE";
    private static final String PREV = "com.ahmad.mushaf.PLAYBACK_PREV";
    private static final String NEXT = "com.ahmad.mushaf.PLAYBACK_NEXT";
    private static final Handler MAIN = new Handler(Looper.getMainLooper());
    private static PlaybackService instance;
    private static Intent pendingUpdate;

    private MediaSession session;
    private boolean playing;
    private boolean canSkip;
    private boolean foreground;
    private final Runnable expirePaused = () -> stopSelf();

    static void updatePlayback(Context context, String title, String artist, boolean playing, boolean canSkip) {
        Context app = context.getApplicationContext();
        Intent intent = new Intent(app, PlaybackService.class).setAction(UPDATE)
                .putExtra("title", title).putExtra("artist", artist)
                .putExtra("playing", playing).putExtra("canSkip", canSkip);
        MAIN.post(() -> {
            try {
                if (instance != null && instance.foreground) {
                    instance.updateSession(intent);
                } else if (pendingUpdate != null) {
                    pendingUpdate = intent;
                } else if (playing) {
                    pendingUpdate = intent;
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) app.startForegroundService(intent);
                    else app.startService(intent);
                }
            } catch (RuntimeException e) {
                pendingUpdate = null;
                Log.w(TAG, "Could not update playback service", e);
            }
        });
    }

    static void stopPlayback(Context context) {
        Context app = context.getApplicationContext();
        MAIN.post(() -> {
            try {
                pendingUpdate = null;
                app.stopService(new Intent(app, PlaybackService.class));
            } catch (RuntimeException e) {
                Log.w(TAG, "Could not stop playback service", e);
            }
        });
    }

    @Override public IBinder onBind(Intent intent) { return null; }

    @Override public void onCreate() {
        super.onCreate();
        instance = this;
    }

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        String action = intent == null ? null : intent.getAction();
        if (UPDATE.equals(action)) {
            Intent latest = pendingUpdate != null ? pendingUpdate : intent;
            pendingUpdate = null;
            updateSession(latest);
        } else if (foreground) {
            if (PLAY.equals(action)) AudioServicePlugin.emitCommand("play");
            if (PAUSE.equals(action)) AudioServicePlugin.emitCommand("pause");
            if (PREV.equals(action) && canSkip) AudioServicePlugin.emitCommand("prev");
            if (NEXT.equals(action) && canSkip) AudioServicePlugin.emitCommand("next");
        } else {
            stopSelf(startId);
        }
        return START_NOT_STICKY;
    }

    private void updateSession(Intent intent) {
        try {
            if (session == null) {
                session = new MediaSession(this, TAG);
                session.setCallback(new MediaSession.Callback() {
                    @Override public void onPlay() { AudioServicePlugin.emitCommand("play"); }
                    @Override public void onPause() { AudioServicePlugin.emitCommand("pause"); }
                    @Override public void onStop() { AudioServicePlugin.emitCommand("stop"); }
                    @Override public void onSkipToPrevious() { if (canSkip) AudioServicePlugin.emitCommand("prev"); }
                    @Override public void onSkipToNext() { if (canSkip) AudioServicePlugin.emitCommand("next"); }
                });
                session.setSessionActivity(openIntent());
            }
            playing = intent.getBooleanExtra("playing", false);
            canSkip = intent.getBooleanExtra("canSkip", false);
            String title = intent.getStringExtra("title");
            String artist = intent.getStringExtra("artist");
            session.setMetadata(new MediaMetadata.Builder()
                    .putString(MediaMetadata.METADATA_KEY_TITLE, title)
                    .putString(MediaMetadata.METADATA_KEY_ARTIST, artist).build());
            long actions = PlaybackState.ACTION_PLAY | PlaybackState.ACTION_PAUSE
                    | PlaybackState.ACTION_PLAY_PAUSE | PlaybackState.ACTION_STOP;
            if (canSkip) actions |= PlaybackState.ACTION_SKIP_TO_PREVIOUS | PlaybackState.ACTION_SKIP_TO_NEXT;
            session.setPlaybackState(new PlaybackState.Builder().setActions(actions)
                    .setState(playing ? PlaybackState.STATE_PLAYING : PlaybackState.STATE_PAUSED,
                            PlaybackState.PLAYBACK_POSITION_UNKNOWN, playing ? 1f : 0f).build());
            session.setActive(true);
            Notification notification = makeNotification(title, artist);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                startForeground(NOTIF_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
            } else {
                startForeground(NOTIF_ID, notification);
            }
            foreground = true;
            MAIN.removeCallbacks(expirePaused);
            if (!playing) MAIN.postDelayed(expirePaused, 5 * 60_000L);
        } catch (RuntimeException e) {
            // Do not leave a failed foreground start running until Android's start timeout.
            Log.e(TAG, "Could not start media foreground session", e);
            stopSelf();
        }
    }

    private PendingIntent openIntent() {
        Intent open = new Intent(this, MainActivity.class)
                .setFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        return PendingIntent.getActivity(this, 8100, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private Notification.Action button(int icon, String label, String action, int code) {
        Intent intent = new Intent(this, PlaybackService.class).setAction(action);
        return new Notification.Action.Builder(android.graphics.drawable.Icon.createWithResource(this, icon), label,
                PendingIntent.getService(this, code, intent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE)).build();
    }

    private Notification makeNotification(String title, String artist) {
        Notification.Builder builder;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(CHANNEL, "Quran playback", NotificationManager.IMPORTANCE_LOW);
            channel.setShowBadge(false);
            getSystemService(NotificationManager.class).createNotificationChannel(channel);
            builder = new Notification.Builder(this, CHANNEL);
        } else {
            builder = new Notification.Builder(this);
        }
        Notification.MediaStyle style = new Notification.MediaStyle().setMediaSession(session.getSessionToken());
        if (canSkip) builder.addAction(button(android.R.drawable.ic_media_previous, "السابق", PREV, 8102));
        builder.addAction(playing
                ? button(android.R.drawable.ic_media_pause, "إيقاف مؤقت", PAUSE, 8103)
                : button(android.R.drawable.ic_media_play, "تشغيل", PLAY, 8101));
        if (canSkip) builder.addAction(button(android.R.drawable.ic_media_next, "التالي", NEXT, 8104));
        style.setShowActionsInCompactView(canSkip ? new int[]{0, 1, 2} : new int[]{0});
        return builder.setStyle(style).setSmallIcon(R.mipmap.ic_launcher).setContentTitle(title)
                .setContentText(artist).setContentIntent(openIntent()).setOngoing(playing).setOnlyAlertOnce(true)
                .setVisibility(Notification.VISIBILITY_PUBLIC).setCategory(Notification.CATEGORY_TRANSPORT).build();
    }

    @Override public void onDestroy() {
        MAIN.removeCallbacks(expirePaused);
        if (instance == this) instance = null;
        if (session != null) session.release();
        if (foreground) stopForeground(STOP_FOREGROUND_REMOVE);
        super.onDestroy();
    }
}
