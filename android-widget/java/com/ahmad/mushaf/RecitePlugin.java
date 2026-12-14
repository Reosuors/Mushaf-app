package com.ahmad.mushaf;

import android.Manifest;
import android.content.Intent;
import android.os.Bundle;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.util.ArrayList;

/** One recitation at a time, using Android's mic permission and speech service. */
@CapacitorPlugin(name = "Recite", permissions = {
    @Permission(strings = { Manifest.permission.RECORD_AUDIO }, alias = "microphone")
})
public class RecitePlugin extends Plugin {
    // Accessed on the main thread. Keep the cancelled permission call until the OS returns,
    // so a second tap cannot open another permission request while one is still in progress.
    private PluginCall permissionCall;
    private PluginCall active;
    private SpeechRecognizer recognizer;

    @PluginMethod
    public void start(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            if (active != null || permissionCall != null) { call.reject("cancelled"); return; }
            if (!SpeechRecognizer.isRecognitionAvailable(getContext())) { call.reject("unavailable"); return; }
            active = call;
            if (getPermissionState("microphone") == PermissionState.GRANTED) {
                listen(call);
            } else if (Boolean.TRUE.equals(call.getBoolean("requestPermission", false))) {
                permissionCall = call;
                try {
                    requestPermissionForAlias("microphone", call, "micPermissionResult");
                } catch (RuntimeException ignored) {
                    permissionCall = null;
                    finish(call, null, "unavailable");
                }
            } else {
                finish(call, null, "permission-needed");
            }
        });
    }

    @PermissionCallback
    private void micPermissionResult(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            if (permissionCall != call) return;
            permissionCall = null;
            if (active != call) { call.reject("cancelled"); return; }
            if (getPermissionState("microphone") == PermissionState.GRANTED) listen(call);
            else finish(call, null, "denied");
        });
    }

    private void listen(PluginCall call) {
        try {
            recognizer = SpeechRecognizer.createSpeechRecognizer(getContext());
            recognizer.setRecognitionListener(new RecognitionListener() {
                @Override public void onResults(Bundle results) {
                    ArrayList<String> matches = results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                    if (matches == null || matches.isEmpty()) finish(call, null, "no-match");
                    else finish(call, matches.get(0), null);
                }
                @Override public void onError(int error) {
                    String code;
                    switch (error) {
                        case SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS: code = "denied"; break;
                        case SpeechRecognizer.ERROR_NO_MATCH:
                        case SpeechRecognizer.ERROR_SPEECH_TIMEOUT: code = "no-match"; break;
                        case SpeechRecognizer.ERROR_LANGUAGE_NOT_SUPPORTED:
                        case SpeechRecognizer.ERROR_LANGUAGE_UNAVAILABLE: code = "unavailable"; break;
                        default: code = "error";
                    }
                    finish(call, null, code);
                }
                @Override public void onReadyForSpeech(Bundle params) {}
                @Override public void onBeginningOfSpeech() {}
                @Override public void onRmsChanged(float rmsdB) {}
                @Override public void onBufferReceived(byte[] buffer) {}
                @Override public void onEndOfSpeech() {}
                @Override public void onPartialResults(Bundle results) {}
                @Override public void onEvent(int event, Bundle params) {}
            });
            recognizer.startListening(new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
                .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                .putExtra(RecognizerIntent.EXTRA_LANGUAGE, call.getString("language", "ar-SA"))
                .putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, false)
                .putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1));
        } catch (SecurityException ignored) {
            finish(call, null, "denied");
        } catch (RuntimeException ignored) {
            finish(call, null, "unavailable");
        }
    }

    @PluginMethod
    public void stop(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            cancelActive();
            call.resolve();
        });
    }

    private void cancelActive() {
        if (active != null && active == permissionCall) {
            // Retain Capacitor's permission call until its OS callback, but never listen after cancellation.
            active = null;
        } else if (active != null) {
            finish(active, null, "cancelled");
        }
    }

    private void finish(PluginCall call, String transcript, String error) {
        if (active != call) return; // Ignore callbacks from a previous recognizer.
        active = null;
        if (recognizer != null) {
            recognizer.destroy();
            recognizer = null;
        }
        if (error != null) call.reject(error);
        else {
            JSObject out = new JSObject();
            out.put("transcript", transcript);
            call.resolve(out);
        }
    }

    @Override protected void handleOnPause() {
        // The OS permission dialog can pause the activity; it does not start recording.
        if (recognizer != null) cancelActive();
        super.handleOnPause();
    }

    @Override protected void handleOnStop() {
        cancelActive();
        super.handleOnStop();
    }

    @Override protected void handleOnDestroy() {
        cancelActive();
        super.handleOnDestroy();
    }
}
