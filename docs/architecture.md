# Архитектура решения «ИгроДел» (мобильный генератор 2D-игр для детей)

## 1. Системная схема (Mermaid)

```mermaid
flowchart TB
    subgraph Client["Клиент: Mobile-first PWA + Capacitor Android APK (React + Vite + TS)"]
        AuthUI["Вход Ник + PIN и переключатель профилей (ФТ-1)"]
        CreatorUI["Экран идеи: текст, кубик и 3-уровневый голос (ФТ-4, Бонус)"]
        Engine2D["16-битный Canvas-движок 640x480 (Platformer / Shooter / Puzzle / Free)"]
        EditorUI["Экран пробы и ИИ-правок v1 -> v2 + смена жанра (ФТ-3)"]
        CatalogUI["Витрина Roblox-стиля: Популярные / Лучшие / Новые и /play/:id (ФТ-5)"]
    end

    Proxy["Caddy (Авто-HTTPS Let's Encrypt) / Nginx (95s timeout)"]

    subgraph Backend["Бэкенд: Node.js + Fastify (trustProxy) + TypeScript"]
        API["REST API (23 маршрута) + Auth + User/IP Rate Limiter + PIN Guard"]
        Mod["3-точечная модерация: hasEmoji, гомоглифы, контакты, deepModerateJson (ФТ-6)"]
        Gen["GenreRouter + GenreRegistry + GameGenerator & GameReviser + Builders + Валидаторы (BFS + Bot)"]
        VoiceSvc["VoiceService: Whisper STT + refine-text + parse-idea (disableReasoning)"]
        ThemeLoader["ThemeLoader: hot-reload JSON-тем по сигнатуре (ФТ-7)"]
    end

    subgraph Storage["Хранилище и конфиги"]
        DB[("SQLite (WAL): users (+pin_code), sessions, transfer_codes, games, game_likes")]
        Themes["config/themes/*.json"]
        BanList["config/moderation/banned-words.json"]
    end

    subgraph ExternalAI["Внешний / Локальный ИИ (.env)"]
        LLM["OpenAI-compat LLM (OpenRouter / DeepSeek / Groq / Ollama)"]
        STT["Whisper-compat STT (Groq / OpenAI / локальный Whisper)"]
    end

    Client -->|HTTPS REST + Audio| Proxy
    Proxy --> API
    API --> Mod
    API --> Gen
    API --> VoiceSvc
    API --> ThemeLoader
    API --> DB
    ThemeLoader --> Themes
    Mod --> BanList
    Gen -->|JSON + timeout 45s + retries| LLM
    VoiceSvc -->|Multipart Audio| STT
    VoiceSvc -->|Parse / refine text| LLM
```

---

## 2. Структура монорепозитория (`npm workspaces`)

```text
kids-game-generator/
├── package.json                          # npm workspaces + allowScripts (better-sqlite3, esbuild)
├── .env.example                          # TRUST_PROXY, пресеты облачного LLM, Ollama, STT и HTTPS_PROXY
├── docker-compose.yml                    # Локальный (127.0.0.1) и VPS-деплой (+ профиль https с Caddy)
├── Caddyfile                             # Обратный прокси с авто-HTTPS и Permissions-Policy для микрофона
├── config/
│   ├── themes/*.json                     # ФТ-7: space, magic-forest, detectives, pirates
│   └── moderation/banned-words.json      # ФТ-6: внешний словарь запрещённых слов RU/EN
├── shared/src/                           # @kids-game/shared — единый источник истины
│   ├── schemas/                          # sprites.ts, blueprint.ts, game.ts, shooter.ts, puzzle.ts, free.ts, theme.ts, api.ts
│   ├── free/                             # freeCore.ts (V1+V2 sim), freeLint.ts, freeBot.ts, blueprintDiff.ts
│   ├── utils/                            # emoji.ts (hasEmoji, stripEmojis), puzzleSolver.ts (BFS + deadlock)
│   └── fixtures/sampleGames.ts           # 6 эталонных стартовых игр (по 2 на каждый классический жанр)
├── backend/src/                          # @kids-game/backend — Fastify + SQLite WAL
│   ├── config.ts & app.ts                # Конфиг окружения, TRUST_PROXY, FREE_MODE_ENABLED, CORS и роуты
│   ├── db/                               # schema.sql, client.ts (u_lower, WAL, миграции), gameMapper.ts, seed.ts
│   ├── services/
│   │   ├── genres/                       # types.ts, index.ts, helpers.ts, platformerGenre.ts, shooterGenre.ts, puzzleGenre.ts, freeGenre.ts
│   │   ├── builders/                     # common.ts (clampText), platformerBuilder.ts, shooterBuilder.ts, puzzleBuilder.ts, freeBuilder.ts
│   │   ├── eval/                         # freeEval.ts, runFreeEval.ts (eval:free --mock на 30 идеях)
│   │   ├── genreRouter.ts                # Авто-роутинг 4 жанров (LLM + ключевые слова + FREE_MODE_ENABLED)
│   │   ├── platformerValidator.ts        # BFS-достижимость, дедупликация монет/блоков, clamp goalCoinsRequired
│   │   ├── shooterValidator.ts           # Валидация волн, босса, оружия и текстовых полей
│   │   ├── puzzleValidator.ts            # BFS-проверка комнат (3 <= parMoves <= 40) и детерминированный fallback
│   │   ├── freeValidator.ts & freeArchetypes.ts # BFS + 3-seed headless-бот (<= 150ms/этап) + 7 архетипов
│   │   ├── gameGenerator.ts & gameReviser.ts
│   │   ├── llmClient.ts                  # AbortSignal.timeout + транспортные/семантические ретраи
│   │   ├── moderationService.ts          # 3-точечная модерация + гомоглифы + hasEmoji + deepModerateJson
│   │   ├── themeLoader.ts                # Загрузка и кэширование config/themes/*.json по сигнатуре
│   │   ├── voiceService.ts               # Whisper STT (с ретраями) + parseIdeaFromAudio + refineTranscript
│   │   └── authService.ts                # Ник + PIN, SHA-256 токены сессий, одноразовые коды переноса
│   └── routes/                           # health, themes, auth, gamesCatalog, gamesAi, catalog, voice
└── frontend/src/                         # @kids-game/frontend — React + Vite + PWA + Capacitor
    ├── api/client.ts                     # Типизированный REST-клиент
    ├── hooks/                            # useVoiceRecorder.ts (Android -> Web Speech -> MediaRecorder), childSpeechFix.ts
    ├── engine/                           # PlatformerStage.tsx, platformerCore.ts, shooterCore.ts, puzzleCore.ts, freeStage.ts,
    │                                     # topDownTiles16Bit.ts, gameOverScreen.ts, pixelSprites.ts (29/26/23/8),
    │                                     # pixelParticles16Bit.ts, pixelRenderer16Bit.ts, deathEffects.ts,
    │                                     # storyIntroCard.ts, levelTransition.ts, victoryScreen.ts, retroAudio.ts
    └── features/                         # auth/ (AuthScreen, AuthContext, savedAccounts, TransferQrModal),
                                          # creator/ (CreatorScreen), editor/ (EditorScreen, PlayScreen),
                                          # catalog/ (CatalogScreen, FeedShowcase, PlayPage, GameCard, shareLink),
                                          # profile/ (ProfileScreen), theme/ (ThemeContext)
```

---

## 3. Ключевые архитектурные решения

### 3.1. Единые схемы и 16-битный 2D-движок (`shared/` + `frontend/src/engine/`)
- Все контракты API и структура игры (`GameDefinitionSchema`) описаны в `@kids-game/shared` на Zod.
- На клиенте работает 16-битный Canvas-движок (`640x480`) с четырьмя независимыми симуляциями (`platformerCore.ts`, `shooterCore.ts`, `puzzleCore.ts`, `freeStage.ts` поверх `shared/src/free/freeCore.ts`) и единым слоем спрайтов/эффектов (`pixelSprites.ts`, `topDownTiles16Bit.ts`, `gameOverScreen.ts`, `pixelParticles16Bit.ts`, `pixelRenderer16Bit.ts`).
- `PlatformerStage.tsx` обеспечивает мобильное сенсорное управление (`D-Pad` с гистерезисом осей + кнопки `A`/`B`) и клавиатуру по физическим кодам клавиш (`e.code`).

### 3.2. Безопасность, модерация и контроль ИИ (`backend/src/`)
- **Анонимная аутентификация без ПДн (`ФТ-1`):** при регистрации создаётся профиль с уникальным никнеймом (без учёта регистра, `u_lower`) и опциональным 4-значным PIN (`users.pin_code`); выдаётся 256-битный токен (в таблице `sessions` хранится только SHA-256 хэш). Перенос на второе устройство выполняется через `Ник + PIN` (также в API реализованы 5-минутные одноразовые коды переноса).
- **3-точечная модерация (`ФТ-6`):**
  1. При регистрации/проверке никнейма.
  2. На входе генерации (включая `themeId`), ИИ-редактирования и голосовых маршрутов (`parse-idea`, `refine-text` с проверкой `alternatives`).
  3. На выходе LLM и рекурсивным обходом `deepModerateJson()` перед публикацией.
  Блокируются телефоны (включая слитные `+7`/`8` и 10-значные мобильные номера), email (включая кириллицу и гомоглифы через `CONTACT_LATIN_HOMOGLYPH_MAP`), внешние ссылки, deep-link мессенджеров (`tg://`, `whatsapp://`, `viber://`) и расширенный список доменов, `@`-хэндлы, **эмодзи (`hasEmoji`)** и словарь `config/moderation/banned-words.json`.
- **Отказоустойчивость и защита ИИ (`ФТ-2`, `ФТ-3`):**
  - `LlmClient` контролирует таймаут (`AbortSignal.timeout`, дефолт `45000` мс), выполняет до 2 транспортных ретраев (`400`/`800` мс) при `429`/`5xx`/сетевых ошибках и до `LLM_MAX_RETRIES` семантических ретраев при битом JSON/Zod; `VoiceService.transcribeAudio` также выполняет до 2 ретраев при транзиентных `429`/`5xx`/сетевых сбоях STT.
  - В `gamesAi.ts` перед записью `INSERT` (`generate`) и `UPDATE` (`revise`) обязательно выполняется `GameDefinitionSchema.safeParse`; при провале ревайза или конфликте версий (`409 VERSION_CONFLICT`) предыдущая версия `v1` в SQLite остаётся нетронутой.
  - Режим `free` управляется флагом `FREE_MODE_ENABLED` (`generate`, `revise`, `remix`, `voice/parse-idea`).
  - На маршрутах ИИ и голоса действуют двойные лимиты (per-user и per-IP через `createIpRateLimiter`), а на `POST /api/auth/login-pin` — пер-никовый лимит (5 неудачных попыток за 10 минут).

### 3.3. REST API (23 маршрута)

| Группа | Маршрут | Доступ и лимиты | Назначение |
| :--- | :--- | :--- | :--- |
| **Система и темы** | `GET /api/health` | Открытый | Проверка состояния сервиса |
| | `GET /api/themes` | Открытый | Динамические темы из `config/themes/*.json` |
| **Auth** | `POST /api/auth/register-nickname` | Открытый (`25 / 10m` IP) | Создание профиля по никнейму и опциональному PIN |
| | `GET /api/auth/check-nickname` | Открытый (`60 / 5m` IP) | Проверка доступности и наличия PIN у ника |
| | `POST /api/auth/login-pin` | Открытый (`10 / 10m` IP + `5 / 10m` по нику) | Вход на устройстве по паре `Ник + PIN` |
| | `GET /api/auth/pin`, `PUT /api/auth/pin` | `requireAuth` | Получение и смена 4-значного PIN |
| | `GET /api/auth/suggest-nickname` | Открытый | Генератор детского никнейма |
| | `GET /api/auth/me` | `requireAuth` | Текущий профиль пользователя |
| | `POST /api/auth/transfer-code` | `requireAuth` (`10 / 5m`) | Выпуск одноразового 5-минутного кода переноса |
| | `POST /api/auth/redeem-transfer` | Открытый (`5 / 10m` IP) | Активация кода переноса на новом устройстве |
| **Голос** | `POST /api/voice/parse-idea` | `optionalAuth` (`25 / 5m` user/IP + `50 / 5m` IP) | Whisper STT (с ретраями) + разбор в `{mode, themeId, hero, goal}` |
| | `POST /api/voice/refine-text` | `optionalAuth` (`15 / 5m` user/IP + `30 / 5m` IP) | Очистка и уточнение диктовки `Web Speech API` (модерация `transcript` и `alternatives`) |
| **Игры и ИИ** | `POST /api/games/generate` | `requireAuth` (`30 / 5m` user + `60 / 5m` IP) | Генерация `v1` (4 жанра), авто-матчинг `themeId`, валидация схемы |
| | `POST /api/games/:id/revise` | `requireAuth` (`30 / 5m` user + `60 / 5m` IP) | ИИ-правка `v1 -> v2`, смена жанра, `409 VERSION_CONFLICT` |
| | `GET /api/games/mine` | `requireAuth` | Список черновиков и опубликованных игр автора |
| | `GET /api/games/:id` | `optionalAuth` | Получение игры (черновик — только автору, иначе `published`) |
| | `POST /api/games/:id/publish` | `requireAuth` | Глубокая модерация JSON и публикация в каталог |
| | `POST /api/games/:id/remix` | `requireAuth` (`20 / 5m`) | Копирование опубликованной игры в черновик игрока (учитывает `FREE_MODE_ENABLED`) |
| | `DELETE /api/games/:id` | `requireAuth` | Удаление игры автором |
| **Каталог** | `GET /api/catalog` | `optionalAuth` | Витрина (`sort`, `theme`, `mode`, `q`, пагинация) |
| | `POST /api/catalog/:id/play` | Открытый (`30 / 1m` IP) | Учёт запуска игры |
| | `POST /api/catalog/:id/like` | `requireAuth` | Переключение лайка игры |
