package com.kidsgame.generator;

import android.Manifest;
import android.media.MediaRecorder;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.util.Base64;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;

@CapacitorPlugin(
    name = "NativeSpeech",
    permissions = {
        @Permission(strings = { Manifest.permission.RECORD_AUDIO }, alias = "microphone")
    }
)
public class NativeSpeechPlugin extends Plugin {

    private static final long RMS_INTERVAL_MS = 70L;
    private static final long MAX_RECORD_MS = 20_000L;

    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private MediaRecorder mediaRecorder;
    private File outputFile;
    private boolean recording = false;
    private long startTimeMs = 0L;

    private final Runnable rmsRunnable = new Runnable() {
        @Override
        public void run() {
            if (!recording || mediaRecorder == null) {
                return;
            }
            try {
                int maxAmp = mediaRecorder.getMaxAmplitude();
                float norm = Math.min(1f, Math.max(0.05f, maxAmp / 12000f));
                notifyListeners("rms", new JSObject().put("level", norm));
            } catch (Exception ignored) {
                // Ignore amplitude read errors
            }
            mainHandler.postDelayed(this, RMS_INTERVAL_MS);
        }
    };

    private final Runnable autoStopRunnable = new Runnable() {
        @Override
        public void run() {
            if (recording) {
                finishRecordingAndEmit(null);
            }
        }
    };

    @PluginMethod
    public void start(PluginCall call) {
        if (getPermissionState("microphone") != PermissionState.GRANTED) {
            requestPermissionForAlias("microphone", call, "micPermsCallback");
            return;
        }
        beginAudioCapture(call);
    }

    @PermissionCallback
    private void micPermsCallback(PluginCall call) {
        if (getPermissionState("microphone") == PermissionState.GRANTED) {
            beginAudioCapture(call);
        } else {
            call.reject("Включи доступ к микрофону, чтобы говорить голосом.");
        }
    }

    private synchronized void beginAudioCapture(PluginCall call) {
        try {
            cleanupRecorder();

            File cacheDir = getContext().getCacheDir();
            outputFile = new File(cacheDir, "voice_idea.m4a");
            if (outputFile.exists()) {
                outputFile.delete();
            }

            MediaRecorder recorder =
                Build.VERSION.SDK_INT >= Build.VERSION_CODES.S
                    ? new MediaRecorder(getContext())
                    : new MediaRecorder();

            recorder.setAudioSource(MediaRecorder.AudioSource.MIC);
            recorder.setOutputFormat(MediaRecorder.OutputFormat.MPEG_4);
            recorder.setAudioEncoder(MediaRecorder.AudioEncoder.AAC);
            recorder.setAudioChannels(1);
            recorder.setAudioSamplingRate(16000);
            recorder.setAudioEncodingBitRate(24000);
            recorder.setOutputFile(outputFile.getAbsolutePath());
            recorder.prepare();
            recorder.start();

            mediaRecorder = recorder;
            recording = true;
            startTimeMs = System.currentTimeMillis();

            mainHandler.postDelayed(rmsRunnable, RMS_INTERVAL_MS);
            mainHandler.postDelayed(autoStopRunnable, MAX_RECORD_MS);

            call.resolve(new JSObject().put("mode", "audio"));
        } catch (Exception ex) {
            cleanupRecorder();
            call.reject("Не получилось включить микрофон. Нажми ещё раз.", ex);
        }
    }

    @PluginMethod
    public void stop(PluginCall call) {
        finishRecordingAndEmit(call);
    }

    private synchronized void finishRecordingAndEmit(PluginCall call) {
        mainHandler.removeCallbacks(rmsRunnable);
        mainHandler.removeCallbacks(autoStopRunnable);

        if (!recording || mediaRecorder == null) {
            cleanupRecorder();
            notifyListeners("end", new JSObject());
            if (call != null) {
                call.resolve();
            }
            return;
        }

        recording = false;
        long elapsedMs = System.currentTimeMillis() - startTimeMs;

        try {
            mediaRecorder.stop();
        } catch (Exception ignored) {
            // Short taps can throw on stop(); handled cleanly below
        }
        try {
            mediaRecorder.reset();
        } catch (Exception ignored) {}
        try {
            mediaRecorder.release();
        } catch (Exception ignored) {}
        mediaRecorder = null;

        byte[] audioBytes = readFileBytes(outputFile);
        if (outputFile != null && outputFile.exists()) {
            outputFile.delete();
        }
        outputFile = null;

        if (elapsedMs < 300L || audioBytes == null || audioBytes.length < 400) {
            JSObject errPayload = new JSObject();
            errPayload.put("code", "EMPTY");
            errPayload.put("message", "Нажми на микрофон и скажи идею громче.");
            notifyListeners("error", errPayload);
            notifyListeners("end", new JSObject());
            if (call != null) {
                call.resolve();
            }
            return;
        }

        String base64 = Base64.encodeToString(audioBytes, Base64.NO_WRAP);
        JSObject audioPayload = new JSObject();
        audioPayload.put("audioBase64", base64);
        audioPayload.put("filename", "idea.m4a");
        audioPayload.put("mimeType", "audio/mp4");
        notifyListeners("audio", audioPayload);
        notifyListeners("end", new JSObject());

        if (call != null) {
            call.resolve();
        }
    }

    private static byte[] readFileBytes(File file) {
        if (file == null || !file.exists()) {
            return null;
        }
        try (FileInputStream fis = new FileInputStream(file);
             ByteArrayOutputStream bos = new ByteArrayOutputStream()) {
            byte[] buf = new byte[8192];
            int n;
            while ((n = fis.read(buf)) > 0) {
                bos.write(buf, 0, n);
            }
            return bos.toByteArray();
        } catch (Exception ignored) {
            return null;
        }
    }

    private synchronized void cleanupRecorder() {
        recording = false;
        mainHandler.removeCallbacks(rmsRunnable);
        mainHandler.removeCallbacks(autoStopRunnable);
        if (mediaRecorder != null) {
            try {
                mediaRecorder.reset();
            } catch (Exception ignored) {}
            try {
                mediaRecorder.release();
            } catch (Exception ignored) {}
            mediaRecorder = null;
        }
        if (outputFile != null && outputFile.exists()) {
            outputFile.delete();
            outputFile = null;
        }
    }

    @Override
    protected void handleOnDestroy() {
        cleanupRecorder();
        super.handleOnDestroy();
    }
}
