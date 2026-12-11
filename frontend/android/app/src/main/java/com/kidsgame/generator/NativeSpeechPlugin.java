package com.kidsgame.generator;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.os.Bundle;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.util.ArrayList;

@CapacitorPlugin(
    name = "NativeSpeech",
    permissions = {
        @Permission(strings = { Manifest.permission.RECORD_AUDIO }, alias = "microphone")
    }
)
public class NativeSpeechPlugin extends Plugin {

    private SpeechRecognizer speechRecognizer;
    private String lastPartial = "";
    private boolean sessionFinished = true;

    @PluginMethod
    public void start(PluginCall call) {
        if (getPermissionState("microphone") != PermissionState.GRANTED) {
            requestPermissionForAlias("microphone", call, "micPermsCallback");
            return;
        }
        beginRecognition(call);
    }

    @PermissionCallback
    private void micPermsCallback(PluginCall call) {
        if (getPermissionState("microphone") == PermissionState.GRANTED) {
            beginRecognition(call);
        } else {
            call.reject("Разреши доступ к микрофону, чтобы диктовать идеи голосом.");
        }
    }

    private void beginRecognition(PluginCall call) {
        String rawLang = call.getString("language", "ru-RU");
        String language = (rawLang != null && !rawLang.trim().isEmpty()) ? rawLang.trim() : "ru-RU";

        if (SpeechRecognizer.isRecognitionAvailable(getContext())) {
            Activity activity = getActivity();
            if (activity == null) {
                call.reject("Не удалось открыть экран для записи голоса.");
                return;
            }

            activity.runOnUiThread(() -> {
                try {
                    cleanupRecognizerOnUiThread();
                    lastPartial = "";
                    sessionFinished = false;

                    speechRecognizer = SpeechRecognizer.createSpeechRecognizer(getContext());
                    speechRecognizer.setRecognitionListener(new RecognitionListener() {
                        @Override
                        public void onReadyForSpeech(Bundle params) {}

                        @Override
                        public void onBeginningOfSpeech() {}

                        @Override
                        public void onRmsChanged(float rmsdB) {}

                        @Override
                        public void onBufferReceived(byte[] buffer) {}

                        @Override
                        public void onEndOfSpeech() {}

                        @Override
                        public void onError(int error) {
                            if (sessionFinished) {
                                return;
                            }
                            sessionFinished = true;

                            String trimmedPartial = lastPartial != null ? lastPartial.trim() : "";
                            if (
                                !trimmedPartial.isEmpty() &&
                                (error == SpeechRecognizer.ERROR_NO_MATCH || error == SpeechRecognizer.ERROR_SPEECH_TIMEOUT)
                            ) {
                                notifyListeners("result", new JSObject().put("text", trimmedPartial));
                            } else {
                                JSObject errPayload = new JSObject();
                                errPayload.put("code", String.valueOf(error));
                                errPayload.put("message", mapSpeechErrorMessage(error));
                                notifyListeners("error", errPayload);
                            }
                            notifyListeners("end", new JSObject());
                            cleanupRecognizerOnUiThread();
                        }

                        @Override
                        public void onResults(Bundle results) {
                            if (sessionFinished) {
                                return;
                            }
                            sessionFinished = true;

                            String text = extractFirstText(results);
                            if (text.isEmpty() && lastPartial != null) {
                                text = lastPartial.trim();
                            }

                            if (!text.isEmpty()) {
                                notifyListeners("result", new JSObject().put("text", text));
                            } else {
                                JSObject errPayload = new JSObject();
                                errPayload.put("code", "NO_MATCH");
                                errPayload.put("message", "Не расслышал фразу. Попробуй сказать ещё раз.");
                                notifyListeners("error", errPayload);
                            }
                            notifyListeners("end", new JSObject());
                            cleanupRecognizerOnUiThread();
                        }

                        @Override
                        public void onPartialResults(Bundle partialResults) {
                            if (sessionFinished) {
                                return;
                            }
                            String partial = extractFirstText(partialResults);
                            if (!partial.isEmpty()) {
                                lastPartial = partial;
                                notifyListeners("partial", new JSObject().put("text", partial));
                            }
                        }

                        @Override
                        public void onEvent(int eventType, Bundle params) {}
                    });

                    Intent intent = buildSpeechIntent(language, true);
                    speechRecognizer.startListening(intent);
                    call.resolve(new JSObject().put("mode", "inline"));
                } catch (Exception ex) {
                    sessionFinished = true;
                    cleanupRecognizerOnUiThread();
                    call.reject("Не удалось запустить микрофон. Попробуй снова или напиши текстом.", ex);
                }
            });
            return;
        }

        Intent intent = buildSpeechIntent(language, false);
        intent.putExtra(RecognizerIntent.EXTRA_PROMPT, "Скажи идею игры...");
        if (intent.resolveActivity(getContext().getPackageManager()) != null) {
            startActivityForResult(call, intent, "handleSpeechActivityResult");
        } else {
            call.reject("На телефоне не включён сервис распознавания речи (Google Speech). Включи его в настройках или напиши идею текстом.");
        }
    }

    @ActivityCallback
    private void handleSpeechActivityResult(PluginCall call, ActivityResult result) {
        if (call == null) {
            return;
        }
        String text = "";
        if (result.getResultCode() == Activity.RESULT_OK && result.getData() != null) {
            ArrayList<String> matches = result.getData().getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS);
            if (matches != null && !matches.isEmpty() && matches.get(0) != null) {
                text = matches.get(0).trim();
            }
        }

        if (!text.isEmpty()) {
            notifyListeners("result", new JSObject().put("text", text));
        }
        notifyListeners("end", new JSObject());
        call.resolve(new JSObject().put("mode", "intent").put("text", text));
    }

    @PluginMethod
    public void stop(PluginCall call) {
        Activity activity = getActivity();
        if (activity != null) {
            activity.runOnUiThread(() -> {
                if (speechRecognizer != null) {
                    try {
                        speechRecognizer.stopListening();
                    } catch (Exception ignored) {
                        // Ignore stop errors if already stopped
                    }
                }
                call.resolve();
            });
        } else {
            call.resolve();
        }
    }

    @Override
    protected void handleOnDestroy() {
        Activity activity = getActivity();
        if (activity != null) {
            activity.runOnUiThread(this::cleanupRecognizerOnUiThread);
        } else {
            speechRecognizer = null;
        }
        super.handleOnDestroy();
    }

    private Intent buildSpeechIntent(String language, boolean includePartial) {
        Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
        intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
        intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, language);
        intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, language);
        intent.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 3);
        intent.putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, getContext().getPackageName());
        if (includePartial) {
            intent.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
        }
        return intent;
    }

    private void cleanupRecognizerOnUiThread() {
        if (speechRecognizer != null) {
            try {
                speechRecognizer.cancel();
            } catch (Exception ignored) {}
            try {
                speechRecognizer.destroy();
            } catch (Exception ignored) {}
            speechRecognizer = null;
        }
    }

    private static String extractFirstText(Bundle bundle) {
        if (bundle == null) {
            return "";
        }
        ArrayList<String> matches = bundle.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
        if (matches == null || matches.isEmpty()) {
            return "";
        }
        for (String item : matches) {
            if (item != null && !item.trim().isEmpty()) {
                return item.trim();
            }
        }
        return "";
    }

    private static String mapSpeechErrorMessage(int error) {
        return switch (error) {
            case SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS ->
                "Разреши доступ к микрофону в настройках телефона или напиши идею текстом.";
            case SpeechRecognizer.ERROR_NO_MATCH, SpeechRecognizer.ERROR_SPEECH_TIMEOUT ->
                "Не расслышал фразу. Нажми на микрофон и скажи чуть громче.";
            case SpeechRecognizer.ERROR_NETWORK, SpeechRecognizer.ERROR_NETWORK_TIMEOUT ->
                "Нет связи с сервисом распознавания речи. Проверь интернет или напиши текстом.";
            case SpeechRecognizer.ERROR_AUDIO ->
                "Микрофон занят другим приложением. Попробуй ещё раз.";
            default ->
                "Не удалось распознать голос (код " + error + "). Попробуй снова или напиши текстом.";
        };
    }
}
