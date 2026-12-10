# Сборка Android APK (Capacitor)

## Требования
- Node.js 22 LTS (`npm run build` и `npx cap sync android`)
- Java 17+ (`JAVA_HOME`)
- Android SDK (`ANDROID_HOME` / `ANDROID_SDK_ROOT`, Android SDK Platform 35 и Build-Tools)

## 1. Настройка адреса API-сервера
По умолчанию мобильное приложение может обращаться к серверу, заданному:
1. При сборке через переменную окружения `VITE_API_BASE_URL` (например, `https://your-domain.example` или `http://10.0.2.2:3001` для эмулятора Android).
2. Напрямую в приложении во вкладке **Профиль → Адрес сервера API** (сохраняется в `localStorage`).

## 2. Сборка веб-части и синхронизация с Android
Из корня репозитория:
```bash
npm run build
npm run cap:sync --workspace=@kids-game/frontend
```
Либо из директории `frontend/`:
```bash
VITE_API_BASE_URL=https://your-server.example npm run build
npx cap sync android
```

## 3. Сборка Debug APK
```bash
cd frontend/android
./gradlew assembleDebug
```
Готовый APK будет находиться по пути:
`frontend/android/app/build/outputs/apk/debug/app-debug.apk`

## 4. Сборка Release APK
```bash
cd frontend/android
./gradlew assembleRelease
```
Перед публикацией подпишите APK с помощью `apksigner` / конфигурации `signingConfigs` в `frontend/android/app/build.gradle`.
