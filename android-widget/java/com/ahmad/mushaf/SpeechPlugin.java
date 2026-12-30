package com.ahmad.mushaf;

import android.speech.tts.TextToSpeech;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * Speaks a name through the device's own Arabic voice.
 * The WebView that wraps the app has no Web Speech API, so window.speechSynthesis is undefined
 * inside the APK; this plugin gives the page the same job through android.speech.tts.TextToSpeech,
 * which speaks offline once the device has an Arabic voice installed.
 */
@CapacitorPlugin(name = "Speech")
public class SpeechPlugin extends Plugin {
    private TextToSpeech tts;
    private boolean ready = false;
    private boolean failed = false;
    private final List<PluginCall> waiting = new ArrayList<>();
    private String lastError;

    @Override
    public void load() {
        tts = new TextToSpeech(getContext(), status -> {
            if (status != TextToSpeech.SUCCESS) {
                failed = true;
                lastError = "engine " + status;
                flush();
                return;
            }
            int arabic = tts.setLanguage(new Locale("ar", "SA"));
            if (arabic == TextToSpeech.LANG_MISSING_DATA || arabic == TextToSpeech.LANG_NOT_SUPPORTED) {
                // fall back to plain Arabic rather than giving up on the first refusal
                int plain = tts.setLanguage(new Locale("ar"));
                if (plain == TextToSpeech.LANG_MISSING_DATA || plain == TextToSpeech.LANG_NOT_SUPPORTED) {
                    failed = true;
                    lastError = "no arabic voice";
                }
            }
            if (!failed) {
                tts.setSpeechRate(0.85f);
                tts.setPitch(1.0f);
                ready = true;
            }
            flush();
        });
    }

    private void flush() {
        List<PluginCall> calls = new ArrayList<>(waiting);
        waiting.clear();
        for (PluginCall c : calls) speakNow(c);
    }

    @PluginMethod
    public void isAvailable(PluginCall call) {
        call.resolve(new JSObject().put("available", ready).put("reason", lastError));
    }

    @PluginMethod
    public void speak(PluginCall call) {
        String text = call.getString("text");
        if (text == null || text.trim().isEmpty()) {
            call.reject("empty text");
            return;
        }
        if (ready) {
            speakNow(call);
        } else if (failed) {
            call.resolve(new JSObject().put("spoken", false).put("reason", lastError));
        } else {
            waiting.add(call);
        }
    }

    private void speakNow(PluginCall call) {
        if (!ready) {
            call.resolve(new JSObject().put("spoken", false).put("reason", lastError));
            return;
        }
        String text = call.getString("text");
        int result = tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, "name-" + System.currentTimeMillis());
        call.resolve(new JSObject().put("spoken", result == TextToSpeech.SUCCESS));
    }

    @PluginMethod
    public void stop(PluginCall call) {
        if (tts != null) tts.stop();
        call.resolve();
    }

    @Override
    protected void handleOnDestroy() {
        if (tts != null) {
            tts.stop();
            tts.shutdown();
            tts = null;
        }
        ready = false;
    }
}
