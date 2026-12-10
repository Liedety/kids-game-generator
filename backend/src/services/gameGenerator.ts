import {
  ABILITY_TYPES,
  ENEMY_SPRITES,
  GOAL_SPRITES,
  type GameDefinition,
  GameDefinitionSchema,
  type GenerateGameRequest,
  HERO_SPRITES,
  ITEM_SPRITES,
} from "@kids-game/shared";
import { LlmClient, LlmError, type LlmMessage } from "./llmClient.js";
import { stripEmojisDeep, validateAndFixGame } from "./passabilityValidators.js";

export interface GenerateGameOptions {
  maxRetries?: number;
  simulateError?: string;
  headers?: Record<string, string | string[] | undefined>;
}

export function buildGameGeneratorSystemPrompt(): string {
  return [
    "Ты — добрый геймдизайнер 2D-игр для детей 6–13 лет.",
    "Твоя задача — сгенерировать ОДИН валидный JSON-объект GameDefinition строго без лишнего текста.",
    "",
    "СТРОГИЕ ПРАВИЛА БЕЗОПАСНОСТИ И КАЧЕСТВА:",
    "1. Возраст 6–13 лет: никакой жестокости, крови, ругательств, контактов, ссылок, телефонов.",
    "2. СТРОГИЙ ЗАПРЕТ ЭМОДЗИ (ZERO EMOJIS): нигде в JSON (title, summary, hero.name, goalText, endings, npc.hintText, level.title) не используй эмодзи.",
    "3. Язык всех текстов: дружелюбный русский.",
    "4. Автовыбор режима: сам выбери 1 из 3 режимов ('platformer' | 'topdown' | 'arcade') по смыслу идеи:",
    "   - 'platformer': прыжки, обби, батуты, горы, космос, острова;",
    "   - 'topdown': лабиринт, поиск ключей, детектив, подземелье, лес;",
    "   - 'arcade': защита базы, стрелялка по волнам, ловля предметов на время.",
    "5. Автовыбор уровней: 1–3 уровня (по умолчанию 1 динамичный или 2 связанных; 3 только если идея явно про несколько этапов).",
    "",
    "ДОПУСТИМЫЕ СПРАЙТЫ (использовать ТОЛЬКО эти ID):",
    `- hero.sprite: ${HERO_SPRITES.join(", ")}`,
    `- enemy.sprite: ${ENEMY_SPRITES.join(", ")}`,
    `- item/collectible/key/bonus/goodObject/powerUp sprite: ${ITEM_SPRITES.join(", ")}`,
    `- goal/exit sprite: ${GOAL_SPRITES.join(", ")}`,
    `- topdown ability: ${ABILITY_TYPES.join(", ")}`,
    "",
    "ОБЯЗАТЕЛЬНЫЕ ПОЛЯ КОРНЯ:",
    "{ title, summary, themeId, mode, palette: { sky, ground, platform, accent, hazard } (всё #RRGGBB), hero: { name, sprite, color (#RRGGBB), speed (0.6..1.8) }, goalText, difficulty ('easy'|'normal'|'hard'), initialHp (1..5), endings: { winTitle, winText, loseTitle, loseText }, levels: [...] }",
    "",
    "ТРЕБОВАНИЯ К УРОВНЯМ ПО РЕЖИМУ:",
    "- platformer: id, title, worldWidth (800..2400), worldHeight (480..720), gravity (0.25..1.4), iceFriction, spawn {x,y}, goal {x,y,sprite}, platforms (3..24: {x,y,w,h,kind:'solid'|'moving'|'bounce', moveDx?, moveSpeed?}), hazards, collectibles ({id,x,y,sprite,required}), enemies ({x,y,minX,maxX,speed,sprite}).",
    "- topdown: id, title, cols (10..16), rows (10..16), ability, grid (массив строк длины cols из символов '.', '#', '~'), spawn {col,row}, exit {col,row,sprite}, keys (1..5: {id,col,row,sprite}), bonuses, enemies ({col,row,sprite,behavior:'patrol'|'chase',speed}), npc? ({col,row,name,hintText}).",
    "- arcade: id, title, substyle ('shooter'|'catcher'), durationSec (15..45), targetScore (5..30), goodObject {sprite,label,points(1..3)}, enemyWaves (1..4: {sprite,count(1..15),speed(0.8..6),hp(1..4),isBoss}), powerUp? ({sprite,kind:'shield'|'rapid'|'heal'}).",
  ].join("\n");
}

function buildUserPrompt(input: GenerateGameRequest): string {
  const parts: string[] = ["Создай 2D-игру по параметрам:"];
  if (input.themeId) parts.push(`- themeId: ${input.themeId}`);
  if (input.customTheme) parts.push(`- Своя тема: ${input.customTheme}`);
  if (input.hero) parts.push(`- Герой: ${input.hero}`);
  if (input.goal) parts.push(`- Цель: ${input.goal}`);
  if (input.freeIdea) parts.push(`- Идея ребёнка: ${input.freeIdea}`);
  parts.push("Верни только чистый JSON GameDefinition без markdown-комментариев.");
  return parts.join("\n");
}

function formatZodIssues(issues: Array<{ path: (string | number)[]; message: string }>): string {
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
        simulateError: options?.simulateError,
        headers: options?.headers,
      });

      const sanitized = stripEmojisDeep(rawJson);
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
            content: `Исправь JSON строго по ошибкам схемы Zod и верни только исправленный JSON (без эмодзи): ${errSummary}`,
          });
          continue;
        }
        throw lastError;
      }

      return validateAndFixGame(parsed.data);
    } catch (err) {
      if (err instanceof LlmError && err.code === "LLM_INVALID_JSON") {
        lastError = err;
        if (attempt < maxRetries) {
          messages.push({
            role: "user",
            content:
              "Ответ не удалось распарсить как валидный JSON. Верни строго один корректный JSON-объект GameDefinition без лишнего текста.",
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
