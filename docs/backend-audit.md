# Аудит бэкенда и план подготовки к следующему жанру

- **Ветка:** `feat/genre-shooter`
- **Область:** `backend/src/` и `shared/src/`
- **Цель:** устранить текущие баги и подготовить архитектуру бэкенда перед добавлением 3-го жанра (`topdown` / `puzzle`)
- **Ограничения:** строго без эмодзи в коде, схемах, промптах, фикстурах, тестах, коммитах и документах

В целом бэкенд уже в хорошем состоянии (Fastify, SQLite WAL, 3-точечная модерация, детерминированные билдеры, 77 тестов). Ниже — структурированный список правок по приоритетам.

---

## 1. P0 — Конкретные баги (исправить в первую очередь)

- [x] **Неверный валидатор и потеря полей в `reviseGame()`** — `backend/src/services/gameReviser.ts`
  - На fallback-ветке (`L343-L394`), если LLM при ревизии шутера вернула `definition` вместо `{ blueprint, changeSummary }`, на строке `L388` вызывается `validateAndSanitizePlatformerGame(parsedDef.data)` вместо `validateAndSanitizeShooterGame`.
  - В ветке `isShooter` (`L259-L271`) не сохраняется `coverArt` (в отличие от платформера на `L305-L307`).
  - В `catch` при `LLM_INVALID_JSON` (`L410`) retry-сообщение всегда просит `{ "definition": <GameDefinition>, "changeSummary": "..." }`, даже когда игра работает в blueprint-режиме.
- [x] **Отсутствует каталог `visualStyle` в промпте ревизора шутера** — `backend/src/services/gameReviser.ts` (`L156-L181`)
  - В `buildShooterGeneratorSystemPrompt()` (`backend/src/services/gameGenerator.ts:L246`) перечислены `backdrop`, `bgMotif`, `tileStyle`, `propStyle`, `hazardStyle`, а в `buildShooterReviserSystemPrompt()` — пропущены.
  - Из-за этого при ИИ-правке стиля шутера («сделай в школе / в замке») модель не знает допустимые значения.
- [x] **Скрытый баг анти-дубликатов волн в `shooterBuilder`** — `backend/src/services/builders/shooterBuilder.ts` (`L98-L110`)
  - На строке `L100` сравнение идёт с *исходным* массивом: `const prevPattern = idx > 0 ? rawWaves[idx - 1].pattern : undefined`.
  - Если LLM выдала `["wedge", "wedge", "sine"]` и для `idx = 1` заменила `"wedge"` на `"sine"`, то `idx = 2` (`"sine"`) сравнится с `rawWaves[1]` (`"wedge"`) и пропустит две `"sine"` подряд.
  - **Исправление:** собирать `waves` в обычном `for`-цикле и сравнивать с уже записанным `waves[idx - 1].pattern`.
- [x] **Хрупкие ID стартовых игр и неполный `UPDATE` в сидере** — `backend/src/db/seed.ts` (`L50-L70`)
  - `gameId` (`L69`) зависит от индекса массива `i + 1` и тернарника `def.mode === "shooter"`. При добавлении игр 3-го жанра не строго в конец ID сдвинутся.
  - `updateGameStmt` (`L50-L56`) обновляет `theme_id`, `title`, `summary`, `definition_json`, но не обновляет `mode`.
  - **Исправление:** использовать стабильные slug/id у фикстур и обновлять `mode` вместе с остальными полями.

---

## 2. P1 — Архитектурный рефакторинг (до добавления 3-го жанра)

- [x] **Ввести реестр жанров (`GenreRegistry` / `GenreHandler`)** — `backend/src/services/genres/`
  - Сейчас в `backend/src/services/gameGenerator.ts` (`L306`) и `backend/src/services/gameReviser.ts` (`L191`) логика ветвится через `const isShooter = input.mode === "shooter"`, а retry-цикл, `formatZodIssues` и проброс `coverArt`/`introLine`/`victoryLine` продублированы.
  - **Решение:** создать `GenreHandler` и отдельные модули (`platformerGenre.ts`, `shooterGenre.ts`, далее `topDownGenre.ts` / `puzzleGenre.ts`) с методами:
    - `buildGeneratorPrompts`
    - `buildReviserPrompts`
    - `parseAndBuildBlueprint`
    - `validateDefinition`
    - `extractBlueprint`
  - Retry-цикл LLM и общая санитизация полей станут едиными для всех жанров.
- [x] **Снять жёсткий `CHECK(mode IN (...))` в SQLite и ввести `PRAGMA user_version`**
  - В `backend/src/db/schema.sql` (`L34`) зашит `CHECK(mode IN ('platformer', 'shooter'))`.
  - В `backend/src/db/client.ts` (`L46-L89`) миграция проверяет подстроку `'shooter'` в `sqlite_master.sql` и пересоздаёт таблицу `games`. При каждом новом жанре это требует очередного `else if`.
  - **Решение:** один раз мигрировать таблицу без `CHECK` на `mode` (валидность `mode` обеспечивает `GameModeSchema` в Zod), перевести миграции на `PRAGMA user_version` и добавить составной индекс `(status, mode, published_at DESC)` под будущий фильтр каталога.
- [x] **Убрать костыль `SHOOTER_STUB_LEVEL` из `GameDefinition`**
  - В `shared/src/schemas/game.ts` (`L212-L247`) поле `level` обязательно для всех режимов, поэтому фиктивная заглушка `SHOOTER_STUB_LEVEL` продублирована и в `shared/src/schemas/game.ts` (`L219`), и в `backend/src/services/builders/shooterBuilder.ts` (`L61`).
  - **Решение:** сделать `level` опциональным и добавить `.superRefine()` (либо перейти на `z.discriminatedUnion("mode", [...])`), чтобы каждый жанр требовал только свою секцию данных (`level`/`levels`, `shooter`, далее `topdown`/`puzzle`).

---

## 3. P2 — Мультижанровое API и мелкий техдолг

- [x] **Единый модуль для эмодзи (`emoji.ts`)**
  - Сейчас `EMOJI_REGEX` описан по-разному в `backend/src/services/themeLoader.ts` (`L6`, узкий диапазон; импортируется в `authService.ts` и `gamesCatalog.ts`) и в `backend/src/services/shooterValidator.ts` (`L11`, расширенный диапазон с `\u{2300}-\u{23FF}`, ZWJ и т. д.), а `stripEmojis` тянется из `platformerValidator.ts` даже в `voiceService.ts`.
  - **Решение:** вынести единый `EMOJI_REGEX`, `stripEmojis`, `stripEmojisDeep` в общий утилитарный модуль (`shared` или `backend/src/utils/`).
- [x] **Общие утилиты билдеров (`backend/src/services/builders/common.ts`)**
  - Вынести `mulberry32` и `diffMult`, чтобы не дублировать их в будущих `topDownBuilder.ts` и `puzzleBuilder.ts`.
- [x] **Фильтр `mode` в `GET /api/catalog`**
  - Добавить `mode: GameModeSchema.optional()` в `CatalogQuerySchema` (`shared/src/schemas/api.ts:L149-L155`) и соответствующее условие в `backend/src/routes/catalog.ts` (`L65-L92`).
- [x] **Автоопределение жанра в `POST /api/voice/parse-idea` (опционально)**
  - В `backend/src/services/voiceService.ts` (`L240-L313`) можно опционально возвращать `mode: GameMode | null`, чтобы голосовая идея («хочу космический шутер», «лабиринт вид сверху») сразу выбирала жанр.
- [x] **Убрать двойной DB-запрос в `extractAiRateLimitKey`** — `backend/src/routes/gamesAi.ts` (`L15-L34`)
  - Сейчас `keyGenerator` выполняется до `requireAuth` и вызывает `authenticateToken` (который делает `UPDATE sessions SET last_used_at`), а затем `requireAuth` повторяет тот же запрос.
  - **Решение:** кэшировать найденного пользователя на `request.user` в `keyGenerator`, чтобы `requireAuth` не ходил в БД повторно.
- [x] **Очистка `dist/` при сборке** — `backend/package.json`
  - В `backend/dist/services/` остался устаревший `htmlGameValidator.js` от прежней архитектуры.
  - **Решение:** очищать `dist` перед запуском `tsc`.

---

## 4. Рекомендуемый порядок работ и проверка

1. Исправить все пункты P0 (`gameReviser.ts`, `shooterBuilder.ts`, `seed.ts`).
2. Выполнить рефакторинг P1 (`GenreRegistry`, `PRAGMA user_version` + снятие `CHECK(mode IN ...)`, удаление `SHOOTER_STUB_LEVEL`).
3. По необходимости закрыть пункты P2 (`emoji.ts`, `builders/common.ts`, фильтр `mode` в каталоге, `extractAiRateLimitKey`, очистка `dist/`).
4. После изменений прогнать полную сборку и тесты на Node 22:

```bash
export PATH="/home/trigger/.local/share/node22/bin:$PATH" && npm run build && npm test
```

Базовая линия до изменений: `120/120` тестов (`shared`: 8, `backend`: 77, `frontend`: 35).
