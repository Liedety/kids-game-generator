# Сборка Android APK (Capacitor)

## Требования
- Node.js 22 LTS (`npm run build` и `npx cap sync android`)
- Java 17–21 (`JAVA_HOME`)
- Android SDK (`ANDROID_HOME` / `ANDROID_SDK_ROOT`, Android SDK Platform 35 и Build-Tools)

## Встроенные нативные модули (`frontend/android/app/src/main/java/com/kidsgame/generator/`)
- **`MainActivity.java`** — при обновлении `versionCode` очищает старые кэши/Service Worker WebView (не затрагивая `localStorage` и сессию пользователя).
- **`NativeSpeechPlugin.java`** — запись AAC `.m4a` через Android `MediaRecorder` и трансляция уровня громкости (`rms`) для анимации микрофона.
- **`ScreenOrientationPlugin.java`** — автоматический переход в горизонтальный иммерсивный режим со скрытием системных панелей (`lockLandscape`) при входе в игру и возврат в строгий портрет (`lockPortrait`) при выходе или переключении на редактирование (базовая ориентация `portrait` задана в `AndroidManifest.xml`).

## 1. Настройка адреса API-сервера
1. Задайте базовый URL бэкенда при сборке через переменную окружения `VITE_API_BASE_URL` (например, `https://your-domain.example` или `http://10.0.2.2:3001` для эмулятора Android).
2. При необходимости адрес можно переопределить в самом приложении: **Профиль → Адрес сервера API** (сохраняется в `localStorage`).

## 2. Сборка веб-бандла для APK (`VITE_DISABLE_PWA=1`)
Важно отключать регистрацию PWA Service Worker при сборке для Capacitor, чтобы обновление APK всегда подтягивало свежий интерфейс:

```bash
npm run build:shared
VITE_DISABLE_PWA=1 VITE_API_BASE_URL=https://your-server.example npm run build --workspace=@kids-game/frontend
npm run cap:sync --workspace=@kids-game/frontend
```

## 3. Сборка Debug APK
Перед очередным релизным тестом увеличивайте `versionCode` и `versionName` в `frontend/android/app/build.gradle` (сохраняя `applicationId "com.kidsgame.generator"`).

```bash
cd frontend/android
./gradlew assembleDebug --no-daemon
```
Готовый APK будет находиться по пути:
`frontend/android/app/build/outputs/apk/debug/app-debug.apk`

## 4. Сборка Release APK
```bash
cd frontend/android
./gradlew assembleRelease --no-daemon
```
Перед публикацией подпишите APK с помощью `apksigner` / `signingConfigs` в `frontend/android/app/build.gradle`.
