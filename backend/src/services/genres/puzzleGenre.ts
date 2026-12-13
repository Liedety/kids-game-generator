import {
  BACKDROP_TYPES,
  BG_MOTIF_TYPES,
  BIOME_TYPES,
  HAZARD_STYLE_TYPES,
  HERO_ACCESSORY_TYPES,
  HERO_HAT_TYPES,
  HERO_SPRITES,
  PROP_STYLE_TYPES,
  PUZZLE_CRATE_STYLES,
  PUZZLE_GRID_SIZES,
  PUZZLE_MECHANICS,
  PuzzleBlueprintSchema,
  TILE_STYLE_TYPES,
  WEATHER_TYPES,
  type GameDefinition,
  type GenerateGameRequest,
  type ReviseGameRequest,
  type ThemeConfig,
} from "@kids-game/shared";
import { buildPuzzleFromBlueprint, generateFreshSeed } from "../builders/index.js";
import { validateAndSanitizePuzzleGame } from "../puzzleValidator.js";
import {
  applySharedRevisionFields,
  buildCreativeDirectorBrief,
  buildRevisionEditsLines,
  formatZodIssues,
  normalizeGenerateCoverArt,
} from "./helpers.js";
import type {
  BlueprintParseResult,
  GenreHandler,
  GenrePrompts,
  PreparedRevisionPrompts,
} from "./types.js";

const RUSSIAN_ONLY_RULE =
  "Все пользовательские тексты (title, summary, introLine, victoryLine, rooms[].name, hero.name, controlsHint) пиши СТРОГО НА РУССКОМ ЯЗЫКЕ (кириллица), без английских слов и без эмодзи.";

export function buildPuzzleGeneratorSystemPrompt(themeConfig?: ThemeConfig): string {
  const lines: string[] = [
    "Ты — геймдизайнер 16-битных головоломок (сокобан в духе Game Boy Color) для детей 6–13 лет.",
    "Твоя задача — превратить идею ребёнка в компактный сценарий PuzzleBlueprint (4–6 комнат на одном экране без скролла) и вернуть СТРОГО ОДИН валидный JSON-объект без пояснений вокруг.",
    "",
    "КАТАЛОГ ВАЛИДНЫХ ЗНАЧЕНИЙ:",
    `- hero.sprite: ${HERO_SPRITES.join(", ")}`,
    `- hero.hat: ${HERO_HAT_TYPES.join(", ")}`,
    `- hero.accessory: ${HERO_ACCESSORY_TYPES.join(", ")} + hero.accessoryColor (#RRGGBB)`,
    `- crateStyle (вид тематических ящиков): ${PUZZLE_CRATE_STYLES.join(", ")}`,
    `- rooms[].gridSize: ${PUZZLE_GRID_SIZES.join(", ")}`,
    `- rooms[].mechanics: ${PUZZLE_MECHANICS.join(", ")} (ice=лёд, key_door=ключ и ворота, cracked=хрупкий пол)`,
    `- rooms[].biome: ${BIOME_TYPES.join(", ")}`,
    `- rooms[].weather: ${WEATHER_TYPES.join(", ")} (для indoor_wall ставь "none")`,
    `- rooms[].visualStyle: backdrop (${BACKDROP_TYPES.join("|")}), bgMotif (${BG_MOTIF_TYPES.join("|")}), tileStyle (${TILE_STYLE_TYPES.join("|")}), propStyle (${PROP_STYLE_TYPES.join("|")}), hazardStyle (${HAZARD_STYLE_TYPES.join("|")})`,
    "",
    "ПРАВИЛА:",
    "1. Сделай от 4 до 6 комнат с нарастающей сложностью (crateCount: 2..4, на последних комнатах 12x8 и комбинация механик).",
    "2. Обязательно заполни introLine и victoryLine (до 70 символов каждое, без эмодзи и строго на русском).",
    `3. ${RUSSIAN_ONLY_RULE}`,
    "4. Безопасность для детей: никакой жестокости, контактов, ссылок или телефонов.",
    "",
    "СХЕМА JSON (PuzzleBlueprint):",
    '{ "mode":"puzzle", "title":"...", "summary":"...", "introLine":"...", "victoryLine":"...", "genre":"Головоломка", "themeId":"detectives", "accentColor":"#E5B24C", "controlsHint":"Крестовина — шаг, A — подсказка, B — отмена", "difficulty":"normal", "crateStyle":"book", "palette":{"sky":"#3B2E26","ground":"#6B4E38","platform":"#8C684C","accent":"#E5B24C","hazard":"#C9483B"}, "hero":{"name":"Лисёнок","sprite":"fox","hat":"none","accessory":"glasses","accessoryColor":"#E5B24C","color":"#E07A38","speed":76,"jumpForce":150,"gravity":320,"maxJumps":1,"dashEnabled":false,"action":"dash"}, "rooms":[ {"name":"Зал книг","biome":"castle","weather":"none","gridSize":"10x7","crateCount":2,"mechanics":[]}, {"name":"Ледяной коридор","biome":"snow","weather":"snow","gridSize":"10x7","crateCount":2,"mechanics":["ice"]}, {"name":"Комната ключа","biome":"castle","weather":"none","gridSize":"10x7","crateCount":2,"mechanics":["key_door"]}, {"name":"Тайный архив","biome":"castle","weather":"none","gridSize":"12x8","crateCount":3,"mechanics":["cracked"]} ] }',
  ];

  if (themeConfig) {
    lines.push(
      "",
      `ВЫБРАННАЯ ТЕМА (${themeConfig.id} — ${themeConfig.title}):`,
      `- Описание: ${themeConfig.description}`,
      `- Рекомендуемый accentColor: ${themeConfig.accentColor}`,
      `- Рекомендуемая палитра: ${JSON.stringify(themeConfig.palette)}`
    );
  }
  return lines.join("\n");
}

function buildPuzzleUserPrompt(input: GenerateGameRequest): string {
  const parts: string[] = [
    "Создай 16-битную головоломку (сокобан, mode='puzzle') по идее ребёнка:",
  ];
  if (input.freeIdea) parts.push(`- Главная идея ребёнка: ${input.freeIdea}`);
  if (input.customTheme) parts.push(`- Мир / тема: ${input.customTheme}`);
  if (input.themeId && input.themeId !== "custom") parts.push(`- themeId: ${input.themeId}`);
  if (input.hero) parts.push(`- Главный герой: ${input.hero}`);
  if (input.goal) parts.push(`- Цель игры: ${input.goal}`);
  if (input.difficulty) parts.push(`- Сложность: ${input.difficulty}`);
  parts.push(buildCreativeDirectorBrief("puzzle", input));
  parts.push(
    "Сделай 4–6 разнообразных комнат (чередуй ice, key_door, cracked), подбери тематический crateStyle (chest, battery, book, crystal, barrel), экипировку героя и заполни introLine и victoryLine строго на русском языке без эмодзи."
  );
  return parts.join("\n");
}

export function buildPuzzleReviserSystemPrompt(): string {
  return [
    "Ты — ИИ-редактор 16-битных головоломок (PuzzleBlueprint) для детей 6–13 лет.",
    "Верни СТРОГО один JSON-объект:",
    '{ "blueprint": <PuzzleBlueprint>, "changeSummary": "<1 короткое предложение на русском о том, что изменилось>" }',
    "",
    "ПОЛНЫЙ КАТАЛОГ ПОЛЕЙ PuzzleBlueprint:",
    `- hero.sprite: ${HERO_SPRITES.join(", ")}`,
    `- hero.hat: ${HERO_HAT_TYPES.join(", ")}`,
    `- hero.accessory: ${HERO_ACCESSORY_TYPES.join(", ")}`,
    `- crateStyle: ${PUZZLE_CRATE_STYLES.join(", ")}`,
    `- rooms[] (4–6 комнат): name, biome (${BIOME_TYPES.join(", ")}), weather (${WEATHER_TYPES.join(", ")}), gridSize (${PUZZLE_GRID_SIZES.join(", ")}), crateCount (2..4), mechanics (${PUZZLE_MECHANICS.join(", ")})`,
    `- visualStyle: backdrop (${BACKDROP_TYPES.join("|")}), bgMotif (${BG_MOTIF_TYPES.join("|")}), tileStyle (${TILE_STYLE_TYPES.join("|")}), propStyle (${PROP_STYLE_TYPES.join("|")}), hazardStyle (${HAZARD_STYLE_TYPES.join("|")})`,
    "- palette: { sky, ground, platform, accent, hazard } (цвета #RRGGBB)",
    "",
    RUSSIAN_ONLY_RULE,
    "Меняй только то, о чём попросил ребёнок, сохраняя остальные поля.",
  ].join("\n");
}

function didPuzzleStructureChange(
  nextObj: Record<string, unknown>,
  prev: NonNullable<GameDefinition["puzzleBlueprint"]>
): boolean {
  if (nextObj.difficulty !== undefined && nextObj.difficulty !== prev.difficulty) {
    return true;
  }
  if (!Array.isArray(nextObj.rooms)) {
    return false;
  }
  if (nextObj.rooms.length !== prev.rooms.length) {
    return true;
  }
  for (let i = 0; i < nextObj.rooms.length; i += 1) {
    const nr = nextObj.rooms[i] as Record<string, unknown> | null;
    const pr = prev.rooms[i];
    if (!nr || typeof nr !== "object") return true;
    if (nr.gridSize !== undefined && nr.gridSize !== pr.gridSize) return true;
    if (nr.crateCount !== undefined && nr.crateCount !== pr.crateCount) return true;
    if (Array.isArray(nr.mechanics)) {
      const nextMech = [...nr.mechanics].map(String).sort().join(",");
      const prevMech = [...pr.mechanics].map(String).sort().join(",");
      if (nextMech !== prevMech) return true;
    }
  }
  return false;
}

export const puzzleGenreHandler: GenreHandler = {
  mode: "puzzle",
  labelGenitive: "головоломки",
  blueprintName: "PuzzleBlueprint",
  defaultReviseSummary: "Головоломка обновлена",
  generateInvalidJsonHint: "валидный JSON PuzzleBlueprint для головоломки",

  buildGeneratorPrompts(
    input: GenerateGameRequest,
    themeConfig?: ThemeConfig
  ): GenrePrompts {
    return {
      systemPrompt: buildPuzzleGeneratorSystemPrompt(themeConfig),
      userPrompt: buildPuzzleUserPrompt(input),
    };
  },

  buildReviserPrompts(
    snapshot: GameDefinition,
    input: ReviseGameRequest
  ): PreparedRevisionPrompts {
    const edits = buildRevisionEditsLines(input);
    const hasBlueprint = Boolean(snapshot.puzzleBlueprint);
    return {
      systemPrompt: buildPuzzleReviserSystemPrompt(),
      userPrompt: [
        "Пожелания ребёнка:",
        ...edits,
        "",
        "Текущая головоломка:",
        JSON.stringify(snapshot.puzzleBlueprint ?? snapshot),
      ].join("\n"),
      maxTokens: hasBlueprint ? 3200 : 6000,
      hasBlueprint,
      expectedShapeHint: '{ "blueprint": <PuzzleBlueprint>, "changeSummary": "..." }',
    };
  },

  extractBlueprint(definition: GameDefinition): unknown | undefined {
    return definition.puzzleBlueprint;
  },

  isBlueprintGeneratePayload(_sanitized: unknown): boolean {
    return true;
  },

  parseAndBuildGenerateBlueprint(
    sanitized: unknown,
    input: GenerateGameRequest
  ): BlueprintParseResult {
    if (sanitized && typeof sanitized === "object" && !Array.isArray(sanitized)) {
      const obj = sanitized as Record<string, unknown>;
      obj.mode = "puzzle";
      normalizeGenerateCoverArt(obj, input.coverArt);
    }
    const parsed = PuzzleBlueprintSchema.safeParse(sanitized);
    if (parsed.success) {
      const built = buildPuzzleFromBlueprint({
        ...parsed.data,
        seed: generateFreshSeed(),
      });
      return {
        ok: true,
        definition: validateAndSanitizePuzzleGame(built),
      };
    }
    const errorSummary = formatZodIssues(parsed.error.issues);
    return {
      ok: false,
      errorSummary,
      errorMessage: `Сценарий головоломки не прошёл проверку схемы: ${errorSummary}`,
      retryPrompt: `Исправь JSON сценария PuzzleBlueprint по ошибкам схемы Zod и верни строго один корректный JSON без эмодзи: ${errorSummary}`,
    };
  },

  parseAndBuildReviseBlueprint(
    sanitized: unknown,
    snapshot: GameDefinition
  ): BlueprintParseResult {
    if (sanitized && typeof sanitized === "object" && !Array.isArray(sanitized)) {
      const obj = sanitized as Record<string, unknown>;
      obj.mode = "puzzle";
      applySharedRevisionFields(obj, snapshot);
      if (snapshot.puzzleBlueprint) {
        if (didPuzzleStructureChange(obj, snapshot.puzzleBlueprint)) {
          obj.seed = generateFreshSeed();
        } else if (obj.seed === undefined && snapshot.puzzleBlueprint.seed !== undefined) {
          obj.seed = snapshot.puzzleBlueprint.seed;
        }
      }
    }
    const parsed = PuzzleBlueprintSchema.safeParse(sanitized);
    if (parsed.success) {
      const built = buildPuzzleFromBlueprint(parsed.data);
      return {
        ok: true,
        definition: validateAndSanitizePuzzleGame(built),
      };
    }
    const errorSummary = formatZodIssues(parsed.error.issues);
    return {
      ok: false,
      errorSummary,
      errorMessage: `Обновлённая головоломка не прошла проверку схемы: ${errorSummary}`,
      retryPrompt: `Исправь JSON сценария PuzzleBlueprint по ошибкам схемы Zod: ${errorSummary}`,
    };
  },

  validateDefinition(definition: GameDefinition): GameDefinition {
    return validateAndSanitizePuzzleGame(definition);
  },
};
