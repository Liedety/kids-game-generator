# Результаты тестирования прототипа

Все проверки подтверждены автоматическими прогонами на объединённой ветке `main` (`npm run build` и `npm test`), проверкой валидности `docker compose config -q` и проверкой синхронизации Android-проекта `npx cap sync android`.

## Сводка автотестов (`npm test`)

- `@kids-game/shared` (`shared/src/__tests__/schemas.test.ts`): **3 / 3 пройдены**
- `@kids-game/backend` (7 тестовых файлов: `moderation.test.ts`, `aiPipeline.test.ts`, `themes.test.ts`, `auth.test.ts`, `catalog.test.ts`, `aiRoutes.test.ts`, `e2eCycle.test.ts`): **40 / 40 пройдены**
- `@kids-game/frontend` (4 тестовых файла: `engine.test.ts`, `t6.test.ts`, `t9.test.ts`, `pwaConfig.test.ts`): **16 / 16 пройдены**
- **Итого:** **59 / 59 тестов пройдены**, сборка `npm run build` (`shared`, `backend`, `frontend` + PWA) завершена с кодом `0`.

---

## Таблица «Проверка — Ожидание — Результат»

| № | Проверка | Ожидание | Результат | Подтверждение (тест / файл) |
| :--- | :--- | :--- | :--- | :--- |
| 1 | Два разных запроса (разные темы, герои и цели) | Создаются различающиеся игры (режим, карта/препятствия, цели, палитра, спрайты), а не только заголовок (`ФТ-2`, `ФТ-4`) | **Пройдено:** `gameGenerator` создаёт независимые `platformer`, `topdown` и `arcade` уровни с разными спрайтами, палитрами и целями | `backend/src/__tests__/aiPipeline.test.ts` (`generates all 3 modes...`) |
| 2 | Прохождение игры и завершение (победа / поражение) | Игра запускается, решения и управление меняют состояние; есть победа и поражение (`ФТ-3`) | **Пройдено:** симуляция всех 3 режимов (`PlatformerMode`, `TopDownMode`, `ArcadeMode`) доводит уровень до победы, переходов или поражения | `frontend/src/engine/__tests__/engine.test.ts` |
| 3 | ИИ-редактирование существующей игры (`v1 -> v2`) | Правка параметров или текстового пожелания меняет игру и сохраняет новую версию (`ФТ-3`) | **Пройдено:** `POST /api/games/:id/revise` обновляет `version` с `1` до `2`, сохраняет `lastChangeSummary`, изменения отражаются в `GET /api/games/:id` и каталоге | `backend/src/__tests__/aiRoutes.test.ts`, `backend/src/__tests__/e2eCycle.test.ts` |
| 4 | Сбой, таймаут или битый JSON от LLM | Приложение не падает, версия `v1` сохраняется, возвращается понятная ошибка с `retryable: true` (`ФТ-2`) | **Пройдено:** ретраи чинят битый JSON; при таймауте или `x-simulate-llm-error` (при `ALLOW_TEST_HEADERS=true`) возвращается `504`/`502` с `retryable: true`, а `v1` в БД остаётся целой | `backend/src/__tests__/aiPipeline.test.ts`, `backend/src/__tests__/e2eCycle.test.ts` |
| 5 | Попытка публикации с контактами, ссылкой или запрещённым словом | Неподходящий текст блокируется и не попадает в общую ленту (`ФТ-6`) | **Пройдено:** модерация отклоняет телефоны, email, URL, `@`-хэндлы, обфускацию гомоглифами и вложенные нарушения в `npc.hintText` (`422 MODERATION_REJECTED`), статус остаётся `draft` | `backend/src/__tests__/moderation.test.ts`, `backend/src/__tests__/catalog.test.ts`, `backend/src/__tests__/e2eCycle.test.ts` |
| 6 | Публикация и запуск игры другим пользователем (второй аккаунт / устройство) | Игра сохраняется в общей SQLite БД, появляется в каталоге и запускается другим игроком с ростом счётчика (`ФТ-5`) | **Пройдено:** Игрок Б находит игру Игрока А через `GET /api/catalog`, запускает (`playsCount` увеличивается), ставит лайк (`likedByMe: true`), данные переживают перезапуск SQLite | `backend/src/__tests__/catalog.test.ts`, `backend/src/__tests__/e2eCycle.test.ts` |
| 7 | Расширение тем без переделки приложения | Новый JSON-файл в `config/themes/` подхватывается автоматически (`ФТ-7`) | **Пройдено:** `themeLoader` динамически загружает новый JSON-файл темы без изменения кода; `GET /api/themes` отдаёт обновлённый список | `backend/src/__tests__/themes.test.ts`, `backend/src/__tests__/e2eCycle.test.ts` |
| 8 | Голосовой ввод идеи игры (бонус) | Короткая фраза распознаётся в текст и заполняет тему и цель игры с сохранением текстового ввода | **Пройдено:** `POST /api/voice/parse-idea` принимает multipart-аудио, извлекает `{themeId, customTheme, hero, goal}` и модерирует текст; на клиенте проверен локальный fallback парсера | `backend/src/__tests__/aiRoutes.test.ts`, `backend/src/__tests__/e2eCycle.test.ts`, `frontend/src/features/__tests__/t6.test.ts` |
| 9 | Вход без PII и перенос профиля на второе устройство | Вход по нику без email/телефона; перенос по 5-мин одноразовому коду/QR (`ФТ-1`) | **Пройдено:** дубликаты ников отклоняются (`409` + подсказки), хранятся только SHA-256 хэши токенов, 5-мин код переноса срабатывает строго 1 раз и защищён rate-limit | `backend/src/__tests__/auth.test.ts`, `backend/src/__tests__/e2eCycle.test.ts`, `frontend/src/features/__tests__/t6.test.ts` |
