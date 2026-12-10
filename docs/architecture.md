# Архитектура решения «Мобильный генератор 2D-игр для детей»

## 1. Системная схема (Mermaid)

```mermaid
flowchart TB
    subgraph Client["Клиент: Mobile-first PWA + Capacitor Android APK (React + Vite + TS)"]
        AuthUI["Вход по нику и QR-перенос (ФТ-1)"]
        CreatorUI["Мастер создания: 3 Scratch-блока + Голос (ФТ-4, Бонус)"]
        Engine2D["Универсальный 2D Canvas-движок (Platformer / TopDown / Arcade)"]
        EditorUI["Экран пробы и ИИ-правок v1 -> v2 (ФТ-3)"]
        CatalogUI["Витрина Roblox-стиля и Профиль / Мои игры (ФТ-5)"]
    end

    Proxy["Caddy (Авто-HTTPS Let's Encrypt) / Nginx"]

    subgraph Backend["Бэкенд: Node.js + Fastify + TypeScript"]
        API["REST API + Auth Middleware + CORS + Rate Limiter"]
        Mod["Модуль модерации: Regex + словарь RU/EN + deepModerateJson (ФТ-6)"]
        Gen["GameGenerator & GameReviser + Математические валидаторы (BFS / прыжки / границы)"]
        VoiceSvc["VoiceService: Whisper STT + извлечение идеи"]
        ThemeLoader["ThemeLoader: динамическая загрузка JSON (ФТ-7)"]
    end

    subgraph Storage["Хранилище и конфиги"]
        DB[("SQLite (WAL): users, sessions, transfer_codes, games, game_likes")]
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
    Gen -->|JSON + timeout + retries| LLM
    VoiceSvc -->|Multipart Audio| STT
    VoiceSvc -->|Parse text| LLM
```

---

## 2. Структура монорепозитория (`npm workspaces`)

```text
kids-game-generator/
├── package.json                          # npm workspaces + allowScripts (better-sqlite3, esbuild)
├── .env.example                          # Пресеты облачного LLM, локальной Ollama и STT
├── docker-compose.yml                    # Локальный и VPS-деплой (+ профиль https с Caddy)
├── Caddyfile                             # Обратный прокси с авто-HTTPS и Permissions-Policy для микрофона
├── config/
│   ├── themes/*.json                     # ФТ-7: space, magic-forest, detectives, pirates
│   └── moderation/banned-words.json      # ФТ-6: внешний словарь запрещённых слов RU/EN
├── shared/src/                           # @kids-game/shared — единый источник истины
│   ├── schemas/                          # sprites.ts, game.ts, theme.ts, api.ts (Zod + TS)
│   └── fixtures/sampleGames.ts           # 3 эталонные игры для сида и тестов движка
├── backend/src/                          # @kids-game/backend — Fastify + SQLite WAL
│   ├── db/                               # schema.sql, client.ts (u_lower, WAL), seed.ts
│   ├── services/                         # auth, themeLoader, moderation, llmClient,
│   │                                     # passabilityValidators, gameGenerator, gameReviser, voice
│   └── routes/                           # health, themes, auth, gamesCatalog, gamesAi, catalog, voice
├── frontend/src/                         # @kids-game/frontend — React + Vite + PWA + Capacitor
│   ├── api/client.ts                     # Типизированный REST-клиент + настраиваемый URL API
│   ├── engine/                           # GameEngine.tsx, SpriteRenderer.ts (30 спрайтов),
│   │                                     # modes/{PlatformerMode,TopDownMode,ArcadeMode}.ts
│   ├── hooks/useVoiceRecorder.ts         # MediaRecorder -> /api/voice/parse-idea + Web Speech fallback
│   ├── features/                         # auth, creator, editor, catalog, profile
│   └── android/                          # Проект Capacitor для Android APK
└── docs/                                 # architecture.md, test-report.md, presentation-outline.md
```

---

## 3. Ключевые архитектурные решения

### 3.1. Единый 2D-контракт и математические валидаторы проходимости
Вместо текстовых анкет все игры описываются строгим discriminated union `GameDefinitionSchema` (`shared/src/schemas/game.ts`) с тремя режимами (`platformer`, `topdown`, `arcade`) и массивом `levels` (`1..3` уровня). ИИ выбирает режим и масштаб автоматически по идее ребёнка.

Перед сохранением в БД `passabilityValidators.ts` гарантирует физическую проходимость сгенерированного/отредактированного уровня:
- **`platformer` (Обби):** проверяет расстояния и перепады высоты между платформами от `spawn` до `goal` и обязательных предметов с учётом гравитации; при слишком широком/высоком разрыве вставляет промежуточную платформу.
- **`topdown` (Бродилка сверху):** очищает клетки под `spawn`, `exit`, `keys`, `bonuses` и `npc`, затем прогоняет поиск пути **BFS** от старта до каждого ключа и выхода; при замурованном проходе пробивает минимальный коридор.
- **`arcade` (Аркада):** ограничивает скорости волн допустимыми пределами и проверяет достижимость `targetScore` за время уровня.

### 3.2. Безопасность, модерация и устойчивость (ФТ-1, ФТ-2, ФТ-6)
- **Вход без PII (`ФТ-1`):** хранение только `nickname` (Unicode case-insensitive), выдача 256-битного сессионного токена (в SQLite сохраняется SHA-256 хэш) и 5-минутные одноразовые коды переноса профиля с ограничением частоты попыток (`5 / 10 мин`).
- **3-точечная модерация (`ФТ-6`):** нормализация текста (NFKC, `ё -> е`, гомоглифы, удаление zero-width символов и разделителей) + проверка на телефоны, email, URL/домены, `@`-хэндлы, мессенджеры (`t.me`, `vk.com`, `wa.me`) и словарь `banned-words.json` выполняется:
  1. При регистрации никнейма.
  2. На входе генерации и ИИ-редактирования (до обращения к LLM).
  3. Рекурсивным обходом `deepModerateJson()` по всем полям игры перед публикацией.
- **Отказоустойчивость (`ФТ-2`, `ФТ-3`):** клиент LLM поддерживает облачные API и локальную Ollama, контролирует таймауты (`AbortSignal.timeout`), делает до `LLM_MAX_RETRIES` ретраев при невалидном JSON/Zod-ошибках; при провале `POST /api/games/:id/revise` старая версия `v1` в SQLite остаётся нетронутой.

### 3.3. REST API
| Группа | Маршрут | Назначение |
| :--- | :--- | :--- |
| **Система и темы** | `GET /api/health`, `GET /api/themes` | Проверка доступности и динамические темы (`config/themes/*.json`) |
| **Auth** | `POST /api/auth/register-nickname`, `GET /api/auth/suggest-nickname`, `GET /api/auth/me`, `POST /api/auth/transfer-code`, `POST /api/auth/redeem-transfer` | Вход без PII и QR/код переноса профиля |
| **Голос** | `POST /api/voice/parse-idea` | Распознавание аудио (Whisper STT) и разбор в `{themeId, hero, goal}` |
| **Игры и ИИ** | `POST /api/games/generate`, `POST /api/games/:id/revise`, `GET /api/games/mine`, `GET /api/games/:id`, `POST /api/games/:id/publish` | Генерация `v1`, ИИ-правка `v1 -> v2`, черновики и публикация с модерацией |
| **Каталог** | `GET /api/catalog`, `POST /api/catalog/:id/play`, `POST /api/catalog/:id/like` | Витрина в духе Roblox (`newest` / `popular` / `top_rated`), запуски и лайки |
