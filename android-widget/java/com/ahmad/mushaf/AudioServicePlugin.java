package com.ahmad.mushaf;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** JS bridge for the background-playback foreground service (keeps Quran audio alive on the lock screen). */
@CapacitorPlugin(name = "AudioService")
public class AudioServicePlugin extends Plugin {
    private static volatile AudioServicePlugin active;

    @Override
    public void load() {
        active = this;
    }

    @Override
    protected void handleOnDestroy() {
        if (active == this) active = null;
        super.handleOnDestroy();
    }

    @PluginMethod
    public void start(PluginCall call) {
        String title = call.getString("title", "Mushaf");
        String artist = call.getString("artist", "");
        PlaybackService.updatePlayback(getContext(), title, artist,
                Boolean.TRUE.equals(call.getBoolean("playing", false)),
                Boolean.TRUE.equals(call.getBoolean("canSkip", false)));
        call.resolve();
    }

    @PluginMethod
    public void stop(PluginCall call) {
        PlaybackService.stopPlayback(getContext());
        call.resolve();
    }

    static void emitCommand(String command) {
        AudioServicePlugin p = active;
        if (p != null) {
            JSObject o = new JSObject();
            o.put("command", command);
            p.notifyListeners("audioCommand", o);
        }
    }
}
