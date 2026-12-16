# «ИгроДел» — мобильный ИИ-генератор 2D-платформеров для детей (6–13 лет)

Прототип платформы, позволяющей ребёнку 6–13 лет пройти полный цикл создания собственной мобильной 2D-игры на телефоне без программирования: **идея (большая кнопка микрофона, кубик случайных идей или текст) -> 3-актовый векторный 2D-платформер (`v1`) -> проба в полноэкранном горизонтальном режиме -> точечная ИИ-правка (`v1 -> v2`) -> публикация в витрину -> запуск и ремикс другим игроком (`/play/:id`)**.

Репозиторий представляет собой воспроизводимый Fullstack TypeScript монорепозиторий (`shared/`, `backend/`, `frontend/`) в формате **Mobile-first PWA** с нативной интеграцией **Android APK (Capacitor)** и конфигурацией продакшн-деплоя через **Docker Compose + Caddy (авто-HTTPS)**.

---

## Скриншоты

<table>
  <tr>
    <td align="center" width="33%">
      <img src="docs/screenshots/01-create.png" alt="Создание игры голосом и идеями" width="220" /><br />
      <sub><b>1. Создание игры</b> (голос, идеи, кубик)</sub>
    </td>
    <td align="center" width="33%">
      <img src="docs/screenshots/02-feed.png" alt="Лента игр" width="220" /><br />
      <sub><b>2. Лента игр</b> и бейджи <code>@Автор</code></sub>
    </td>
    <td align="center" width="33%">
      <img src="docs/screenshots/03-game-poster.png" alt="Страница игры" width="220" /><br />
      <sub><b>3. Страница игры</b> и действия</sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="33%">
      <img src="docs/screenshots/05-profile-shop.png" alt="Профиль, монеты и множитель" width="220" /><br />
      <sub><b>4. Профиль</b>, герои и множитель монет</sub>
    </td>
    <td align="center" width="33%">
      <img src="docs/screenshots/06-access-drawer.png" alt="Профиль и доступ на устройствах" width="220" /><br />
      <sub><b>5. Доступ</b>, код переноса и сессии</sub>
    </td>
    <td align="center" width="33%">
      <img src="docs/screenshots/07-quests-sheet.png" alt="Задания и ранг игрока" width="220" /><br />
      <sub><b>6. Ранги и 3 задания</b> (XP и монеты)</sub>
    </td>
  </tr>
  <tr>
    <td align="center" colspan="3">
      <img src="docs/screenshots/04-gameplay.png" alt="Горизонтальный геймплей" width="320" /><br />
      <sub><b>7. Игровой процесс</b> (авто-ландшафт)</sub>
    </td>
  </tr>
</table>

---

## Ключевые возможности

- **Векторный 2D-движок (`frontend/src/engine/stickerEngine/`):**
  - Единый 3-актовый формат 2D-платформера (`StickerPlatformerStage.tsx`, `physics.ts`, `vectorRenderer.ts`, `svgCache.ts`) и отдельная портретная **Страница игры** (`PlayPage.tsx`: полноэкранный постер 16:9, оранжевая кнопка «Играть», действия `Изменить` / `Выложить` / `Удалить` / `Лайк` / `Ремикс`).
  - **Студийный мобильный UI (`Palette C Studio`):** постерная лента каталога с поиском по названию (`CatalogScreen.tsx`, `FeedShowcase.tsx`), верхний плавающий мини-тост вместо красных блоков ошибок, единый студийный редактор (`3А`) с мини-превью игры, полка игр в профиле (`4Г`), настройки темы (`Светлая` / `Тёмная`) и **6 разнообразных процедурных сцен для обложек** с биомными SVG-фонами (`LiveCover.tsx`).
  - **8 биомов** (с многослойной фоновой детализацией), **33 модульных чанка**, **5 макро-профилей высот**, **5 архитектур башен** (включая разводной мост и стены для паркура), **геймплейные твисты** (`floor_is_lava`, `dark_lantern`, `low_gravity`, `speed_chase`, `ice_slip`, `trampoline_chaos`, `boss_rush`, падающие метеоры) и **чистая плоская арена финала с 5 архетипами ИИ босса** (2 фазы, телеграфы атак, сбалансированный темп боя, анимация смерти и автопобеда без лишних препятствий).
  - **Разнообразие движений и интерактивная механика:** универсальный двойной прыжок, **скольжение и отскок от стен (wall-slide / wall-jump с wall-coyote)**, **воздушный удар вниз (air-dive / ground-pound)** с разбиванием ящиков и супер-батутом, **рывок-прыжок (dash-jump)**, усиленный прыжок на турбо, `?`-блоки (`coins`, `heart`, `shield`), батуты (`bounce`), ускорители (`boost`), потоки `updraft`, обязательные разводные мосты с кнопками, секретные сундуки, ключи + запертый финиш, реплики героя (`storyBubble`) и процедурный **фоновый эмбиент** (`ambientAudio.ts`, 8 профилей).
  - **Удобное управление на телефоне и старт:** анимированный экран сборки мира (`GameLoadingScreen.tsx`), плавный переход шторкой (`PixelWipe`), крупный полупрозрачный джойстик слева, увеличенные кнопки прыжка и способности (по диагонали сверху-слева от прыжка), компактная пауза из 4 кнопок и **6 перегенерированных стартовых игр**.
- **Гибридная система героев, трендов и SVG-графики:**
  - **26 трендовых персонажей** в `config/trends/characters.json` (включая популярные мемы, игры и животных) с поддержкой **мульти-ролей** (`hero`, `goal`, `enemy`) прямо из детского запроса.
  - **41 готовый векторный спрайт SVG** в `shared/src/utils/stickerFallbacks.ts` с чёткой тёмной обводкой без единого эмодзи.
  - Модульный конструктор персонажей (`shared/src/utils/stickerComposer.ts`), генератор/подборщик SVG (`svgSpriteGenerator.ts`) и строгий **SVG-санитайзер** (`shared/src/utils/svgSanitizer.ts`, проверка в `svgSanitizer.test.ts`).
- **Математическая гарантия проходимости (`stickerPlatformerValidator.ts`):**
  - Параболический **BFS-валидатор** с детским запасом безопасности **22%** моделирует прыжки, батуты, бусты и потоки `updraft`, проверяет достижимость всех ключей и финальной цели и автоматически достраивает/чинит непроходимые разрывы (`stickerPlatformerBuilder.ts`).
- **Мобильный UX и нативный Android (Capacitor):**
  - **Жёсткий портрет в меню + авто-ландшафт в игре:** в `AndroidManifest.xml` приложение зафиксировано вертикально для экранов создания, каталога, профиля и редактирования; при переходе в игру плагин `ScreenOrientationPlugin.java` автоматически переводит экран в горизонтальный иммерсивный режим со скрытием системных панелей, а при выходе возвращает в портрет.
  - **Голосовой ввод для детей без привязки к клавиатуре:** нативная запись AAC `.m4a` через Android `MediaRecorder` (`NativeSpeechPlugin.java` + индикатор уровня звука `rms`), аудио-первый `MediaRecorder` в браузере и подсветка кнопки отправки после распознавания. При пустом `STT_API_KEY` бэкенд автоматически использует OpenRouter мультимодальное распознавание (`google/gemini-3.5-flash-lite` -> `google/gemini-3.1-flash-lite` со словарём русских мемных героев) и резервный `POST /audio/transcriptions` (`openai/whisper-large-v3-turbo` / `nvidia/parakeet-tdt-0.6b-v3`) с конвертацией `.m4a -> .wav` через `ffmpeg`.
- **Точечное ИИ-редактирование (`v1 -> v2`):**
  - После тестовой игры можно голосом или текстом попросить правку (`POST /api/games/:id/revise`): валидация схемой и проходимостью выполняется до записи в SQLite, действует защита от гонок (`409 VERSION_CONFLICT`), а при сбое или таймауте ИИ версия `v1` сохраняется полностью.
- **Анонимный вход `Ник + PIN`, магазин героев и публичные профили (`ФТ-1`, `ФТ-6`, `ФТ-7`):**
  - 2-шаговый вход по никнейму и 4-значному PIN без телефона, email и ПДн; SHA-256 хэширование токенов, запрет тривиальных PIN (`0000`, `1111`, `1234` и др.) и локальный переключатель профилей в шторке «Профиль и доступ» (`Игроки | Доступ`).
  - **Защита мульти-устройства и перенос:** удалённый вход по нику и PIN отключён по умолчанию (`allow_pin_login = 0`, настраивается тумблером во вкладке «Доступ»); перенос профиля на второе устройство выполняется по одноразовому 8-символьному коду на 5 минут (`/api/auth/transfer-code`, `/api/auth/redeem-transfer`, вкладка «Есть код» на экране входа), есть кнопка отзыва всех чужих сессий (`POST /api/auth/logout-others`) и удаление профиля по 4-значному PIN (`POST /api/auth/delete-account`).
  - **Монеты, магазин 13 героев, пассивный множитель и геймификация (`XP`, ранги, задания):** прохождение публичных игр в Ленте приносит монеты и `XP` (`POST /api/catalog/:id/complete`); в профиле открываются герои за `50..500` монет (включая `Verity`) с пассивным множителем награды от `x1` до `x2`, работает полоска ранга (6 званий от «Новичка» до «Легенды» с бонусом монет за уровень) и шторка из 3 активных заданий (`GET /api/progression`, `POST /api/progression/claim`), а нажатие на `@Ник` открывает публичный профиль игрока (`/player/:nickname`).
  - **Многослойная детская цензура и анти-инъекция (`moderationService.ts` + `aiModerationService.ts`):** детерминированный фильтр (`config/moderation/banned-words.json` v2 + регулярки для промпт-инъекций и замаскированного сленга) дополнен семантическим ИИ-судьёй (`fail-closed`) на входе, выходе и при публикации. Блокируются телефоны, email (включая кириллицу и гомоглифы), ссылки, `@`-хэндлы, **эмодзи (`hasEmoji`)**, завуалированные эвфемизмы (вещества, курение, алкоголь), 18+, жестокость, политика, травля/самоповреждение и попытки обхода инструкций (`<USER_PAYLOAD>` / `<UNTRUSTED_USER_IDEA>`).
  - Темы (`config/themes/*.json`) и тренды (`config/trends/characters.json`) загружаются без переделки приложения.

---

## Быстрый старт (локальный запуск)

### Требования
- **Node.js 22 LTS** и **npm 10+** (в проекте настроен `allowScripts` для `better-sqlite3` и `esbuild`).
- **ffmpeg** (опционально — требуется для автоматического OpenRouter multimodal STT fallback при записи `.m4a`/`.webm` без отдельного Whisper-ключа).

### 1. Установка, сборка и запуск
```bash
cp .env.example .env
npm install
npm run build
npm run dev
```
После запуска:
- **Фронтенд (PWA):** `http://localhost:5173` (проксирует `/api/*` на бэкенд).
- **Бэкенд (API):** `http://localhost:3001` (`GET /api/health` -> `200 OK`).

### 2. Запуск автотестов
```bash
npm test --workspace=@kids-game/shared
cd backend && npx vitest run --no-file-parallelism
cd .. && npm test --workspace=@kids-game/frontend
```
Актуальное покрытие всех трёх пакетов:
- `@kids-game/shared`: **26 / 26** тестов (3 файла)
- `@kids-game/backend`: **129 / 129** тестов (10 файлов)
- `@kids-game/frontend`: **65 / 65** тестов (6 файлов)
- **Итого:** **220 / 220 юнит-/интеграционных тестов** в **19** тестовых файлах + автопроверка генерации (`npx tsx backend/src/eval/runGeneratorEval.ts`).

---

## Архитектура проекта (`Front / Client -> Backend -> API AI`)

```text
[Front / Client: React + Vite PWA + Capacitor Android APK]
   |-- REST + Audio (.m4a/.webm) + Bearer token
   v
[Backend: Node.js 22 + Fastify + TypeScript + SQLite WAL]
   |-- Auth (Ник+PIN, delete-account) + 3-точечная детская модерация + Rate Limit
   |-- VoiceService (ffmpeg 16kHz wav) -----> [API AI STT: OpenRouter Gemini 3.5 Flash-Lite / Whisper]
   |-- GameGenerator / GameReviser ---------> [API AI LLM: OpenRouter DeepSeek v4.1 Flash -> fallback]
   '-- StickerPlatformerBuilder + Parabolic BFS Validator (22% запас) + SvgSanitizer -> SQLite WAL
```

Подробная схема бизнес-процесса и Sequence-диаграмма приведены в [docs/project-architecture-defense.md](docs/project-architecture-defense.md).

---

## Настройка ИИ-генератора и голосового ввода (`.env`)

Все параметры задаются в `.env` (образец — в [.env.example](.env.example)).

### Вариант A: Облачный OpenAI-совместимый API (OpenRouter / DeepSeek / Groq)
```env
TRUST_PROXY=true
LLM_BASE_URL=https://openrouter.ai/api/v1
LLM_API_KEY=replace_with_your_api_key
LLM_MODEL=deepseek/deepseek-v4.1-flash-1017
LLM_TIMEOUT_MS=45000
LLM_MAX_RETRIES=2
```
При необходимости исходящего прокси можно задать `HTTPS_PROXY`, `NO_PROXY` и `NODE_USE_ENV_PROXY=1`.

### Вариант B: Локальная модель Ollama
```env
LLM_BASE_URL=http://localhost:11434/v1
LLM_API_KEY=ollama
LLM_MODEL=qwen2.5:7b-instruct
LLM_TIMEOUT_MS=45000
LLM_MAX_RETRIES=2
```
*В Docker Compose контейнер бэкенда обращается к Ollama на хосте по адресу `http://host.docker.internal:11434/v1`.*

### Настройка распознавания речи (Whisper STT / OpenRouter Audio Fallback)
```env
STT_BASE_URL=https://api.groq.com/openai/v1
STT_API_KEY=replace_with_your_stt_api_key
STT_MODEL=whisper-large-v3-turbo
STT_OPENROUTER_MODEL=openai/whisper-large-v3-turbo
STT_TIMEOUT_MS=20000
```
Если `STT_API_KEY` оставить пустым при заполненном `LLM_API_KEY` (например, OpenRouter) и установленном в системе `ffmpeg`, сервер автоматически конвертирует присланный аудиофайл (`.m4a`/`.webm`) в 16 кГц моно `.wav` и распознаёт речь через мультимодальный `input_audio` запрос к LLM без необходимости поднимать отдельный Whisper-сервер.

### Воспроизведение сбоя LLM для теста (ФТ-2)
Задайте в `.env` `ALLOW_TEST_HEADERS=true` — тогда запрос `POST /api/games/generate` или `POST /api/games/:id/revise` с заголовком `x-simulate-llm-error: timeout` (или `invalid_json` / `network`) детерминированно вернёт ошибку с `retryable: true` и сохранит версию `v1`.

---

## Запуск через Docker Compose и деплой на VPS с HTTPS

HTTPS необходим для установки PWA и работы микрофона (`MediaRecorder`) в браузере на мобильных устройствах.

```bash
cp .env.example .env
mkdir -p data && chown 1000:1000 data
docker compose up --build -d
```
- Веб-приложение (Nginx + проксирование `/api/*`): `http://127.0.0.1:8080`
- Бэкенд API: `http://127.0.0.1:3001` (привязано к `127.0.0.1`, включён `TRUST_PROXY=true`)

Для продакшн-деплоя с автоматическим HTTPS через Caddy:
```bash
APP_DOMAIN=games.example.com CORS_ORIGINS=https://games.example.com,capacitor://localhost,https://localhost docker compose --profile https up -d --build
```

---

## Расширение тем и трендовых персонажей без переделки приложения (`ФТ-7`)

1. **Темы (`config/themes/*.json`):** добавление JSON-файла в `config/themes/` автоматически подхватывается `themeLoader.ts` (hot-reload по сигнатуре файлов), появляется в `GET /api/themes`, фильтрах каталога и авто-матчинге `themeId`. Использование эмодзи запрещено схемой `ThemeConfigSchema`.
2. **Тренды и популярные герои (`config/trends/characters.json`):** добавление персонажа с полями `id`, `aliases`, `displayName`, `cartoonSafeBrief`, `suggestedAbility`, `suggestedBiome`, `exactPresetId` / `fallbackHeroId` автоматически подхватывается `trendsLoader.ts` для распознавания популярных героев из голосовых и текстовых запросов детей.

---

## Сборка Android APK (Capacitor)

Подробная инструкция приведена в [frontend/ANDROID_BUILD.md](frontend/ANDROID_BUILD.md). Для нативного APK обязательно собирать фронтенд с `VITE_DISABLE_PWA=1` (чтобы WebView не кэшировал старый бандл через Service Worker):

```bash
npm run build:shared
VITE_DISABLE_PWA=1 VITE_API_BASE_URL=https://games.example.com npm run build --workspace=@kids-game/frontend
npm run cap:sync --workspace=@kids-game/frontend
cd frontend/android && ./gradlew assembleDebug
```

---

## Документация

- [Архитектура проекта для защиты (бизнес-процесс + Front/Client -> Backend -> API AI)](docs/project-architecture-defense.md)
- [Схема архитектуры и описание модулей](docs/architecture.md)
- [Результаты автотестов и проверок](docs/test-report.md)
- [Каркас презентации (5 слайдов)](docs/presentation-outline.md)
- [Отчёт о финальных изменениях](docs/final-changes-report.md)
- [Инструкция сборки Android APK](frontend/ANDROID_BUILD.md)
