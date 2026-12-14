# Отчёт об изменениях в проекте `kids-game-generator` («ИгроДел»)

Ветка: `main` (базовый коммит перед изменениями: `81bd014`).
Статус проверки: сборка, юнит-/интеграционные тесты, генераторный eval и E2E-набор выполнены и пройдены.

---

## 1. Физика рывка (Dash) и батутов (Bounce)

- **Файл:** `frontend/src/engine/stickerEngine/physics.ts`
- **Что исправлено:**
  - Устранено прохождение рывка сквозь батут без немедленного отскока и отложенное срабатывание в конце рывка.
  - Введён swept pre-pass и сохранение вертикальной скорости до гравитации (`preGravityVy`), а также корректный вход в боковую грань (`canEnterFlushSide`) при столкновении с батутом.
  - При первом контакте с батутом сбрасываются таймер рывка (`dashTime`), а также таймеры наземного/стенного контакта, чтобы анимация и физика срабатывали ровно один раз без лагов и повторных триггеров.
  - Сохранено поведение «СУПЕР!» при отскоке от батута после Air-Dive.

---

## 2. Переработка боссов (5 архетипов, 2 фазы, смерть и автопобеда)

- **Файлы:**
  - `shared/src/schemas/stickerPlatformer.ts`
  - `backend/src/services/stickerPlatformerBuilder.ts`
  - `backend/src/services/gameGenerator.ts`
  - `backend/src/services/gameReviser.ts`
  - `backend/src/services/blueprintCoercer.ts`
  - `frontend/src/engine/stickerEngine/physics.ts`
  - `frontend/src/engine/stickerEngine/vectorRenderer.ts`
- **Что сделано:**
  - Добавлены 5 архетипов боссов, 2 боевые фазы и увеличенный запас здоровья (HP: 6 / 8 / 10 в зависимости от сложности и конфигурации).
  - Добавлена полноценная анимация смерти босса и автоматическое завершение уровня с переходом к окну победы и звёздами без необходимости искать финальный чекпоинт после убийства босса.
  - Полностью убраны вертикальные стены (`bossVerticalWalls: 0`) на аренах боссов, мешавшие бою.
  - Повышено расположение платформ на аренах до уровня прыжка, чтобы босс двигался под платформами, а не сквозь них.

---

## 3. Генерация уровней, обязательный паркур, баланс и правки геометрии

- **Файлы:**
  - `backend/src/services/stickerPlatformerBuilder.ts`
  - `backend/src/services/stickerPlatformerValidator.ts`
  - `backend/src/services/gameReviser.ts`
  - `backend/src/services/gameGenerator.ts`
  - `frontend/src/engine/stickerEngine/physics.ts`
  - `frontend/src/engine/stickerEngine/vectorRenderer.ts`
- **Что исправлено и улучшено:**
  - **Стек платформ при изменении игры:** устранено добавление лишних горизонтальных/вертикальных рядов платформ при ревизии уровня.
  - **Баланс батутов:** уменьшено избыточное количество батутов на обычных и вертикальных участках (в eval-замерах: `avgNormalHorizBounces: 1.43` и `avgNormalTowerBounces: 1.22`).
  - **Обязательный паркур:** гарантировано наличие паркур-секций с разнообразными механиками движения в каждом сгенерированном акте (`actsMissingMandatoryParkour: 0`, `repairedActsCount: 0`).
  - **Защита чекпоинтов от ловушек и наложений:** добавлена проверка дистанции и непересечения чекпоинтов с ловушками, гейзерами и другими объектами.
  - **Режим `speed_chase`:** исправлено поведение штормовой стены/зоны преследования.

---

## 4. Детализация фонов для 8 биомов

- **Файл:** `frontend/src/engine/stickerEngine/vectorRenderer.ts`
- **Что сделано:**
  - Для каждого из 8 биомов добавлены по 2 ненавязчивых фоновых слоя/элемента с мягким контрастом, чтобы разбавить однотонный фон без визуального шума для игрока.
  - Соблюдены ограничения производительности и стиля: без тяжёлых CSS/Canvas фильтров размытия и `ctx.filter`.

---

## 5. Исправление экрана «Изменить игру» (OpenRouter 404, фолбэки и UI)

- **Файлы:**
  - `.env.example`, `docker-compose.yml`, `backend/src/config.ts`
  - `backend/src/services/llmClient.ts`
  - `backend/src/app.ts`
  - `backend/src/services/gameReviser.ts`
  - `frontend/src/features/catalog/PlayPage.tsx`
  - `frontend/src/styles/theme.css`
- **Что сделано:**
  - Модель по умолчанию обновлена на `deepseek/deepseek-v4.1-flash-1017` с автоматическим фолбэком (`deepseek/deepseek-v4.1-flash`, `openrouter/auto`) при ошибках провайдера (включая HTTP 404).
  - Сырые JSON-ошибки API заменены на понятные русскоязычные сообщения с флагом `retryable: true`.
  - В CSS (`theme.css`) добавлен `min-width: 0` и корректный перенос строк, чтобы текст ошибки не обрезался за пределами рамки модального окна.
  - Доработана детерминированная офлайн-обработка отрицаний и быстрых чипов в `gameReviser.ts`.

---

## 6. Перегенерация 6 стартовых уровней и E2E-покрытие

- **Файлы:**
  - `shared/src/fixtures/sampleGames.ts`
  - `shared/src/__tests__/schemas.test.ts`
  - `e2e/` (новый независимый набор из 97 тестов и `e2e/vitest.e2e.config.ts`)
  - Обновление тестов в `backend/src/__tests__/` (`aiPipeline.test.ts`, `aiRoutes.test.ts`, `backendAuditFixes.test.ts`, `stickerPipeline.test.ts`, `themes.test.ts`), `frontend/src/engine/__tests__/stickerEngine.test.ts`, `frontend/src/features/__tests__/t9.test.ts`
- **Что сделано:**
  - Пересозданы все 6 системных стартовых уровней с актуальным `bossSvg` и `hp: 8` на 3-м акте; пересижена локальная БД `data/app.sqlite` (все 14 пользовательских несистемных игр сохранены нетронутыми).
  - Удалены 2 оставшихся литерала эмодзи в `backendAuditFixes.test.ts` и `themes.test.ts`.
  - Добавлен независимый E2E-набор в `e2e/` на 97 тестов (`tier1` — 40, `tier2` — 40, `tier3` — 10, `tier4` — 7).

---

## 7. Результаты верификации

- `npm run build` (Node 22): **успешно (exit code 0)**.
- `npm test`: **213 / 213 тестов пройдено** (`shared`: 26/26, `backend`: 123/123, `frontend`: 64/64).
- `npx tsx backend/src/eval/runGeneratorEval.ts`: **30 / 30 (100%)**, `0` ошибок по всем 20 метрикам (`bossVerticalWalls: 0`, `repairedActsCount: 0`, `actsMissingMandatoryParkour: 0`).
- `npx vitest run --config e2e/vitest.e2e.config.ts --reporter=verbose`: **97 / 97 тестов пройдено** (`tier1`: 40/40, `tier2`: 40/40, `tier3`: 10/10, `tier4`: 7/7).
- Живые серверы (`3001`, `5173`, `5174`): отвечают `200 OK`, `GET /api/games/sample-sticker-shark-sneakers` возвращает `hasBossSvg: True` и структуру актов `[(0, 'run', 4560, None), (1, 'obby', 5225, None), (2, 'boss', 1120, 8)]`.

---

## 8. Предпоказный полишинг, ревью кода и сверка с кейсом

- **Чистая плоская арена босса и ребаланс боя:**
  - В `stickerPlatformerBuilder.ts` (`buildBossAct`) и в рантайме (`physics.ts`, `vectorRenderer.ts`) босс-арена сведена к чистой ровной площадке пола без платформ, батутов, потоков, шипов, `?`-блоков, метеоров и бонусных блоков 2-й фазы (`spawnPhase2BonusQBlock` удалён).
  - Скорости атак и снарядов боссов снижены на ~20%, интервалы отдыха и телеграфы увеличены на ~35–40%, высота парения `swoop`-босса опущена (`b.baseY - 148`) для уверенного прохождения на ровной арене (HP сохранено `6 / 8 / 10`).
- **Пушки, враги-стрелки и разделение врагов с ключами:**
  - В `stickerPlatformerBuilder.ts` и `physics.ts` исключено наложение врагов на ключи.
  - Для пушек (`cannon`) и врагов-стрелков (`shooter`) добавлено вертикальное ограничение по `Y` (`<= 170px`) и остановка вражеских снарядов о сплошные стены и ящики; в `vectorRenderer.ts` повышена контрастность пушек и добавлен видимый бластер врагам-стрелкам.
- **Стабильность генерации и правок (`reviseGame` / `stickerPlatformerValidator.ts`):**
  - В `gameReviser.ts` добавлена защита неизменяемой структуры (`preserveUnrequestedStructure`), сужен триггер `hasBreakables` (исключены ложные срабатывания на слово «блок»), сохранение `prevSeed` для косметических правок и подбор чистого `seed` с минимумом ремонтных мостов.
  - В `stickerPlatformerValidator.ts` усилен `hasRepairSpotConflict` и учёт `addedBridgesCount`.
- **Сверка с кейсом и финальная проверка:**
  - Подтверждено соответствие всем критериям кейса (полный цикл из 5 шагов, `ФТ-1`–`ФТ-7`, голосовой ввод без клавиатуры, воспроизводимый запуск и документация защиты).
  - Перегенерированы все 6 стартовых игр (`shared/src/fixtures/sampleGames.ts`, `bridges=0`), очищена локальная БД `data/app.sqlite` с сохранением 2 опубликованных игр `СуперТигр47`.
  - Финальный прогон: `npm run build` (`0`), **215 / 215** юнит-/интеграционных тестов (`shared`: 26, `backend`: 124, `frontend`: 65), **97 / 97** E2E-тестов и **30 / 30** идей `runGeneratorEval.ts` (`0` ошибок).
