import {
  BACKDROP_TYPES,
  BG_MOTIF_TYPES,
  BIOME_TYPES,
  ENEMY_SPRITES,
  HAZARD_STYLE_TYPES,
  HERO_ACCESSORY_TYPES,
  HERO_HAT_TYPES,
  HERO_SPRITES,
  PROJECTILE_KINDS,
  PROP_STYLE_TYPES,
  SHOOTER_BOSS_ATTACK_PATTERNS,
  SHOOTER_DROP_KINDS,
  SHOOTER_WAVE_PATTERNS,
  ShooterBlueprintSchema,
  TILE_STYLE_TYPES,
  WEATHER_TYPES,
  type GameDefinition,
  type GenerateGameRequest,
  type ReviseGameRequest,
  type ThemeConfig,
} from "@kids-game/shared";
import { buildShooterFromBlueprint, generateFreshSeed } from "../builders/index.js";
import { validateAndSanitizeShooterGame } from "../shooterValidator.js";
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

export function buildShooterGeneratorSystemPrompt(themeConfig?: ThemeConfig): string {
  const lines: string[] = [
    "Ты — геймдизайнер 16-битных аркадных волновых шутеров (Radiant-lite) для детей 6–13 лет в стиле Game Boy Color.",
    "Твоя задача — превратить идею ребёнка в компактный сценарий ShooterBlueprint (один экран 160x120, 5–7 нарастающих волн врагов + финальный босс) и вернуть СТРОГО ОДИН валидный JSON-объект без пояснений вокруг.",
    "",
    "КАТАЛОГ ВАЛИДНЫХ ЗНАЧЕНИЙ:",
    `- hero.sprite: ${HERO_SPRITES.join(", ")} (для космического мудреца отлично подходит "sage")`,
    `- hero.hat: ${HERO_HAT_TYPES.join(", ")}`,
    `- hero.accessory: ${HERO_ACCESSORY_TYPES.join(", ")} + hero.accessoryColor (#RRGGBB)`,
    `- hero.projectileKind / projectileKind: ${PROJECTILE_KINDS.join(", ")}`,
    `- weaponStyle: rapid | twin | heavy (rapid — быстрый одиночный, twin — двойной выстрел, heavy — мощный с двойным уроном)`,
    `- waves[].pattern: ${SHOOTER_WAVE_PATTERNS.join(", ")} (чередуй минимум 4 разные формации: wedge=клин, sine=волна, dive=пикирующие, diamond=ромб с лидером, pincer=два фланга, wall=линия-щит)`,
    `- waves[].enemySprite / boss.sprite: ${ENEMY_SPRITES.join(", ")}`,
    `- waves[].drop (опционально, 3-4 дропа за игру): ${SHOOTER_DROP_KINDS.join(", ")}`,
    `- boss.attackPattern: ${SHOOTER_BOSS_ATTACK_PATTERNS.join(", ")} (spread=веер, aimed=прицельный залп, rain=вертикальный дождь, burst=короткая очередь)`,
    `- biome: ${BIOME_TYPES.join(", ")}`,
    `- weather: ${WEATHER_TYPES.join(", ")}`,
    `- visualStyle: backdrop (${BACKDROP_TYPES.join("|")}), bgMotif (${BG_MOTIF_TYPES.join("|")}), tileStyle (${TILE_STYLE_TYPES.join("|")}), propStyle (${PROP_STYLE_TYPES.join("|")}), hazardStyle (${HAZARD_STYLE_TYPES.join("|")})`,
    "",
    "ПРАВИЛА:",
    "1. Сделай от 5 до 7 волн (count: 3..8, speed: 24..46, fireRate: 0.25..0.85) и финального босса (hp: 8..18, speed: 24..40, fireRate: 0.7..1.2, attackPattern под биому/теме).",
    "2. Обязательно заполни introLine и victoryLine (до 70 символов каждое, без эмодзи). Все пользовательские тексты (title, summary, introLine, victoryLine, hero.name, boss.name, controlsHint) пиши СТРОГО НА РУССКОМ ЯЗЫКЕ (кириллица), без английских слов.",
    "3. СТРОГИЙ ЗАПРЕТ ЭМОДЗИ (ZERO EMOJIS): никаких эмодзи ни в тексте, ни в полях.",
    "4. Безопасность для детей: никакой жестокости, контактов, ссылок или телефонов.",
    "",
    "СХЕМА JSON (ShooterBlueprint):",
    '{ "mode":"shooter", "title":"...", "summary":"...", "introLine":"...", "victoryLine":"...", "genre":"Шутер", "themeId":"space", "accentColor":"#4ADE80", "controlsHint":"Влево/Вправо — манёвр, A — огонь, B — уворот", "difficulty":"normal", "palette":{"sky":"#0E1624","ground":"#243447","platform":"#3F5F73","accent":"#4ADE80","hazard":"#EF4444"}, "hero":{"name":"Пилот","sprite":"sage","hat":"none","accessory":"cape","accessoryColor":"#4ADE80","color":"#5FA848","speed":88,"jumpForce":150,"gravity":320,"maxJumps":1,"dashEnabled":true,"action":"shoot","projectileKind":"laser"}, "biome":"space", "weather":"stars", "visualStyle":{"backdrop":"space","bgMotif":"stars","tileStyle":"metal","propStyle":"monitors","hazardStyle":"electric"}, "projectileKind":"laser", "waves":[ {"pattern":"wedge","enemySprite":"ufo","count":5,"speed":30,"fireRate":0.35,"drop":"spread"}, {"pattern":"diamond","enemySprite":"meteor","count":5,"speed":32,"fireRate":0.3}, {"pattern":"pincer","enemySprite":"alien","count":5,"speed":34,"fireRate":0.4,"drop":"freeze"}, {"pattern":"wall","enemySprite":"ufo","count":6,"speed":32,"fireRate":0.45,"drop":"heart"}, {"pattern":"dive","enemySprite":"alien","count":6,"speed":36,"fireRate":0.5} ], "boss":{"name":"Командир","sprite":"ufo","hp":14,"speed":32,"fireRate":0.95,"attackPattern":"spread"} }',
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

export function pickSuggestedShooterWaveRhythm(
  waveCount = 5,
  rng: () => number = Math.random
): string[] {
  const pool = [...SHOOTER_WAVE_PATTERNS];
  for (let i = pool.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, Math.min(waveCount, pool.length));
}

function buildShooterUserPrompt(input: GenerateGameRequest): string {
  const suggestedWaves = pickSuggestedShooterWaveRhythm(6, Math.random);
  const parts: string[] = [
    "Создай аркадный волновой шутер (Radiant-lite, mode='shooter') по идее ребёнка:",
  ];
  if (input.freeIdea) parts.push(`- Главная идея ребёнка: ${input.freeIdea}`);
  if (input.customTheme) parts.push(`- Мир / тема: ${input.customTheme}`);
  if (input.themeId && input.themeId !== "custom") parts.push(`- themeId: ${input.themeId}`);
  if (input.hero) parts.push(`- Главный герой: ${input.hero}`);
  if (input.goal) parts.push(`- Цель игры: ${input.goal}`);
  if (input.difficulty) parts.push(`- Сложность: ${input.difficulty}`);
  parts.push(
    `- Рекомендуемый порядок формаций волн (можешь варьировать, не повторяй подряд): ${suggestedWaves.join(" -> ")}`
  );
  parts.push(buildCreativeDirectorBrief("shooter", input));
  parts.push(
    "Сделай 5–7 разнообразных волн (чередуй wedge, sine, dive, diamond, pincer, wall и разных врагов), расставь дропы spread/freeze/heart, добавь финального босса с подходящим attackPattern (spread/aimed/rain/burst), подбери герою экипировку и заполни introLine и victoryLine. Верни строго ОДИН JSON-объект без эмодзи."
  );
  return parts.join("\n");
}

export function buildShooterReviserSystemPrompt(): string {
  return [
    "Ты — ИИ-редактор аркадных волновых шутеров (Radiant-lite, ShooterBlueprint) для детей 6–13 лет.",
    "Верни СТРОГО один JSON-объект:",
    '{ "blueprint": <ShooterBlueprint>, "changeSummary": "<1 короткое предложение на русском о том, что изменилось>" }',
    "",
    "ПОЛНЫЙ КАТАЛОГ ПОЛЕЙ ShooterBlueprint:",
    `- hero.sprite: ${HERO_SPRITES.join(", ")}`,
    `- hero.hat: ${HERO_HAT_TYPES.join(", ")}`,
    `- hero.accessory: ${HERO_ACCESSORY_TYPES.join(", ")}`,
    "- hero.accessoryColor: #RRGGBB (контрастный цвет аксессуара)",
    "- hero.color: #RRGGBB (основной цвет героя)",
    `- hero.projectileKind: ${PROJECTILE_KINDS.join(", ")}`,
    "- weaponStyle: rapid | twin | heavy (стиль стрельбы: скорострельный, двойной или тяжёлый)",
    "- hero.customSpriteHalf (опционально): ровно 12 строк по 6 символов из [.1234] (левая половина 12x12, зеркалится). Используй ТОЛЬКО если ребёнок попросил экзотического героя, которого нет в hero.sprite.",
    `- biome: ${BIOME_TYPES.join(", ")}`,
    `- weather: ${WEATHER_TYPES.join(", ")}`,
    `- visualStyle: backdrop (${BACKDROP_TYPES.join("|")}), bgMotif (${BG_MOTIF_TYPES.join("|")}), tileStyle (${TILE_STYLE_TYPES.join("|")}), propStyle (${PROP_STYLE_TYPES.join("|")}), hazardStyle (${HAZARD_STYLE_TYPES.join("|")})`,
    "- palette: { sky, ground, platform, accent, hazard } (цвета #RRGGBB)",
    "- accentColor: #RRGGBB",
    `- waves[] (5–7 волн): pattern (${SHOOTER_WAVE_PATTERNS.join(", ")}), enemySprite (${ENEMY_SPRITES.join(", ")}), count (3..9), speed (18..60), fireRate (0..2.0), drop (${SHOOTER_DROP_KINDS.join(", ")})`,
    `- boss: { name, sprite (${ENEMY_SPRITES.join(", ")}), hp (6..20), speed (18..52), fireRate (0.4..2.0), attackPattern (${SHOOTER_BOSS_ATTACK_PATTERNS.join(", ")}) }`,
    "- introLine / victoryLine (опционально): 1 короткое предложение до 70 символов для карточки старта и финала; сохраняй или обновляй по смыслу правки.",
    "",
    "Меняй только то, о чём попросил ребёнок, сохраняя остальные поля текущего шутера.",
    "СТРОГИЙ ЗАПРЕТ ЭМОДЗИ (ZERO EMOJIS). Возраст 6–13 лет, никаких ссылок и контактов.",
  ].join("\n");
}

export const shooterGenreHandler: GenreHandler = {
  mode: "shooter",
  labelGenitive: "шутера",
  blueprintName: "ShooterBlueprint",
  defaultReviseSummary: "Шутер обновлён",
  generateInvalidJsonHint: "валидный JSON ShooterBlueprint для аркадного шутера",

  buildGeneratorPrompts(
    input: GenerateGameRequest,
    themeConfig?: ThemeConfig
  ): GenrePrompts {
    return {
      systemPrompt: buildShooterGeneratorSystemPrompt(themeConfig),
      userPrompt: buildShooterUserPrompt(input),
    };
  },

  buildReviserPrompts(
    snapshot: GameDefinition,
    input: ReviseGameRequest
  ): PreparedRevisionPrompts {
    const edits = buildRevisionEditsLines(input);
    const hasBlueprint = Boolean(snapshot.shooterBlueprint);
    return {
      systemPrompt: buildShooterReviserSystemPrompt(),
      userPrompt: [
        "Пожелания ребёнка:",
        ...edits,
        "",
        "Текущий шутер:",
        JSON.stringify(snapshot.shooterBlueprint ?? snapshot),
      ].join("\n"),
      maxTokens: hasBlueprint ? 3200 : 4800,
      hasBlueprint: true,
      expectedShapeHint: '{ "blueprint": <ShooterBlueprint>, "changeSummary": "..." }',
    };
  },

  extractBlueprint(definition: GameDefinition): unknown | undefined {
    return definition.shooterBlueprint;
  },

  isBlueprintGeneratePayload(): boolean {
    return true;
  },

  parseAndBuildGenerateBlueprint(
    sanitized: unknown,
    input: GenerateGameRequest
  ): BlueprintParseResult {
    if (sanitized && typeof sanitized === "object" && !Array.isArray(sanitized)) {
      const obj = sanitized as Record<string, unknown>;
      obj.mode = "shooter";
      normalizeGenerateCoverArt(obj, input.coverArt);
    }
    const parsedShooter = ShooterBlueprintSchema.safeParse(sanitized);
    if (parsedShooter.success) {
      const built = buildShooterFromBlueprint({
        ...parsedShooter.data,
        seed: generateFreshSeed(),
      });
      return {
        ok: true,
        definition: validateAndSanitizeShooterGame(built),
      };
    }
    const errorSummary = formatZodIssues(parsedShooter.error.issues);
    return {
      ok: false,
      errorSummary,
      errorMessage: `Сценарий шутера не прошёл проверку схемы: ${errorSummary}`,
      retryPrompt: `Исправь JSON сценария ShooterBlueprint по ошибкам схемы Zod и верни строго один корректный JSON без эмодзи: ${errorSummary}`,
    };
  },

  parseAndBuildReviseBlueprint(
    sanitized: unknown,
    snapshot: GameDefinition
  ): BlueprintParseResult {
    if (sanitized && typeof sanitized === "object" && !Array.isArray(sanitized)) {
      const obj = sanitized as Record<string, unknown>;
      obj.mode = "shooter";
      if (obj.seed === undefined && snapshot.shooterBlueprint?.seed !== undefined) {
        obj.seed = snapshot.shooterBlueprint.seed;
      }
      applySharedRevisionFields(obj, snapshot);
    }
    const parsedShooterBp = ShooterBlueprintSchema.safeParse(sanitized);
    if (parsedShooterBp.success) {
      const built = buildShooterFromBlueprint(parsedShooterBp.data);
      return {
        ok: true,
        definition: validateAndSanitizeShooterGame(built),
      };
    }
    const errorSummary = formatZodIssues(parsedShooterBp.error.issues);
    return {
      ok: false,
      errorSummary,
      errorMessage: `Обновлённый шутер не прошёл проверку схемы: ${errorSummary}`,
      retryPrompt: `Исправь JSON сценария ShooterBlueprint по ошибкам схемы Zod и верни { "blueprint": ..., "changeSummary": "..." } без эмодзи: ${errorSummary}`,
    };
  },

  validateDefinition(definition: GameDefinition): GameDefinition {
    return validateAndSanitizeShooterGame(definition);
  },
};
