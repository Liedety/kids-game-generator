# Результаты тестирования прототипа

Все проверки подтверждены автоматическим прогоном и дымовым тестированием живого сервера перед публикацией в ветку `main` (`npm run build` и `vitest` на Node.js 22 LTS).

## Сводка автотестов

- `@kids-game/shared` (3 файла: `schemas.test.ts`, `svgSanitizer.test.ts`, `freeMode.test.ts`): **25 / 25 пройдены**
- `@kids-game/backend` (10 файлов: `aiRoutes.test.ts`, `backendAuditFixes.test.ts`, `e2eCycle.test.ts`, `catalog.test.ts`, `auth.test.ts`, `themes.test.ts`, `stickerPipeline.test.ts`, `aiPipeline.test.ts`, `moderation.test.ts`, `genreRouter.test.ts`): **108 / 108 пройдены**
- `@kids-game/frontend` (6 файлов: `freeStage.test.ts`, `paletteShade.test.ts`, `stickerEngine.test.ts`, `pwaConfig.test.ts`, `t6.test.ts`, `t9.test.ts`): **53 / 53 пройдены**
- **Итого:** **186 / 186 тестов пройдены** (19 тестовых файлов), eval генератора (`runGeneratorEval.ts`) — **30 / 30 идей (100%, 0 геом. ошибок и 0 бесполезных мостов)**, сборка `npm run build` (`shared`, `backend`, `frontend` + PWA) завершена с кодом `0`.

---

## Таблица «Проверка — Ожидание — Результат»

| № | Проверка | Ожидание | Результат | Подтверждение (тест / файл) |
| :--- | :--- | :--- | :--- | :--- |
| 1 | Генерация по разным идеям и трендовым героям | Создаются различающиеся 3-актовые 2D-игры с разными биомами, ролями (`hero`, `goal`, `enemy`) и механиками (`ФТ-2`, `ФТ-4`) | **Пройдено:** `trendsLoader` распознаёт мульти-роли из `config/trends/characters.json` (26 персонажей); `stickerPlatformerBuilder` собирает 3 акта (включая босса в 3-м акте), `?`-блоки, бусты, потоки и ключи; `stickerComposer` и `stickerFallbacks` (41 SVG) исключают безымянные фолбэки | `stickerPipeline.test.ts`, `aiPipeline.test.ts`, `stickerEngine.test.ts` |
| 2 | Проходимость уровней и физика | Все акты гарантированно проходимы ребёнком без софт-локов, цель и ключи достижимы (`ФТ-3`) | **Пройдено:** `stickerPlatformerValidator` проверяет параболическую BFS-достижимость с 22% запасом безопасности (учитывая батуты, бусты и потоки `updraft`) и автоматически чинит разрывы; движок `physics.ts` доходит до победы/поражения | `stickerPipeline.test.ts`, `stickerEngine.test.ts` |
| 3 | ИИ-редактирование (`v1 -> v2`) и защита от перезаписи `v1` | Правка обновляет игру до `v2`; при ошибке схемы, модерации или гонке `v1` цела (`ФТ-3`) | **Пройдено:** `POST /api/games/:id/revise` обновляет версию `1 -> 2` и `lastChangeSummary`, возвращает `409 VERSION_CONFLICT` при гонке и сохраняет `v1` при `422` или сбое LLM | `aiRoutes.test.ts`, `backendAuditFixes.test.ts`, `e2eCycle.test.ts` |
| 4 | Сбой, таймаут, `429`/`5xx` или битый JSON от LLM | Приложение не падает, транзиентные ошибки ретраятся, `v1` сохраняется (`ФТ-2`) | **Пройдено:** `LlmClient` выполняет до 2 транспортных ретраев и семантические ретраи, ограничивает спам per-user/per-IP и не повторяет `LLM_TIMEOUT`/`LLM_SIMULATED_ERROR` | `aiPipeline.test.ts`, `aiRoutes.test.ts`, `e2eCycle.test.ts` |
| 5 | Детская безопасность и санитизация SVG (`ФТ-6`) | Блокируются контакты, ссылки, эмодзи, политика, жестокость/насилие, экстремизм, вещества, 18+, травля и обфускация | **Пройдено:** 3-точечная модерация (`moderationService.ts` + `banned-words.json` v2) блокирует контакты, ссылки, эмодзи, политику, войну/жестокость, экстремизм, алкоголь/вейпы/18+, самоповреждение, диакритику/лицспик/гомоглифы без ложных срабатываний на детские запросы; `svgSanitizer` вырезает скрипты и обработчики | `moderation.test.ts`, `svgSanitizer.test.ts`, `aiRoutes.test.ts`, `catalog.test.ts` |
| 6 | Каталог, публикация, ремикс и удаление (в т. ч. Android `CapacitorHttp`) | Игры публикуются, запускаются по `/play/:id`, ремиксятся и удаляются с ПК и Android (`ФТ-5`) | **Пройдено:** E2E-цикл двух игроков (`catalog`, `play`, `like`, `remix`) проходит; `DELETE /api/games/:id` с `text/plain` и пустым телом от `CapacitorHttp` возвращает `200` (подтверждено автотестом и живым запросом) | `catalog.test.ts`, `e2eCycle.test.ts`, `aiRoutes.test.ts` |
| 7 | Расширение тем без переделки приложения (`ФТ-7`) | Новый JSON в `config/themes/` подхватывается без перезапуска и влияет на генерацию | **Пройдено:** `themeLoader` подхватывает новые файлы по сигнатуре, отдаёт в `GET /api/themes` и авто-матчит `themeId` из `freeIdea` | `themes.test.ts`, `aiRoutes.test.ts`, `e2eCycle.test.ts` |
| 8 | Голосовой ввод (Android `MediaRecorder` + OpenRouter/Whisper STT) | Речь преобразуется в `{themeId, hero, goal, rawIdea}` даже при пустом `STT_API_KEY` | **Пройдено:** `POST /api/voice/parse-idea` принимает multipart и JSON `audioBase64`, при пустом `STT_API_KEY` конвертирует `.m4a -> .wav` через `ffmpeg` и распознаёт через OpenRouter `input_audio` (проверено тестом и живым smoke-тестом) | `aiRoutes.test.ts`, `backendAuditFixes.test.ts` |
| 9 | Вход без ПДн, `Ник + PIN` и ограничения интерфейса | Вход по нику + PIN без телефона/email; в интерфейсе отсутствуют эмодзи и `backdrop-filter` | **Пройдено:** `auth.test.ts` проверяет уникальность ников, SHA-256 токены и блокировку перебора PIN; `t6.test.ts` и `t9.test.ts` подтверждают отсутствие эмодзи и `backdrop-filter` во фронтенде | `auth.test.ts`, `t6.test.ts`, `t9.test.ts` |
