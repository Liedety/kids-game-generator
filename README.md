# Мобильный генератор 2D-игр для детей («Фабрика 2D-игр»)

Прототип платформы для детей 6–13 лет, позволяющей пройти полный цикл создания собственной мобильной 2D-игры без программирования: **идея (подсказки, текст или голос) -> работающая 2D-игра -> проба и точечная ИИ-правка -> публикация в общую ленту -> запуск другим игроком**.

Репозиторий содержит полностью воспроизводимый Fullstack TypeScript монорепозиторий (`shared/`, `backend/`, `frontend/`) в формате **Mobile-first PWA** с готовой конфигурацией для сборки **Android APK (Capacitor)** и деплоя на сервер через **Docker Compose + Caddy (авто-HTTPS)**.

---

## Ключевые возможности прототипа

- **Универсальный 2D Canvas-движок с 3 режимами (чистый Авто-выбор):**
  - `platformer` — 2D Обби / Платформер (физика мира, гравитация, двойной прыжок, батуты, движущиеся платформы, враги, сбор предметов, финиш).
  - `topdown` — 2D Бродилка с видом сверху (карта-сетка, ключи, NPC-подсказки, патрулирующие/преследующие враги, суперспособности `dash` / `shield` / `freeze`).
  - `arcade` — 2D Аркада (`shooter` и `catcher`, волны врагов, мини-боссы, усилители).
  - Ребёнок не выбирает жанр и число уровней вручную: ИИ автоматически подбирает подходящий режим и `1–3` уровня по идее, а бэкенд математически проверяет и при необходимости чинит проходимость (проверка дистанций прыжка, BFS-поиск пути по лабиринту, достижимость целевого счёта).
- **Точечное ИИ-редактирование (`v1 -> v2`):** после пробы игры можно изменить параметры или написать/продиктовать пожелание (`POST /api/games/:id/revise`) — обновлённая игра сохраняется новой версией с кратким списком изменений, а при сбое или таймауте ИИ версия `v1` не теряется.
- **Голосовой ввод идеи (бонусное задание):** запись с микрофона (`MediaRecorder`) -> Whisper-совместимый STT (`POST /api/voice/parse-idea`) -> автозаполнение конструктора (`Мир / Тема`, `Герой`, `Цель`) с сохранением ручной правки и клиентским fallback на `Web Speech API`.
- **Простой вход без персональных данных (`ФТ-1`):** вход в 1 шаг по вымышленному никнейму (+ кнопка «Придумать ник»), 256-битный сессионный токен устройства (в БД только SHA-256 хэш) и перенос профиля на другой телефон по одноразовому QR/коду (TTL 5 мин, rate-limit).
- **Витрина в духе Roblox (`ФТ-5`):** подборки «Популярные», «Лучшие», «Новые», поиск, фильтры по темам, прямая ссылка `/play/:id`, счётчик запусков, лайки и 3 стартовые игры для демонстрации всех 2D-режимов.
- **Модерация контента (`ФТ-6`) и расширяемость тем (`ФТ-7`):** 3-точечная проверка (ник, ввод идеи/правки, глубокий обход JSON перед публикацией) блокирует телефоны, email, внешние ссылки, `@`-хэндлы и слова из внешнего словаря `config/moderation/banned-words.json`; темы вынесены в `config/themes/*.json`.
- **Интерфейс Duolingo + Scratch (без эмодзи и AI-slop):** светлая тактильная дизайн-система, векторные иконки `lucide-react` и ~30 процедурных геометрических Scratch-спрайтов на Canvas.

---

## Быстрый старт (локальный запуск)

### Требования
- **Node.js 22 LTS** и **npm 10+** (в проекте настроен `allowScripts` для `better-sqlite3` и `esbuild` при использовании npm 12).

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

### 2. Запуск автотестов
```bash
npm test
```
Запускает тесты всех трёх пакетов (`@kids-game/shared`, `@kids-game/backend`, `@kids-game/frontend`).

---

## Настройка ИИ-генератора и голосового ввода (`.env`)

Все ключи и таймауты задаются в `.env` (образец — в [.env.example](.env.example)).

### Вариант A: Облачный OpenAI-совместимый API (OpenRouter / DeepSeek / Groq)
```env
LLM_BASE_URL=https://openrouter.ai/api/v1
LLM_API_KEY=sk-or-...
LLM_MODEL=google/gemini-2.5-flash
LLM_TIMEOUT_MS=25000
LLM_MAX_RETRIES=2
```

### Вариант B: Локальная модель Ollama (для разработки и демо без внешних ключей)
```env
LLM_BASE_URL=http://localhost:11434/v1
LLM_API_KEY=ollama
LLM_MODEL=qwen2.5:7b-instruct
LLM_TIMEOUT_MS=25000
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
Если ключ `STT_API_KEY` не задан, клиент автоматически использует браузерный fallback (`Web Speech API`) с локальным разбором фразы, а текстовый ввод доступен всегда.

### Воспроизведение сбоя LLM для теста (ФТ-2)
Чтобы проверить экран ошибки и кнопку «Повторить» без падения приложения, задайте в `.env`:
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
- Веб-приложение (Nginx): `http://localhost:8080`
- Backend API: `http://localhost:3001`
- Данные SQLite сохраняются в `./data/app.sqlite`, конфиги тем монтируются из `./config` (`:ro`).

### Прод-деплой на арендованный VPS с автоматическим HTTPS (Caddy)
1. Направьте DNS A-запись вашего домена (например, `games.example.com`) на IP сервера и откройте порты `80` и `443`.
2. Запустите профиль `https`:
```bash
APP_DOMAIN=games.example.com CORS_ORIGINS=https://games.example.com,capacitor://localhost,https://localhost docker compose --profile https up -d --build
```
`Caddyfile` автоматически получит сертификат Let's Encrypt, включит `Permissions-Policy "microphone=(self)"` и настроит маршрутизацию `/api/* -> backend:3001` и остальное -> `frontend:80`.

---

## Как добавить новую тему без переделки приложения (ФТ-7)

Темы полностью отделены от кода фронтенда и бэкенда и лежат в папке `config/themes/` в виде отдельных JSON-файлов (`space.json`, `magic-forest.json`, `detectives.json`, `pirates.json`).

Чтобы добавить новую тему (например, «Динозавры»):
1. Создайте файл `config/themes/dinosaurs.json`:
   ```json
   {
     "id": "dinosaurs",
     "title": "Парк динозавров",
     "description": "Древние джунгли, вулканы, тайные гнезда и загадочные тропы.",
     "icon": "Compass",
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
2. Перезапустите бэкенд (или контейнер `backend`).
3. Новая тема автоматически провалидируется через `ThemeConfigSchema`, появится в `GET /api/themes`, в конструкторе «Создать», в фильтрах каталога и в подсказках LLM/STT. Правка и пересборка фронтенда не требуются.

---

## Сборка Android APK (Capacitor)

Android-проект уже настроен в `frontend/android/` (права `INTERNET`, `RECORD_AUDIO`, `MODIFY_AUDIO_SETTINGS`, `capacitor.config.ts`). Подробная пошаговая инструкция по сборке `.apk` и подключению к серверу приведена в [frontend/ANDROID_BUILD.md](frontend/ANDROID_BUILD.md).

Коротко:
```bash
VITE_API_BASE_URL=https://games.example.com npm run build
npm run cap:sync --workspace=@kids-game/frontend
cd frontend/android && ./gradlew assembleDebug
```
Адрес сервера API также можно поменять прямо в работающем приложении на вкладке **Профиль -> Адрес сервера API**.

---

## Документация и материалы к защите

- [Схема архитектуры и описание модулей](docs/architecture.md)
- [Результаты проверок (таблица «проверка — ожидание — результат»)](docs/test-report.md)
- [Каркас презентации (5 слайдов)](docs/presentation-outline.md)
- [Инструкция сборки Android APK](frontend/ANDROID_BUILD.md)
