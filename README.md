# «ИгроДел» — мобильный генератор 2D-игр для детей (6–13 лет)

Прототип платформы для детей 6–13 лет, позволяющей пройти полный цикл создания собственной мобильной 2D-игры без программирования: **идея (подсказки/кубик, текст или голос) -> работающая 16-битная 2D-игра (`v1`) -> проба и точечная ИИ-правка (`v1 -> v2`, включая смену жанра) -> публикация в общую витрину -> запуск или ремикс другим игроком (`/play/:id`)**.

Репозиторий содержит воспроизводимый Fullstack TypeScript монорепозиторий (`shared/`, `backend/`, `frontend/`) в формате **Mobile-first PWA** с готовой конфигурацией для сборки **Android APK (Capacitor)** и деплоя на сервер через **Docker Compose + Caddy (авто-HTTPS)**.

---

## Ключевые возможности прототипа

- **16-битный Canvas-движок (`640x480`) с 4 жанрами и авто-выбором ИИ (`genreRouter.ts`):**
  - `platformer` (`classic`, `obby`, `jumper`, `runner`) — `platformerCore.ts`, 6-уровневая вертикаль, 2 типа врагов на уровень, физика по биому (включая `space`/`sky` и подводную `underwater` с `gravity=225`), цель по монетам (`goalCoinsRequired`), `mystery`/`breakable`/`disappearing` блоки, `windZones`, ключи/переключатели/телепорты и финальный мини-босс `24x24` (строго исключён в `runner`).
  - `shooter` (Radiant-lite) — `shooterCore.ts`, одноэкранный волновой шутер (5–7 волн, 6 формаций: `wedge`, `sine`, `dive`, `diamond`, `pincer`, `wall`), 3 стиля оружия (`rapid`, `twin`, `heavy`), 3 вида дропов (`spread`, `freeze`, `heart`), передышка между волнами и финальный босс `24x24` с 4 паттернами атак (`spread`, `aimed`, `rain`, `burst`).
  - `puzzle` (Sokoban-lite) — `puzzleCore.ts`, 3/4 GBA-перспектива (`10x7`/`12x8`), тематические ящики (`crateStyle`), лёд (`ice`), хрупкий пол (`cracked`), ключи и двери (`key_door`), BFS-подсказка (`A`), отмена (`B`), гарантированно решаемые комнаты с `3 <= parMoves <= 40` и анти-повтором раскладок.
  - `free` (Free Mode V1+V2, за флагом `FREE_MODE_ENABLED`) — `freeStage.ts` + общее ядро `shared/src/free/freeCore.ts`, top-down 3-этапное приключение (`maze`, `rooms`, `arena`, `islands`), 3 действия кнопки `A` (`shoot`, `pulse`, `slash` с отражением вражеских выстрелов), разрушаемые ящики с бонусами (`shield`, `magnet`, `speed`, `heart`), нажимные плиты `P`, ускорители `+`, скользкий лёд `I`, доставка предметов на базу `B` (`deliver_n`), режим фонаря в темноте (`lighting: "dark"`, не более 1 этапа) и финальный мини-босс `24x24` (`defeat_boss`). Сервер проверяет проходимость через линтер (`freeLint.ts`), BFS и headless-бота (`freeBot.ts`, бюджет `<= 150` мс/этап).
  - **Процедурная 16-битная пиксель-графика (`pixelSprites.ts`):** **29 героев `12x12`**, **26 врагов `12x12`**, **23 предмета**, **8 нативных боссов `24x24`**, `customSpriteHalf`, paper-doll экипировка (`hat`, `accessory`) и мобильный геймпад (`D-Pad` + `A`/`B`).
  - Ребёнок не выбирает технические режимы вручную: ИИ автоматически подбирает жанр и структуру по идее, а бэкенд математически проверяет и чинит проходимость (BFS-достижимость прыжков и BFS-солвер комнат пазла).
- **Точечное ИИ-редактирование (`v1 -> v2`):** после пробы игры можно написать или продиктовать пожелание (`POST /api/games/:id/revise`) — обновлённая игра сохраняется новой версией с кратким списком изменений и оптимистической блокировкой (`409 VERSION_CONFLICT`). Поддерживается кросс-жанровая переделка игры. Валидация `GameDefinitionSchema.safeParse` выполняется строго до записи в SQLite, поэтому при ошибке или таймауте ИИ версия `v1` никогда не теряется.
- **3-уровневый голосовой ввод идеи (бонус):**
  1. Нативный распознаватель речи Android (`NativeSpeechPlugin` в Capacitor).
  2. Браузерный `Web Speech API` + `childSpeechFix.ts` + серверное уточнение `POST /api/voice/refine-text` (`optionalAuth`).
  3. Fallback-запись `MediaRecorder` -> Whisper-совместимый STT (`POST /api/voice/parse-idea`, `optionalAuth`) с разбором в `{mode, themeId, customTheme, hero, goal}`. Текстовый ввод и кнопка случайной идеи (кубик) доступны всегда.
- **Вход без персональных данных (`ФТ-1`):** 2-шаговый вход `Ник + 4-значный PIN` без телефона, email и паспорта; 256-битный сессионный токен устройства (в БД только SHA-256 хэш); локальный переключатель профилей (`savedAccounts.ts`); перенос профиля на другое устройство по `Ник + PIN` (в API также доступны одноразовые 5-минутные коды переноса `/api/auth/transfer-code` и `/api/auth/redeem-transfer`). Защита от перебора: IP-лимиты и блокировка после 5 неверных попыток PIN на ник за 10 минут.
- **Витрина в духе Roblox (`ФТ-5`):** общая SQLite (WAL), вкладки «Популярные», «Лучшие», «Новые» (`FeedShowcase`, `LiveCover`, `HeroStage`), поиск (`u_lower`), фильтры по темам, прямая ссылка `/play/:id`, счётчики запусков/лайков, ремикс (`POST /api/games/:id/remix`) и **6 стартовых игр** (по 2 на каждый жанр).
- **Детская безопасность (`ФТ-6`) и расширяемость тем (`ФТ-7`):** 3-точечная модерация (ник, вход `generate`/`revise`/`voice`, выход LLM и глубокий обход `deepModerateJson` перед публикацией) блокирует телефоны (включая слитные `+7`/`8`), email (включая кириллицу и гомоглифы), внешние ссылки и расширенный список TLD, `@`-хэндлы, **эмодзи (`hasEmoji`)** и словарь `config/moderation/banned-words.json`. Темы вынесены в `config/themes/*.json` с hot-reload.

---

## Быстрый старт (локальный запуск)

### Требования
- **Node.js 22 LTS** и **npm 10+** (в проекте настроен `allowScripts` для `better-sqlite3` и `esbuild`).

### 1. Установка, сборка и запуск одной командой
```bash
cp .env.example .env
npm install
npm run build
npm run dev
```
После запуска:
- **Фронтенд (PWA):** `http://localhost:5173` (проксирует `/api/*` на бэкенд).
- **Бэкенд (API):** `http://localhost:3001` (`GET /api/health` -> `200 OK`).

### 2. Запуск автотестов и Free Mode eval
```bash
npm test
npm run eval:free --workspace=@kids-game/backend -- --mock
```
- `npm test` запускает тесты всех трёх пакетов (`@kids-game/shared`: 25, `@kids-game/backend`: 175, `@kids-game/frontend`: 66): **266 / 266** тестов в **23** тестовых файлах.
- `eval:free --mock` прогоняет 30 детских идей для Free Mode через роутер, билдер, BFS и headless-бота (`30 / 30` pass, `0%` fallback).

---

## Настройка ИИ-генератора и голосового ввода (`.env`)

Все ключи, прокси и таймауты задаются в `.env` (образец — в [.env.example](.env.example)).

### Вариант A: Облачный OpenAI-совместимый API (OpenRouter / DeepSeek / Groq)
```env
TRUST_PROXY=true
FREE_MODE_ENABLED=true
LLM_BASE_URL=https://openrouter.ai/api/v1
LLM_API_KEY=sk-or-...
LLM_MODEL=google/gemini-2.5-flash
LLM_TIMEOUT_MS=45000
LLM_MAX_RETRIES=2
```
`FREE_MODE_ENABLED` по умолчанию в `.env.example` установлен в `false`; для включения 4-го жанра (Free Mode V1+V2) на демо или проде задайте `FREE_MODE_ENABLED=true`.
При необходимости исходящего прокси на сервере можно задать `HTTPS_PROXY`, `NO_PROXY` и `NODE_USE_ENV_PROXY=1`.

### Вариант B: Локальная модель Ollama (для разработки и демо без внешних ключей)
```env
LLM_BASE_URL=http://localhost:11434/v1
LLM_API_KEY=ollama
LLM_MODEL=qwen2.5:7b-instruct
LLM_TIMEOUT_MS=45000
LLM_MAX_RETRIES=2
```
*При использовании Docker Compose контейнер бэкенда обращается к Ollama на хосте по адресу `http://host.docker.internal:11434/v1` (прописан в `extra_hosts`).*

### Настройка распознавания речи (Whisper STT)
```env
STT_BASE_URL=https://api.groq.com/openai/v1
STT_API_KEY=gsk_...
STT_MODEL=whisper-large-v3-turbo
STT_TIMEOUT_MS=20000
```
Если ключ `STT_API_KEY` не задан, клиент автоматически использует нативный распознаватель Android или браузерный `Web Speech API` с локальной коррекцией детской речи (`childSpeechFix.ts`), а текстовый ввод доступен всегда.

### Воспроизведение сбоя LLM для теста (ФТ-2)
Чтобы проверить обработку таймаута или сбоя без падения приложения, задайте в `.env`:
```env
ALLOW_TEST_HEADERS=true
```
После этого запрос `POST /api/games/generate` или `POST /api/games/:id/revise` с HTTP-заголовком `x-simulate-llm-error: timeout` (или `invalid_json` / `network`) детерминированно вернёт ошибку с `retryable: true` и сохранит предыдущую версию игры `v1`.

---

## Запуск через Docker Compose и деплой на VPS с HTTPS

HTTPS необходим для установки PWA на смартфон и работы микрофона (`MediaRecorder`) на мобильных устройствах.

### Локальный запуск в Docker
```bash
cp .env.example .env
# Заполните LLM_API_KEY (или укажите LLM_BASE_URL=http://host.docker.internal:11434/v1)
docker compose up --build -d
```
- Веб-приложение (Nginx + проксирование `/api/*` с таймаутом `95s`): `http://127.0.0.1:8080`
- Бэкенд API: `http://127.0.0.1:3001` (порты в `docker-compose.yml` привязаны к `127.0.0.1`, включён `TRUST_PROXY=true`)
- База SQLite сохраняется на хост в `./data/app.sqlite`, а конфиги `./config` монтируются в режиме `:ro`.
- **Заметка для чистого VPS:** контейнер бэкенда запускается под `USER node` (uid `1000`). Перед первым `docker compose up -d` создайте папку с нужным владельцем, чтобы избежать `EACCES`: `mkdir -p data && chown 1000:1000 data`.

### Прод-деплой на арендованный VPS с автоматическим HTTPS (Caddy)
1. Направьте DNS A-запись вашего домена (например, `games.example.com`) на IP сервера и откройте порты `80` и `443`.
2. Запустите профиль `https`:
```bash
APP_DOMAIN=games.example.com CORS_ORIGINS=https://games.example.com,capacitor://localhost,https://localhost docker compose --profile https up -d --build
```
`Caddyfile` автоматически получит сертификат Let's Encrypt, включит `Permissions-Policy "microphone=(self)"` и настроит маршрутизацию `/api/* -> backend:3001` и остальное -> `frontend:80`.

---

## Как добавить новую тему без переделки приложения (ФТ-7)

Темы полностью отделены от кода фронтенда и бэкенда и лежат в папке `config/themes/` в виде отдельных JSON-файлов (`space.json`, `magic-forest.json`, `detectives.json`, `pirates.json`). Загрузчик `themeLoader.ts` отслеживает сигнатуру файлов (hot-reload без пересборки фронтенда), а `gamesAi.ts` автоматически сопоставляет текстовую идею с подходящей темой и передаёт её палитру и спрайты в LLM.

Чтобы добавить новую тему (например, «Динозавры»):
1. Создайте файл `config/themes/dinosaurs.json`:
   ```json
   {
     "id": "dinosaurs",
     "title": "Парк динозавров",
     "description": "Древние джунгли, вулканы, тайные гнезда и загадочные тропы.",
     "icon": "Flame",
     "accentColor": "#38B764",
     "palette": {
       "sky": "#ECFDF3",
       "ground": "#D1FAE5",
       "platform": "#38B764",
       "accent": "#FFAB19",
       "hazard": "#E54B4B"
     },
     "suggestedHeroes": [
       { "name": "Динозаврик Ти", "sprite": "dino", "color": "#38B764" }
     ],
     "suggestedGoals": [
       "Найти три золотых яйца и спастись от извержения вулкана"
     ],
     "preferredSprites": {
       "enemies": ["dragon", "spider", "slime"],
       "items": ["crystal", "star", "key"],
       "goals": ["portal", "flag"]
     }
   }
   ```
   - `id` должен совпадать с именем файла (`^[a-z0-9-]+$`).
   - `icon` — имя векторной иконки из `lucide-react` (например: `Rocket`, `Trees`, `Search`, `Compass`, `Sparkles`, `Castle`, `Crown`, `Flame`). Использование эмодзи запрещено и отклоняется валидатором при загрузке.
   - Доступные спрайты перечислены в `shared/src/schemas/sprites.ts`.
2. При работе без перезапуска `themeLoader` подхватит новый файл автоматически по сигнатуре директории (в Docker при необходимости перезапустите контейнер `backend`).
3. Новая тема автоматически провалидируется через `ThemeConfigSchema`, появится в `GET /api/themes`, в фильтрах каталога, в подсказках LLM/STT и при авто-матчинге `themeId` из `freeIdea`. Правка и пересборка фронтенда не требуются.

---

## Сборка Android APK (Capacitor)

Android-проект уже настроен в `frontend/android/` (права `INTERNET`, `RECORD_AUDIO`, `MODIFY_AUDIO_SETTINGS`, нативный плагин `NativeSpeechPlugin.java`, `capacitor.config.ts`). Подробная пошаговая инструкция по сборке `.apk` и подключению к серверу приведена в [frontend/ANDROID_BUILD.md](frontend/ANDROID_BUILD.md).

Коротко:
```bash
VITE_API_BASE_URL=https://games.example.com npm run build
npm run cap:sync --workspace=@kids-game/frontend
cd frontend/android && ./gradlew assembleDebug
```

---

## Документация и материалы к защите

- [Схема архитектуры и описание модулей](docs/architecture.md)
- [Результаты проверок (таблица «проверка — ожидание — результат»)](docs/test-report.md)
- [Каркас презентации (5 слайдов)](docs/presentation-outline.md)
- [Спецификация Free Mode V1+V2 (`mode = "free"`)](docs/spec-free-mode.md)
- [Инструкция сборки Android APK](frontend/ANDROID_BUILD.md)
