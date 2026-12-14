# Архитектура решения «ИгроДел»

## 1. Системная схема (Mermaid)

```mermaid
flowchart TB
    subgraph Client["Клиент: PWA + Capacitor Android APK (React + Vite + TS)"]
        AuthUI["Вход Ник + PIN и переключатель профилей (ФТ-1)"]
        CreatorUI["Экран идеи: крупный микрофон (MediaRecorder AAC), кубик и текст"]
        WipeUI["Плавный переход PixelWipe + ScreenOrientationPlugin (портрет <-> ландшафт)"]
        StickerEngine["Векторный 2D-движок (Canvas, 8 биомов, 41 SVG-спрайт, физика + джойстик)"]
        EditorUI["Редактор и ИИ-правки v1 -> v2 (ФТ-3) + удаление игр"]
        CatalogUI["Витрина: Популярные / Лучшие / Новые, ремикс и /play/:id (ФТ-5)"]
    end

    Proxy["Caddy (Авто-HTTPS Let's Encrypt) / Nginx (95s timeout)"]

    subgraph Backend["Бэкенд: Node.js + Fastify + TypeScript"]
        API["REST API + CapacitorHttp-совместимые парсеры + Rate Limiter + PIN Guard"]
        Mod["3-точечная модерация: hasEmoji, гомоглифы, контакты, deepModerateJson (ФТ-6)"]
        Gen["GameGenerator & GameReviser + StickerPlatformerBuilder + Parabolic BFS Validator"]
        Sprites["TrendsLoader (26 персонажей) + SvgSpriteGenerator + StickerComposer + SvgSanitizer"]
        VoiceSvc["VoiceService: Whisper STT или OpenRouter multimodal input_audio (ffmpeg -> wav)"]
        ThemeLoader["ThemeLoader: hot-reload config/themes/*.json (ФТ-7)"]
    end

    subgraph Storage["Хранилище и конфиги"]
        DB[("SQLite (WAL): users (+pin_code), sessions, transfer_codes, games, game_likes")]
        Themes["config/themes/*.json"]
        Trends["config/trends/characters.json"]
        BanList["config/moderation/banned-words.json"]
    end

    subgraph ExternalAI["Внешний / Локальный ИИ (.env)"]
        LLM["OpenAI-compat LLM (OpenRouter / DeepSeek / Ollama)"]
        STT["Whisper STT или OpenRouter multimodal Audio API"]
    end

    Client -->|HTTPS REST + JSON/Audio| Proxy
    Proxy --> API
    API --> Mod
    API --> Gen
    API --> VoiceSvc
    API --> ThemeLoader
    API --> DB
    Gen --> Sprites
    Sprites --> Trends
    ThemeLoader --> Themes
    Mod --> BanList
    Gen -->|JSON + timeout 45s + retries| LLM
    VoiceSvc -->|Whisper / WAV input_audio| STT
    VoiceSvc -->|Parse / refine text| LLM
```

---

## 2. Структура монорепозитория (`npm workspaces`)

```text
kids-game-generator/
├── package.json                          # npm workspaces + allowScripts (better-sqlite3, esbuild)
├── .env.example                          # LLM, STT / OpenRouter audio fallback, proxy, CORS
├── docker-compose.yml                    # Локальный (127.0.0.1) и VPS-деплой (+ профиль https с Caddy)
├── Caddyfile                             # Обратный прокси с авто-HTTPS и Permissions-Policy для микрофона
├── config/
│   ├── themes/*.json                     # ФТ-7: space, magic-forest, detectives, pirates
│   ├── trends/characters.json            # 26 трендовых героев с aliases, keywords и пресетами
│   └── moderation/banned-words.json      # ФТ-6: внешний словарь запрещённых слов RU/EN
├── shared/src/                           # @kids-game/shared — общие Zod-схемы и графика
│   ├── schemas/                          # stickerPlatformer.ts, game.ts, api.ts, theme.ts, blueprint.ts, sprites.ts
│   ├── utils/                            # stickerFallbacks.ts (41 SVG), stickerComposer.ts, svgSanitizer.ts, emoji.ts
│   └── fixtures/sampleGames.ts           # 6 стартовых игр для каталога
├── backend/src/                          # @kids-game/backend — Fastify + SQLite WAL
│   ├── config.ts & app.ts                # Конфиг, CORS, multipart, парсеры пустых тел CapacitorHttp
│   ├── db/                               # schema.sql, client.ts (u_lower, WAL), gameMapper.ts, seed.ts
│   ├── services/
│   │   ├── stickerPlatformerBuilder.ts   # Генератор 3-актовых уровней, игрушек, ключей и босса
│   │   ├── stickerPlatformerValidator.ts # Параболический BFS-валидатор проходимости (22% запас) и авто-ремонт
│   │   ├── svgSpriteGenerator.ts         # Гибридный подбор/генерация векторных SVG с кэшем и санитайзером
│   │   ├── trendsLoader.ts               # Поиск мульти-ролей (hero / goal / enemy) по config/trends/characters.json
│   │   ├── gameGenerator.ts & gameReviser.ts
│   │   ├── genreRouter.ts                # Нормализация и маршрутизация детских идей в платформер
│   │   ├── llmClient.ts                  # AbortSignal.timeout + транспортные/семантические ретраи
│   │   ├── moderationService.ts          # 3-точечная модерация + гомоглифы + hasEmoji + deepModerateJson
│   │   ├── themeLoader.ts                # Hot-reload тем по сигнатуре директории
│   │   ├── voiceService.ts               # Whisper STT + OpenRouter input_audio fallback (ffmpeg) + parse/refine
│   │   └── authService.ts                # Ник + PIN, SHA-256 токены сессий, коды переноса
│   └── routes/                           # health, themes, auth, gamesCatalog, gamesAi, catalog, voice
└── frontend/                             # @kids-game/frontend — React + Vite + PWA + Capacitor
    ├── android/app/src/main/java/com/kidsgame/generator/
    │   ├── MainActivity.java             # Очистка WebView SW-кэша при смене versionCode + регистрация плагинов
    │   ├── NativeSpeechPlugin.java       # Запись AAC .m4a (MediaRecorder) + live rms уровень звука
    │   └── ScreenOrientationPlugin.java  # Авто-ландшафт в игре + системные панели / строгий портрет в меню
    └── src/
        ├── api/client.ts                 # Типизированный REST-клиент (с телом для CapacitorHttp DELETE/POST)
        ├── utils/screenOrientation.ts    # Мост для ScreenOrientation (Capacitor / Web Screen Orientation API)
        ├── hooks/                        # useVoiceRecorder.ts (Native MediaRecorder -> Web Speech -> Web Audio)
        ├── components/                   # AppLayout, PixelWipe, PixelHero, LiveCover, ConfirmDeleteModal, BottomNav
        ├── engine/stickerEngine/         # StickerPlatformerStage.tsx, physics.ts, vectorRenderer.ts, svgCache.ts
        └── features/                     # auth/, creator/, editor/, catalog/, profile/, theme/
```

---

## 3. Ключевые архитектурные решения

### 3.1. Единый формат 2D-платформера, SVG-графика и параболический BFS-валидатор
- Все игры работают в едином 3-актовом формате `StickerPlatformerDefinition` (`shared/src/schemas/stickerPlatformer.ts`), рендерятся векторным Canvas-движком (`vectorRenderer.ts`) с кэшем SVG-спрайтов (`svgCache.ts`) и физикой (`physics.ts`).
- Для нестандартных детских запросов («Тун-Тун Сахур спасает Балерину Капучино» и т. п.) `trendsLoader.ts` извлекает сразу несколько ролей (`hero`, `goal`, `enemy`) из 26 описаний в `config/trends/characters.json`, опирается на 41 готовый векторный спрайт (`stickerFallbacks.ts`) или собирает нового персонажа через модульный конструктор (`stickerComposer.ts`) с обязательной очисткой через `svgSanitizer.ts`.
- `stickerPlatformerValidator.ts` перед сохранением игры строит граф достижимости платформ по реальной параболе прыжка с детским запасом 22%, учитывает батуты (`bounce`), бусты (`boost`) и потоки (`updraft`), гарантирует достижимость ключей и финальной цели и при необходимости автоматически вставляет промежуточные платформы-ступеньки.

### 3.2. Нативный Android UX, ориентация экрана и голос без клавиатуры
- В `AndroidManifest.xml` приложение запускается и работает строго в портрете (включая портретную страницу игры `PlayPage` и экран редактирования `EditorScreen`). При запуске самой игры кнопкой «Играть» вызывается `lockGameLandscape()` (`ScreenOrientationPlugin.java` ставит `SCREEN_ORIENTATION_SENSOR_LANDSCAPE` и скрывает системные панели), а при выходе из полноэкранной игры — `lockAppPortrait()`.
- Плавный переход после генерации обеспечивается шторкой `PixelWipe` с флагом `kg_wipe_in` в `sessionStorage`: шторка закрывает портретный экран создания, удерживается на время переключения в ландшафт и первой отрисовки Canvas, а затем мягко поднимается.
- Голосовой ввод на Android использует нативный `MediaRecorder` (`NativeSpeechPlugin.java` -> AAC `.m4a` base64), так как системный `SpeechRecognizer` на ряде оболочек (MIUI/HyperOS) нестабильно падает с `ERROR_CLIENT (код 5)`. При пустом `STT_API_KEY` на сервере срабатывает автоматический fallback: `ffmpeg` перекодирует `.m4a` в `.wav`, а OpenRouter мультимодальная модель транскрибирует `input_audio` с последующим разбором идеи.
- На уровне Fastify (`backend/src/app.ts`) зарегистрированы парсеры пустых тел для `application/json`, `text/plain` и `application/x-www-form-urlencoded`, что полностью устраняет ошибку `415 Unsupported Media Type` от Android `CapacitorHttp` при удалении игры.

### 3.3. Безопасность, модерация и защита версий (`backend/src/`)
- **Анонимный вход `Ник + PIN` (`ФТ-1`):** хранятся только ник (`u_lower`), 4-значный PIN и SHA-256 хэши 256-битных токенов. Действует блокировка перебора PIN (5 ошибок на ник за 10 минут).
- **3-точечная модерация (`ФТ-6`):** блокируются телефоны, email (включая гомоглифы и кириллицу), внешние ссылки, `@`-хэндлы, **эмодзи (`hasEmoji`)** и словарь `banned-words.json` на регистрации, входе AI/voice, выходе LLM и перед публикацией (`deepModerateJson`).
- **Защита `v1` при правках (`ФТ-2`, `ФТ-3`):** `LlmClient` применяет `AbortSignal.timeout`, транспортные/семантические ретраи и per-user + per-IP лимиты; до записи новой версии в SQLite проверяются Zod-схема, модерация и проходимость, а гонки версий отсекаются с `409 VERSION_CONFLICT`.
