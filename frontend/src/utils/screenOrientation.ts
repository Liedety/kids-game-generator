import { Capacitor, registerPlugin } from "@capacitor/core";

interface ScreenOrientationPluginInterface {
  lockLandscape(): Promise<void>;
  lockPortrait(): Promise<void>;
}

const ScreenOrientation = registerPlugin<ScreenOrientationPluginInterface>(
  "ScreenOrientation"
);

export async function lockGameLandscape(): Promise<void> {
  if (Capacitor.isNativePlatform()) {
    try {
      await ScreenOrientation.lockLandscape();
    } catch {
      // Ignore orientation lock failures gracefully
    }
    return;
  }
  try {
    const orientationApi = (
      screen as unknown as { orientation?: { lock?: (mode: string) => Promise<void> } }
    ).orientation;
    await orientationApi?.lock?.("landscape");
  } catch {
    // Ignore desktop / browser orientation lock restrictions
  }
}

export async function lockAppPortrait(): Promise<void> {
  if (Capacitor.isNativePlatform()) {
    try {
      await ScreenOrientation.lockPortrait();
    } catch {
      // Ignore orientation lock failures gracefully
    }
    return;
  }
  try {
    const orientationApi = (
      screen as unknown as {
        orientation?: {
          lock?: (mode: string) => Promise<void>;
          unlock?: () => void;
        };
      }
    ).orientation;
    if (orientationApi?.lock) {
      await orientationApi.lock("portrait").catch(() => {
        orientationApi.unlock?.();
      });
    }
  } catch {
    // Ignore desktop / browser orientation lock restrictions
  }
}
