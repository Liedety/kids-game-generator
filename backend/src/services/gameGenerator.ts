import {
  COVER_ART_IDS,
  type GameDefinition,
  GameDefinitionSchema,
  type GenerateGameRequest,
} from "@kids-game/shared";
import { LlmClient, LlmError, type LlmMessage } from "./llmClient.js";
import {
  stripEmojisDeep,
  validateAndSanitizeHtmlGame,
} from "./htmlGameValidator.js";

export interface GenerateGameOptions {
  maxRetries?: number;
  simulateError?: string;
  headers?: Record<string, string | string[] | undefined>;
}

const VALID_COVER_ARTS = new Set<string>(COVER_ART_IDS);

export function buildGameGeneratorSystemPrompt(): string {
  return [
    "Ты — талантливый разработчик весёлых мобильных мини-игр на HTML5 Canvas для детей 6–13 лет.",
    "Твоя задача — придумать ОРИГИНАЛЬНУЮ, захватывающую игру ровно по идее ребёнка и вернуть ОДИН валидный JSON-объект GameDefinition без лишнего текста вокруг.",
    "",
    "ФОРМАТ JSON-ОТВЕТА:",
    "{",
    '  "mode": "html5",',
    '  "title": "Короткое весёлое название (2–4 слова на русском)",',
    '  "summary": "Понятное описание игры в 1 предложении на русском",',
    '  "genre": "Жанр одним-двумя словами (напр.: Ловилка, Раннер, Головоломка, Башня, Гонки, Защита, Прыгалка, Кликер)",',
    '  "themeId": "custom или themeId из запроса",',
    '  "accentColor": "#RRGGBB яркий конфетный цвет карточки",',
    '  "controlsHint": "Короткая подсказка управления на русском",',
    '  "difficulty": "easy | normal | hard",',
    '  "htmlCode": "<!doctype html>...полностью автономная HTML5 Canvas игра..."',
    "}",
    "",
    "ТРЕБОВАНИЯ К htmlCode (ОБЯЗАТЕЛЬНО):",
    "1. Чистый автономный HTML5-документ с <canvas> на весь экран (window.innerWidth x window.innerHeight + window.addEventListener('resize', ...) + учёт devicePixelRatio).",
    "2. Никаких внешних ссылок, CDN, картинок по URL, шрифтов по URL, fetch/XMLHttpRequest/WebSocket/iframe/eval/localStorage/alert/prompt.",
    "3. ПОЛНЫЙ ЗАПРЕТ ЭМОДЗИ (ZERO EMOJIS): нигде в текстах, заголовках и htmlCode не используй символы эмодзи! Рисуй персонажей, еду, звёзды, сердечки, препятствия и взрывы красивыми формами Canvas 2D (ctx.arc, ctx.roundRect, градиенты, тени, частицы).",
    "4. Дружелюбный дизайн: плавная анимация на requestAnimationFrame(dt), приятная графика, всплывающие +1 очко, частицы при сборе/попадании, понятный HUD (счёт и сердечки/время) на русском и кнопка/тап «Ещё раз» после проигрыша или победы.",
    "5. Двойное управление: сенсорный экран/мышь (pointerdown / pointermove) И клавиатура (стрелки / WASD / Пробел), чтобы удобно игралось и на телефоне, и на компьютере. Добавь css touch-action: none; на canvas.",
    "6. Звуки: вызывай встроенный синтезатор window.GameKit?.sfx('jump'|'coin'|'pop'|'hit'|'win'|'lose'|'tap') и window.GameKit?.reportScore?.(score) — не пиши лишний тяжёлый аудиокод с нуля.",
    "7. Сразу в бой: игра должна запускаться сразу (или с одной огромной кнопки «ИГРАТЬ» по центру) без скучных текстовых меню.",
    "8. Безопасность для детей 6–13 лет: никакой крови, жестокости, мата, контактов, ссылок или телефонов.",
  ].join("\n");
}

function buildUserPrompt(input: GenerateGameRequest): string {
  const parts: string[] = ["Создай оригинальную HTML5 Canvas игру по запросу ребёнка:"];
  if (input.freeIdea) parts.push(`- Главная идея ребёнка: ${input.freeIdea}`);
  if (input.customTheme) parts.push(`- Мир / тема: ${input.customTheme}`);
  if (input.themeId && input.themeId !== "custom") parts.push(`- themeId: ${input.themeId}`);
  if (input.hero) parts.push(`- Главный герой: ${input.hero}`);
  if (input.goal) parts.push(`- Цель игры: ${input.goal}`);
  parts.push(
    "Помни: никаких эмодзи, никаких внешних ссылок, игра должна сразу отлично работать на мобильном и ПК. Верни строго один JSON-объект."
  );
  return parts.join("\n");
}

function formatZodIssues(
  issues: Array<{ path: (string | number)[]; message: string }>
): string {
  return issues
    .slice(0, 8)
    .map((i) => `${i.path.join(".") || "root"}: ${i.message}`)
    .join("; ");
}

export async function generateGame(
  input: GenerateGameRequest,
  llmClient: LlmClient,
  options?: GenerateGameOptions
): Promise<GameDefinition> {
  const maxRetries = options?.maxRetries ?? llmClient.config.maxRetries;
  const messages: LlmMessage[] = [
    { role: "system", content: buildGameGeneratorSystemPrompt() },
    { role: "user", content: buildUserPrompt(input) },
  ];

  let lastError: LlmError | undefined;

  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    try {
      const rawJson = await llmClient.chatJson<unknown>(messages, {
        expectJson: true,
        disableReasoning: true,
        maxTokens: 12000,
        temperature: 0.65,
        simulateError: options?.simulateError,
        headers: options?.headers,
      });

      const sanitized = stripEmojisDeep(rawJson);
      if (sanitized && typeof sanitized === "object" && !Array.isArray(sanitized)) {
        const obj = sanitized as Record<string, unknown>;
        if (!obj.mode) obj.mode = "html5";
        if (input.coverArt) {
          obj.coverArt = input.coverArt;
        } else if (
          obj.coverArt !== undefined &&
          obj.coverArt !== null &&
          !VALID_COVER_ARTS.has(String(obj.coverArt))
        ) {
          obj.coverArt = null;
        }
      }

      const parsed = GameDefinitionSchema.safeParse(sanitized);

      if (!parsed.success) {
        const errSummary = formatZodIssues(parsed.error.issues);
        lastError = new LlmError(
          "LLM_SCHEMA_VALIDATION",
          `Сгенерированная игра не прошла проверку схемы: ${errSummary}`,
          true,
          502
        );
        if (attempt < maxRetries) {
          messages.push({
            role: "assistant",
            content: JSON.stringify(rawJson).slice(0, 4000),
          });
          messages.push({
            role: "user",
            content: `Исправь JSON по ошибкам схемы Zod и верни строго один корректный JSON без эмодзи: ${errSummary}`,
          });
          continue;
        }
        throw lastError;
      }

      return validateAndSanitizeHtmlGame(parsed.data);
    } catch (err) {
      if (
        err instanceof LlmError &&
        (err.code === "LLM_INVALID_JSON" ||
          err.code === "LLM_EMPTY_RESPONSE" ||
          err.code === "LLM_HTML_SYNTAX_ERROR" ||
          err.code === "LLM_SECURITY_VALIDATION")
      ) {
        lastError = err;
        if (attempt < maxRetries) {
          messages.push({
            role: "user",
            content: `Предыдущий ответ содержит ошибку (${err.message}). Исправь код и верни строго один валидный JSON GameDefinition с чистым рабочим JS внутри <script> и без внешних ссылок.`,
          });
          continue;
        }
        throw err;
      }
      throw err;
    }
  }

  throw (
    lastError ??
    new LlmError(
      "LLM_GENERATION_FAILED",
      "Не удалось сгенерировать игру.",
      true,
      502
    )
  );
}

export class GameGenerator {
  constructor(private readonly llmClient: LlmClient) {}

  generate(
    input: GenerateGameRequest,
    options?: GenerateGameOptions
  ): Promise<GameDefinition> {
    return generateGame(input, this.llmClient, options);
  }
}
