package com.kidsgame.generator;

import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.os.Bundle;
import androidx.core.content.pm.PackageInfoCompat;
import com.getcapacitor.BridgeActivity;
import java.io.File;

public class MainActivity extends BridgeActivity {
    private static final String UPGRADE_PREFS = "igrodel_upgrade_prefs";
    private static final String KEY_LAST_VERSION_CODE = "last_version_code";

    @Override
    public void onCreate(Bundle savedInstanceState) {
        boolean upgraded = clearStaleWebViewServiceWorkerOnUpgrade();
        registerPlugin(NativeSpeechPlugin.class);
        registerPlugin(ScreenOrientationPlugin.class);
        super.onCreate(savedInstanceState);
        if (upgraded && this.bridge != null && this.bridge.getWebView() != null) {
            this.bridge.getWebView().clearCache(true);
        }
    }

    private boolean clearStaleWebViewServiceWorkerOnUpgrade() {
        try {
            PackageInfo pkgInfo = getPackageManager().getPackageInfo(getPackageName(), 0);
            long currentVersionCode = PackageInfoCompat.getLongVersionCode(pkgInfo);
            SharedPreferences prefs = getSharedPreferences(UPGRADE_PREFS, MODE_PRIVATE);
            long lastVersionCode = prefs.getLong(KEY_LAST_VERSION_CODE, -1L);
            if (lastVersionCode >= currentVersionCode) {
                return false;
            }
            String dataDir = getApplicationInfo().dataDir;
            String[] stalePaths = new String[] {
                "app_webview/Default/Service Worker",
                "app_webview/Default/Cache",
                "app_webview/Default/Code Cache",
                "app_webview/Service Worker",
                "app_webview/Cache"
            };
            for (String relPath : stalePaths) {
                deleteRecursive(new File(dataDir, relPath));
            }
            prefs.edit().putLong(KEY_LAST_VERSION_CODE, currentVersionCode).apply();
            return true;
        } catch (Exception ignored) {
            return false;
        }
    }

    private static void deleteRecursive(File target) {
        if (target == null || !target.exists()) {
            return;
        }
        if (target.isDirectory()) {
            File[] children = target.listFiles();
            if (children != null) {
                for (File child : children) {
                    deleteRecursive(child);
                }
            }
        }
        target.delete();
    }
}
