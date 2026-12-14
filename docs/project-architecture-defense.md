# Архитектура проекта «ИгроДел» (для защиты кейса)

Документ описывает бизнес-процесс, многоуровневую архитектуру `Front/Client -> Backend -> API AI`, механизмы отказоустойчивости и требования детской безопасности для проекта «ИгроДел» (мобильный генератор 2D-платформеров для детей 6–13 лет).

---

## 1. Схема бизнес-процесса

Полный пользовательский цикл от входа без персональных данных до публикации и запуска игры другим участником:

```mermaid
flowchart LR
    Start(["Старт приложения (PWA / Android APK)"]) --> Auth["1. Вход Ник + 4-значный PIN (ФТ-1, без ПДн)"]
    Auth --> Idea["2. Ввод идеи: голос (MediaRecorder), кубик или текст"]
    Idea --> ModIn["3. Входная модерация: контакты, ссылки, эмодзи, стоп-слова (ФТ-6)"]
    ModIn -->|Нарушение| ModErr["Понятное сообщение ребёнку, генерация отменена"]
    ModIn -->|Чисто| Gen["4. Генерация 3-актового 2D-платформера (v1) + BFS-проверка"]
    Gen --> Play["5. Проба игры в горизонтальном режиме (3 акта + босс в 3-м акте)"]
    Play --> Revise{"6. Нужны правки?"}
    Revise -->|Да: голос или текст| ModRev["Модерация + ИИ-ревизия (v1 -> v2, при сбое v1 цела)"]
    ModRev --> Play
    Revise -->|Нет| Pub["7. Публикация в общую витрину (deepModerateJson)"]
    Pub --> Catalog["8. Каталог: Популярные / Лучшие / Новые и ремикс (/play/:id)"]
```

---

## 2. Взаимодействие `Front/Client -> Backend -> API AI`

### 2.1. Структурная схема слоёв

```mermaid
flowchart TB
    subgraph Client["Front / Client (PWA + Capacitor Android APK: React + Vite + TS)"]
        UI_Auth["Вход Ник + PIN и переключатель профилей"]
        UI_Create["Экран идеи: микрофон (NativeSpeechPlugin / MediaRecorder), кубик, чипсы"]
        UI_Play["Страница игры (PlayPage): обложка 16:9, ИИ-правка, публикация, ремикс"]
        UI_Engine["2D Canvas Движок: StickerPlatformerStage, physics.ts, vectorRenderer.ts, svgCache.ts, ambientAudio.ts"]
        UI_Native["Capacitor: ScreenOrientationPlugin (портрет <-> ландшафт), CapacitorHttp"]
    end

    subgraph Backend["Backend (Node.js 22 LTS + Fastify + TypeScript + SQLite WAL)"]
        API["REST API (/api/auth/*, /api/themes, /api/voice/parse-idea, /api/games/*, /api/catalog/*)"]
        Guard["Rate Limiter (user + IP) + PIN Brute-Force Guard + 409 VERSION_CONFLICT"]
        ModSvc["3-точечная модерация (moderationService.ts + config/moderation/banned-words.json v2)"]
        VoiceSvc["VoiceService: конвертация .m4a/.webm -> .wav 16kHz mono (ffmpeg)"]
        GenSvc["GameGenerator & GameReviser + BlueprintCoercer"]
        Builder["StickerPlatformerBuilder: 8 биомов, 33 чанка, 5 башен, 5 архетипов боссов (2 фазы)"]
        Validator["StickerPlatformerValidator: параболический BFS (22% детский запас) и авто-ремонт"]
        Sprites["TrendsLoader (26 персонажей) + SvgSpriteGenerator + StickerComposer + SvgSanitizer"]
        Themes["ThemeLoader: config/themes/*.json (hot-reload без переделки приложения)"]
        DB[("SQLite WAL: users, sessions, transfer_codes, games, game_likes, svg_cache")]
    end

    subgraph AI["API AI (OpenRouter / OpenAI-compatible + STT)"]
        LLM["LLM: deepseek/deepseek-v4.1-flash-1017 -> fallback deepseek-v4.1-flash -> openrouter/auto"]
        STT["STT: OpenRouter google/gemini-3.5-flash-lite (словарь мемов) -> 3.1-flash-lite / Whisper / Groq"]
    end

    Client -->|HTTPS / REST + JSON или multipart/base64 аудио| API
    API --> Guard
    API --> ModSvc
    API --> VoiceSvc
    API --> GenSvc
    API --> Themes
    API --> DB
    GenSvc --> Builder
    GenSvc --> Validator
    GenSvc --> Sprites
    VoiceSvc -->|Транскрибация аудио| STT
    VoiceSvc -->|Структурирование идеи| LLM
    GenSvc -->|Таймаут 45s + до 2 ретраев + офлайн-фолбэк| LLM
```

### 2.2. Последовательность генерации и правки игры (`Sequence`)

```mermaid
sequenceDiagram
    actor Child as Ребёнок (Client)
    participant App as Frontend (React + Capacitor)
    participant API as Backend (Fastify)
    participant Mod as Модерация (ФТ-6)
    participant AI as API AI (OpenRouter / STT)
    participant Engine as Builder + BFS Validator
    participant DB as SQLite WAL

    Child->>App: Нажимает микрофон или вводит идею
    App->>API: POST /api/voice/parse-idea (аудио или текст)
    API->>VoiceSvc: ffmpeg .m4a -> .wav (при необходимости)
    VoiceSvc->>AI: Whisper / OpenRouter audio transcription
    AI-->>VoiceSvc: Текст идеи
    API->>Mod: Проверка текста и очистка от ПДн/эмодзи
    API-->>App: { themeId, hero, goal, rawIdea }

    Child->>App: Нажимает «Создать игру»
    App->>API: POST /api/games/generate
    API->>Mod: Входная модерация запроса
    API->>AI: Запрос blueprint (45s timeout, auto-fallback модели)
    alt AI вернул корректный JSON
        AI-->>API: Blueprint
    else Таймаут / 404 / 429 / сбой
        API->>API: Безопасный офлайн-фолбэк или понятная ошибка с retryable=true
    end
    API->>Mod: Проверка выходного текста LLM
    API->>Engine: StickerPlatformerBuilder + Parabolic BFS Validator (22% запас)
    Engine-->>API: Проверенный 3-актовый мир + SVG-спрайты (SvgSanitizer)
    API->>DB: Сохранение игры v1
    API-->>App: 201 Created (v1)

    Child->>App: Играет и просит правку («сделай босса быстрее»)
    App->>API: POST /api/games/:id/revise (expectedVersion: 1)
    API->>Mod: Проверка текста правки
    API->>AI: Генерация дельты/обновлённого blueprint
    API->>Engine: Пересборка + BFS-валидация проходимости
    alt Успешно и нет конфликта версий
        API->>DB: Атомарное обновление v1 -> v2
        API-->>App: 200 OK (v2)
    else Ошибка LLM / валидации / 409 Conflict
        API-->>App: Версия v1 полностью сохранена в БД
    end
```

---

## 3. Описание компонентов и требований кейса

### 3.1. Front / Client (`frontend/`)
- **Назначение:** мобильный интерфейс для ребёнка 6–13 лет с минимальным количеством шагов до первой игры.
- **Экран создания (`CreatePage`):** крупная кнопка микрофона с индикатором уровня звука `rms`, кубик случайных идей, поле ввода и подсказки-чипсы.
- **Игровой движок (`frontend/src/engine/stickerEngine/`):**
  - Единый 3-актовый формат: `run` (бег/препятствия) -> `obby` (башня/паркур) -> `boss` (финальная арена с боссом).
  - Поддержка 8 биомов (с двухслойной мягкой фоновой детализацией), обязательных паркур-секций (`wall-slide` / `wall-jump` с `wall-coyote`, `air-dive`, `dash-jump`), батутов, ускорителей, разводных мостов с рычагами, сундуков и ключей.
  - 5 архетипов боссов с 2 фазами, телеграфами атак, анимацией смерти и автоматическим переходом к окну победы со звёздами.
- **Нативная обёртка (Capacitor Android):** `ScreenOrientationPlugin.java` переключает портретный режим меню в иммерсивный ландшафт на время игры, `NativeSpeechPlugin.java` записывает AAC-аудио без системных диалогов, `CapacitorHttp` обеспечивает работу API на Android.

### 3.2. Backend (`backend/` и `shared/`)
- **Анонимная авторизация (`ФТ-1`):** вход по паре `Ник + 4-значный PIN` без телефона, email и других ПДн; хэширование токенов сессий (SHA-256), защита от перебора PIN, удаление профиля по PIN (`POST /api/auth/delete-account`) и 5-минутные коды переноса профиля между устройствами.
- **Надёжность генерации и правок (`ФТ-2`, `ФТ-3`):**
  - `BlueprintCoercer` исправляет мелкие неточности JSON от LLM.
  - `StickerPlatformerValidator` проверяет параболическую достижимость платформ, ключей и финиша с запасом 22% для ребёнка и при необходимости достраивает безопасные ступени.
  - При редактировании (`v1 -> v2`) действует защита от гонок (`409 VERSION_CONFLICT`), а при любом сбое ИИ исходная версия `v1` не перезаписывается.
- **Детская безопасность (`ФТ-6`):**
  - 3-точечная фильтрация (`moderationService.ts` + `banned-words.json` v2): на входе пользователя, на выходе LLM и глубоким обходом JSON (`deepModerateJson`) перед публикацией.
  - Блокируются телефоны, email (включая кириллицу и гомоглифы), ссылки, `@`-хэндлы, эмодзи, политика, войны, насилие/жестокость, экстремизм, вещества, 18+, травля и обфускация.
  - `svgSanitizer.ts` удаляет `<script>`, обработчики событий и небезопасные ссылки из SVG.
- **Расширяемость и общая витрина (`ФТ-5`, `ФТ-7`):** темы загружаются из `config/themes/*.json`, трендовые персонажи (26 ролей) — из `config/trends/characters.json`, публикация и ремикс доступны другим пользователям по `/play/:id`.

### 3.3. API AI
- **LLM:** OpenAI-совместимый клиент (`llmClient.ts`) работает с OpenRouter / DeepSeek / локальной Ollama. По умолчанию используется `deepseek/deepseek-v4.1-flash-1017` с автоматическим переключением на `deepseek/deepseek-v4.1-flash` и `openrouter/auto` при HTTP `404` или недоступности провайдера.
- **Защита от сбоев:** жёсткий таймаут `45000` мс, до `2` ретраев, лимиты запросов per-user / per-IP и безопасные русскоязычные сообщения об ошибках без утечки сырого JSON API.
- **STT (бонус):** при пустом `STT_API_KEY` основной распознаватель OpenRouter `google/gemini-3.5-flash-lite` (резерв `google/gemini-3.1-flash-lite`) принимает аудио вместе с русским промптом-словарём мемных персонажей, с фолбэком на `/audio/transcriptions` (`openai/whisper-large-v3-turbo` / `nvidia/parakeet-tdt-0.6b-v3`) или Groq Whisper после конвертации `.m4a`/`.webm` в `.wav` через `ffmpeg`.
