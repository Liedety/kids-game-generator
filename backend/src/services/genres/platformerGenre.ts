import {
  BACKDROP_TYPES,
  BG_MOTIF_TYPES,
  BIOME_TYPES,
  BOSS_PATTERNS,
  ENEMY_SPRITES,
  GOAL_SPRITES,
  HAZARD_STYLE_TYPES,
  HERO_ACCESSORY_TYPES,
  HERO_ACTIONS,
  HERO_HAT_TYPES,
  HERO_SPRITES,
  HORIZONTAL_BLOCK_TYPES,
  ITEM_SPRITES,
  PLATFORM_KINDS,
  POWERUP_TYPES,
  PROJECTILE_KINDS,
  PROP_STYLE_TYPES,
  PlatformerBlueprintSchema,
  TILE_STYLE_TYPES,
  VERTICAL_BLOCK_TYPES,
  WEATHER_TYPES,
  type GameDefinition,
  type GenerateGameRequest,
  type PlatformerBlueprint,
  type ReviseGameRequest,
  type ThemeConfig,
} from "@kids-game/shared";
import { buildPlatformerFromBlueprint, generateFreshSeed } from "../builders/index.js";
import { validateAndSanitizePlatformerGame } from "../platformerValidator.js";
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

const COLLECTIBLE_ITEM_SPRITES = ITEM_SPRITES.filter((s) => s !== "key");

const MIDDLE_RHYTHM_CANDIDATES = [
  "gap",
  "stairs",
  "bridge_chasm",
  "key_high",
  "hazard_moving",
  "bounce",
  "teleport_shortcut",
  "split_path",
  "tiny_islands",
  "high_drop",
  "mystery_boxes",
  "wind_geyser",
] as const;

export function buildGameGeneratorSystemPrompt(themeConfig?: ThemeConfig): string {
  const lines: string[] = [
    "Ты — геймдизайнер 2D пиксель-платформеров для детей 6–13 лет в стиле Game Boy Color.",
    "Твоя задача — превратить идею ребёнка в увлекательный многоуровневый сценарий PlatformerBlueprint (3–5 уровней из готовых строительных блоков) и вернуть СТРОГО ОДИН валидный JSON-объект без пояснений вокруг.",
    "",
    "ДОСТУПНЫЕ ПОДЖАНРЫ (выбери лучший под идею ребёнка):",
    "- classic: горизонтальное приключение, сбор монет, ключей, враги, флаг/трофей.",
    "- obby: полоса препятствий над лавой/шипами, чекпоинты, исчезающие плитки, переключатели мостов.",
    "- jumper: вертикальный подъём снизу вверх, пружины и босс на вершине.",
    "- runner: автобег слева направо, прыжки через ямы, ускоряющие ленты и пружины.",
    "Подсказка по теме (мягкая рекомендация, если ребёнок не указал жанр явно):",
    "  * небо, облака, космос, башня, подъём вверх -> jumper;",
    "  * гонка, погоня, убегай, скорость, бесконечный бег -> runner;",
    "  * лава, испытание, полоса препятствий, ловушки, паркур -> obby;",
    "  * остальные сюжетные приключения -> classic.",
    "",
    "СТРОИТЕЛЬНЫЕ БЛОКИ УРОВНЕЙ (levels[].blocks, 6–8 блоков на уровень: start + 4–6 средних блоков + goal/boss_goal):",
    `- Горизонтальные (classic, obby, runner): ${HORIZONTAL_BLOCK_TYPES.join(", ")}`,
    "  * Начинай с start, в середине чередуй разные испытания (gap, stairs, bridge_chasm, key_high, hazard_moving, bounce, teleport_shortcut, split_path, tiny_islands, high_drop, mystery_boxes, wind_geyser), на последнем уровне заканчивай boss_goal, на остальных — goal. Для subgenre=runner НЕ используй key_high, boss_goal, bossSprite, bossPattern и bossHp (в раннере нет ключей и нет босса, финальный уровень всегда заканчивай обычной целью goal). Не ставь mystery_boxes на каждом уровне подряд — чередуй разные блоки.",
    `- Вертикальные (только для subgenre=jumper): ${VERTICAL_BLOCK_TYPES.join(", ")}`,
    "  * Начинай с v_start, в середине чередуй v_climb и v_bounce, заканчивай v_boss_top.",
    "",
    "ПОЛНЫЙ КАТАЛОГ ВАЛИДНЫХ ЗНАЧЕНИЙ:",
    `- hero.sprite: ${HERO_SPRITES.join(", ")}`,
    `- hero.hat: ${HERO_HAT_TYPES.join(", ")} (подбирай тематический головной убор под идею; "none" только если совсем не подходит)`,
    `- hero.accessory: ${HERO_ACCESSORY_TYPES.join(", ")} + hero.accessoryColor (#RRGGBB) (подбирай подходящий аксессуар и контрастный цвет)`,
    `- hero.customSpriteHalf (ЭКСПЕРИМЕНТАЛЬНО, опционально): ровно 12 строк по 6 символов из [.1234] (левая половина 12x12, зеркалится; 1=основной, 2=акцент, 3=глаза/тёмный, 4=белый блик). Заполняй ТОЛЬКО если ребёнок попросил экзотического героя, которого нет в hero.sprite (например: самовар, будильник, карандаш), максимум 1 кастомный спрайт на игру.`,
    `- hero.action: ${HERO_ACTIONS.join(", ")} (dash — рывок на кнопке B, shoot — стрельба на кнопке B)`,
    `- hero.projectileKind: ${PROJECTILE_KINDS.join(", ")}`,
    `- levels[].enemySprite / secondaryEnemySprite / bossSprite: ${ENEMY_SPRITES.join(", ")} (задавай разные primary и secondary враги, не оставляй один клон!)`,
    `- levels[].itemSprite: ${COLLECTIBLE_ITEM_SPRITES.join(", ")} (не используй "key" как обычную монету — "key" только для замков в key_high; чередуй разные предметы по уровням!)`,
    `- levels[].goalSprite: ${GOAL_SPRITES.join(", ")}`,
    `- levels[].goalCoinsRequired (опционально, 0..20): если > 0, выход-цель открывается только после сбора указанного числа монет/предметов на уровне.`,
    `- platforms[].kind (используется билдером): ${PLATFORM_KINDS.join(", ")}`,
    `- levels[].biome: ${BIOME_TYPES.join(", ")}`,
    `- levels[].weather: ${WEATHER_TYPES.join(", ")} (для помещений indoor_wall ставь "none")`,
    `- levels[].visualStyle (конструктор слоёв под любой сеттинг — ОБЯЗАТЕЛЬНО подбирай под тему каждого уровня):`,
    `  * backdrop: ${BACKDROP_TYPES.join(", ")}`,
    `  * bgMotif: ${BG_MOTIF_TYPES.join(", ")}`,
    `  * tileStyle: ${TILE_STYLE_TYPES.join(", ")}`,
    `  * propStyle: ${PROP_STYLE_TYPES.join(", ")}`,
    `  * hazardStyle: ${HAZARD_STYLE_TYPES.join(", ")}`,
    "  Примеры visualStyle: школа -> {backdrop:'indoor_wall', bgMotif:'chalkboard_windows', tileStyle:'wood_desk', propStyle:'books_chalk', hazardStyle:'tacks'} + itemSprite:'book'; лаборатория -> {backdrop:'indoor_wall', bgMotif:'lab_monitors', tileStyle:'metal', propStyle:'monitors', hazardStyle:'electric'} + itemSprite:'potion'/'gear'; город -> {backdrop:'sky_day', bgMotif:'city', tileStyle:'brick', propStyle:'lamps', hazardStyle:'electric'}; библиотека -> {backdrop:'indoor_wall', bgMotif:'bookshelves', tileStyle:'wood_desk', propStyle:'books_chalk', hazardStyle:'tacks'}; сладкий мир -> {backdrop:'sky_day', bgMotif:'candy_hills', tileStyle:'candy', propStyle:'candy_canes', hazardStyle:'acid'} + itemSprite:'candy'.",
    `- levels[].powerUp: ${POWERUP_TYPES.join(", ")}`,
    `- levels[].bossPattern: ${BOSS_PATTERNS.join(", ")} (мини-босс на последнем уровне с bossHp 3..6)`,
    "",
    "ПРАВИЛА:",
    "1. Создавай ровно столько уровней (1–5), сколько указано в запросе (обычно 3–5), меняя biome, visualStyle (backdrop, bgMotif, tileStyle, propStyle, hazardStyle), weather, itemSprite, enemySprite и набор blocks от уровня к уровню. Чередуй tileStyle (grass, stone, brick, wood_desk, sand, ice, candy, dark_rock, metal) и при смене контрастного биома (space, snow, lava, underwater) обязательно задавай подходящую levels[].palette {sky, ground, platform, accent, hazard}, чтобы металлические или ледяные плитки не наследовали лесной коричневый цвет.",
    "2. Не пиши вручную массивы platforms/coins/enemies — только компактный список blocks в каждом уровне!",
    "3. Цвета (palette.sky/ground/platform/accent/hazard и accentColor) — матовые ретро-оттенки #RRGGBB.",
    "4. ПОЛНЫЙ ЗАПРЕТ ЭМОДЗИ (ZERO EMOJIS): никаких эмодзи ни в тексте, ни в полях.",
    "5. Безопасность для детей: никакой жестокости, контактов, ссылок или телефонов.",
    "6. Экипировка героя: для каждой новой игры подбирай тематические hero.hat и/или hero.accessory с контрастным hero.accessoryColor (#RRGGBB), а значение \"none\" ставь только если головной убор или аксессуар совсем не подходят по смыслу.",
    "7. Сюжетные карточки: обязательно заполняй introLine (1 короткое предложение до 70 символов — завязка приключения перед 1-м уровнем) и victoryLine (1 короткое предложение до 70 символов — поздравление в финале), строго без эмодзи. Все пользовательские тексты (title, summary, introLine, victoryLine, levels[].name, hero.name, controlsHint) пиши СТРОГО НА РУССКОМ ЯЗЫКЕ (кириллица), без английских слов.",
    "8. Детская речь: запрос ребёнка 6–13 лет может прийти после распознавания нечёткой детской речи («лабот», «рыцаль», «космас», «капибала», «лаба»). Всегда доброжелательно восстанавливай задуманный смысл и собирай полноценную игру.",
    "",
    "СХЕМА JSON (PlatformerBlueprint):",
    '{ "mode":"platformer", "subgenre":"classic|obby|jumper|runner", "title":"...", "summary":"...", "introLine":"...", "victoryLine":"...", "genre":"...", "themeId":"...", "accentColor":"#RRGGBB", "controlsHint":"...", "difficulty":"easy|normal|hard", "palette":{"sky":"#...","ground":"#...","platform":"#...","accent":"#...","hazard":"#..."}, "hero":{"name":"...","sprite":"cat","hat":"cap","accessory":"backpack","accessoryColor":"#F59E0B","color":"#...","speed":76,"jumpForce":156,"gravity":325,"maxJumps":2,"dashEnabled":true,"action":"dash|shoot","projectileKind":"star"}, "levels":[ { "name":"Уровень 1", "biome":"forest", "weather":"clouds", "visualStyle":{"backdrop":"sky_day","bgMotif":"trees","tileStyle":"grass","propStyle":"flowers","hazardStyle":"thorns"}, "itemSprite":"coin", "enemySprite":"slime", "goalSprite":"flag", "powerUp":"shield", "blocks":["start","split_path","bounce","stairs","goal"] }, { "name":"Уровень 2", "biome":"castle", "weather":"rain", "visualStyle":{"backdrop":"sky_night","bgMotif":"castle","tileStyle":"stone","propStyle":"torches","hazardStyle":"spikes"}, "itemSprite":"gem", "enemySprite":"bat", "goalSprite":"chest", "powerUp":"superJump", "blocks":["start","tiny_islands","wind_geyser","key_high","goal"] }, { "name":"Финал", "biome":"lava", "weather":"embers", "visualStyle":{"backdrop":"cave","bgMotif":"volcano","tileStyle":"dark_rock","propStyle":"torches","hazardStyle":"lava"}, "itemSprite":"crown", "enemySprite":"golem", "goalSprite":"trophy", "powerUp":"speed", "bossSprite":"dragon", "bossPattern":"hop", "bossHp":4, "blocks":["start","high_drop","hazard_moving","mystery_boxes","boss_goal"] } ] }',
  ];

  if (themeConfig) {
    lines.push(
      "",
      `ВЫБРАННАЯ ТЕМА (${themeConfig.id} — ${themeConfig.title}):`,
      `- Описание: ${themeConfig.description}`,
      `- Рекомендуемый accentColor: ${themeConfig.accentColor}`,
      `- Рекомендуемая палитра: ${JSON.stringify(themeConfig.palette)}`,
      `- Рекомендуемые герои: ${themeConfig.suggestedHeroes.map((h) => `${h.name} (${h.sprite})`).join(", ")}`,
      `- Рекомендуемые цели: ${themeConfig.suggestedGoals.join("; ")}`,
      `- Предпочтительные враги: ${themeConfig.preferredSprites.enemies.join(", ")}`,
      `- Предпочтительные предметы: ${themeConfig.preferredSprites.items.join(", ")}`,
      `- Предпочтительные финальные цели: ${themeConfig.preferredSprites.goals.join(", ")}`
    );
  }

  return lines.join("\n");
}

export function resolveTargetLevelCount(
  input: GenerateGameRequest,
  rng: () => number = Math.random
): number {
  const text = `${input.freeIdea ?? ""} ${input.goal ?? ""} ${input.customTheme ?? ""}`;
  const match = text.match(
    /(?:^|[^\d])([1-5])\s*(?:уровн|этап|локац|глав|level)/i
  );
  if (match) {
    return Number(match[1]);
  }
  return 3 + Math.min(2, Math.floor(rng() * 3));
}

const RARE_BLOCK_WEIGHTS: Record<string, number> = {
  gap: 1.0,
  stairs: 1.0,
  key_high: 1.3,
  bounce: 1.3,
  bridge_chasm: 1.6,
  hazard_moving: 1.5,
  teleport_shortcut: 1.8,
  split_path: 1.7,
  tiny_islands: 1.8,
  high_drop: 1.8,
  mystery_boxes: 1.6,
  wind_geyser: 2.0,
};

function weightedPickCandidate<T extends string>(
  pool: T[],
  rng: () => number
): T {
  let total = 0;
  for (const b of pool) {
    total += RARE_BLOCK_WEIGHTS[b] ?? 1;
  }
  let r = rng() * total;
  for (const b of pool) {
    r -= RARE_BLOCK_WEIGHTS[b] ?? 1;
    if (r <= 0) return b;
  }
  return pool[pool.length - 1];
}

function detectSuggestedSubgenreHint(text: string): string | null {
  if (/неб|облак|космос|башн|подъ[её]м|вверх|высот/i.test(text)) {
    return "Для темы неба/космоса/подъёма отлично подойдёт subgenre=\"jumper\" (если подходит по идее).";
  }
  if (/гонк|погон|убега|скорост|бесконечн|раннер|runner|автобег/i.test(text)) {
    return "Для темы гонки/погони/скорости отлично подойдёт subgenre=\"runner\" (если подходит по идее).";
  }
  if (/лав|испытан|полос[а-яё]*\s+препят|ловушк|паркур|обби|obby/i.test(text)) {
    return "Для темы лавы/испытаний/паркура отлично подойдёт subgenre=\"obby\" (если подходит по идее).";
  }
  return null;
}

export function hasExplicitBossRequest(
  input: Pick<GenerateGameRequest, "freeIdea" | "goal" | "customTheme">
): boolean | null {
  const text = `${input.freeIdea ?? ""} ${input.goal ?? ""} ${input.customTheme ?? ""}`;
  if (/без\s+босс|no\s+boss/i.test(text)) {
    return false;
  }
  if (/босс|boss|мини-босс|главар|финальн[а-яё]*\s+(?:враг|битв|бой)/i.test(text)) {
    return true;
  }
  return null;
}

export function resolveIncludeBoss(
  input: Pick<GenerateGameRequest, "freeIdea" | "goal" | "customTheme">,
  rng: () => number = Math.random
): boolean {
  const explicit = hasExplicitBossRequest(input);
  if (explicit !== null) return explicit;
  return rng() < 0.5;
}

export function pickSuggestedBlockRhythms(
  targetLevels: number,
  rng: () => number = Math.random,
  isRunner = false,
  includeBoss = true
): string[] {
  const suggestions: string[] = [];
  const usedFirstBlocks = new Set<string>();
  const basePool = isRunner
    ? MIDDLE_RHYTHM_CANDIDATES.filter((b) => b !== "key_high")
    : [...MIDDLE_RHYTHM_CANDIDATES];
  const mysteryLevelIdx = Math.floor(rng() * Math.max(1, targetLevels));
  let windLevelIdx = targetLevels >= 2 ? Math.floor(rng() * targetLevels) : -1;
  if (targetLevels >= 2 && windLevelIdx === mysteryLevelIdx) {
    windLevelIdx = (mysteryLevelIdx + 1) % targetLevels;
  }

  for (let i = 0; i < targetLevels; i += 1) {
    // 4-6 middle blocks, ramping up gently toward the finale
    const count =
      i === 0
        ? 4
        : i === targetLevels - 1
          ? Math.min(6, 5 + (rng() < 0.5 ? 1 : 0))
          : 4 + (rng() < 0.55 ? 1 : 0);

    const remaining = [...basePool];
    const chosen: string[] = [];
    for (let s = 0; s < count && remaining.length > 0; s += 1) {
      const candidatePool =
        s === 0
          ? remaining.filter((b) => !usedFirstBlocks.has(b))
          : remaining;
      const pickFrom = candidatePool.length > 0 ? candidatePool : remaining;
      const picked = weightedPickCandidate(pickFrom, rng);
      chosen.push(picked);
      const idx = remaining.indexOf(picked);
      if (idx >= 0) remaining.splice(idx, 1);
    }

    if (i === mysteryLevelIdx && !chosen.includes("mystery_boxes")) {
      const slot = Math.floor(rng() * chosen.length);
      chosen[slot] = "mystery_boxes";
    }
    if (i === windLevelIdx && !chosen.includes("wind_geyser")) {
      const slot = Math.floor(rng() * chosen.length);
      if (chosen[slot] === "mystery_boxes" && chosen.length > 1) {
        chosen[(slot + 1) % chosen.length] = "wind_geyser";
      } else {
        chosen[slot] = "wind_geyser";
      }
    }
    usedFirstBlocks.add(chosen[0]);
    const endBlock = i === targetLevels - 1 && includeBoss ? "boss_goal" : "goal";
    suggestions.push(`Ур.${i + 1}: start -> ${chosen.join(" -> ")} -> ${endBlock}`);
  }
  return suggestions;
}

function buildPlatformerUserPrompt(input: GenerateGameRequest): string {
  const targetLevels = resolveTargetLevelCount(input);
  const text = `${input.freeIdea ?? ""} ${input.goal ?? ""} ${input.customTheme ?? ""}`;
  const isRunner = /раннер|runner|автобег|бесконечн|гонк|погон/i.test(text);
  const includeBoss = isRunner ? false : resolveIncludeBoss(input);
  const rhythms = pickSuggestedBlockRhythms(targetLevels, Math.random, isRunner, includeBoss);
  const subgenreHint = detectSuggestedSubgenreHint(text);
  const parts: string[] = [
    `Создай многоуровневый 2D пиксель-платформер (${targetLevels} ур.) по идее ребёнка:`,
  ];
  if (input.freeIdea) parts.push(`- Главная идея ребёнка: ${input.freeIdea}`);
  if (input.customTheme) parts.push(`- Мир / тема: ${input.customTheme}`);
  if (input.themeId && input.themeId !== "custom") parts.push(`- themeId: ${input.themeId}`);
  if (input.hero) parts.push(`- Главный герой: ${input.hero}`);
  if (input.goal) parts.push(`- Цель игры: ${input.goal}`);
  if (input.difficulty) parts.push(`- Сложность: ${input.difficulty}`);
  if (subgenreHint) parts.push(`- ${subgenreHint}`);
  parts.push(
    `- Рекомендуемый ритм блоков (для горизонтальных поджанров, варьируй с ур.1): ${rhythms.join("; ")}`
  );
  parts.push(buildCreativeDirectorBrief("platformer", input));
  const bossClause = includeBoss
    ? "и мини-босса (boss_goal) на финальном уровне"
    : "и закончи финальный уровень обычной целью (goal) без мини-босса (не задавай bossSprite/bossPattern/bossHp)";
  parts.push(
    `Сделай ровно ${targetLevels} увлекательных уровня(ей) с разными биомами и погодой, подбери герою hat и accessory, заполни introLine и victoryLine, добавь ключи/переключатели/пауэр-апы ${bossClause}. Верни строго ОДИН JSON-объект без эмодзи.`
  );
  return parts.join("\n");
}

export function buildBlueprintReviserSystemPrompt(): string {
  return [
    "Ты — ИИ-редактор компактных сценариев 2D пиксель-платформеров (PlatformerBlueprint) для детей 6–13 лет.",
    "Тебе передают текущий сценарий blueprint (3–5 уровней из строительных блоков) и просьбу ребёнка (сменить биом, погоду, добавить блоки, пауэр-апы, стрельбу, героя, мини-босса).",
    "Точечно обнови PlatformerBlueprint и верни СТРОГО один JSON-объект:",
    '{ "blueprint": <PlatformerBlueprint>, "changeSummary": "<1 короткое предложение на русском о том, что изменилось>" }',
    "",
    "КАТАЛОГ БЛОКОВ И ЗНАЧЕНИЙ:",
    `- Горизонтальные блоки (classic, obby, runner): ${HORIZONTAL_BLOCK_TYPES.join(", ")} (для subgenre=runner не используй key_high и boss_goal, босса в раннере нет)`,
    `- Вертикальные блоки (jumper): ${VERTICAL_BLOCK_TYPES.join(", ")}`,
    `- hero.sprite: ${HERO_SPRITES.join(", ")}`,
    `- hero.hat: ${HERO_HAT_TYPES.join(", ")}`,
    `- hero.accessory: ${HERO_ACCESSORY_TYPES.join(", ")} + hero.accessoryColor (#RRGGBB)`,
    `- hero.customSpriteHalf (только для экзотических героев вне каталога, 12x6 из [.1234], 1 на игру)`,
    `- hero.action: ${HERO_ACTIONS.join(", ")}`,
    `- hero.projectileKind: ${PROJECTILE_KINDS.join(", ")}`,
    `- enemySprite / bossSprite: ${ENEMY_SPRITES.join(", ")}`,
    `- itemSprite: ${COLLECTIBLE_ITEM_SPRITES.join(", ")}`,
    `- goalSprite: ${GOAL_SPRITES.join(", ")}`,
    `- biome: ${BIOME_TYPES.join(", ")}`,
    `- weather: ${WEATHER_TYPES.join(", ")} (для помещений indoor_wall ставь "none")`,
    `- visualStyle: backdrop (${BACKDROP_TYPES.join("|")}), bgMotif (${BG_MOTIF_TYPES.join("|")}), tileStyle (${TILE_STYLE_TYPES.join("|")}), propStyle (${PROP_STYLE_TYPES.join("|")}), hazardStyle (${HAZARD_STYLE_TYPES.join("|")})`,
    `- powerUp: ${POWERUP_TYPES.join(", ")}`,
    `- bossPattern: ${BOSS_PATTERNS.join(", ")}`,
    "",
    "ПРАВИЛА:",
    "1. Возраст 6–13 лет: никакой жестокости, контактов или ссылок.",
    "2. СТРОГИЙ ЗАПРЕТ ЭМОДЗИ (ZERO EMOJIS): никаких эмодзи ни в тексте, ни в полях.",
    "3. Поля introLine и victoryLine (до 70 символов каждое): обновляй их, если меняется герой, цель или сюжет.",
  ].join("\n");
}

export function buildReviserSystemPrompt(): string {
  return [
    "Ты — ИИ-редактор модульных многоуровневых 2D пиксель-платформеров для детей 6–13 лет.",
    "Тебе передают текущий платформер GameDefinition (mode='platformer', с массивом levels или одиночным level) и просьбу ребёнка по изменению (например: добавить батуты, врагов, стрельбу, пауэр-апы, мини-босса, сменить биом, героя или поджанр).",
    "Точечно обнови JSON уровней, героя, палитры или параметров так, чтобы все уровни остались полностью проходимыми (шаги между платформами <= 42px по X и <= 28px по Y). Если в игре есть массив levels, сохраняй все уровни и синхронизируй level = levels[0].",
    "Верни СТРОГО один JSON-объект:",
    '{ "definition": <GameDefinition>, "changeSummary": "<1 короткое предложение на русском о том, что изменилось>" }',
    "",
    "ПОЛНЫЙ КАТАЛОГ ВАЛИДНЫХ ЗНАЧЕНИЙ:",
    `- hero.sprite: ${HERO_SPRITES.join(", ")}`,
    `- hero.hat: ${HERO_HAT_TYPES.join(", ")}`,
    `- hero.accessory: ${HERO_ACCESSORY_TYPES.join(", ")} + hero.accessoryColor (#RRGGBB)`,
    `- hero.customSpriteHalf (только для экзотических героев вне каталога, 12x6 из [.1234], 1 на игру)`,
    `- hero.action: ${HERO_ACTIONS.join(", ")}`,
    `- hero.projectileKind: ${PROJECTILE_KINDS.join(", ")}`,
    `- enemies[].sprite: ${ENEMY_SPRITES.join(", ")} (behavior: patrol | jumper | flyer)`,
    `- level.itemSprite: ${COLLECTIBLE_ITEM_SPRITES.join(", ")}`,
    `- level.goal.sprite: ${GOAL_SPRITES.join(", ")}`,
    `- platforms[].kind: ${PLATFORM_KINDS.join(", ")}`,
    `- levels[].biome: ${BIOME_TYPES.join(", ")}`,
    `- levels[].weather: ${WEATHER_TYPES.join(", ")} (для indoor_wall ставь "none")`,
    `- levels[].visualStyle: backdrop (${BACKDROP_TYPES.join("|")}), bgMotif (${BG_MOTIF_TYPES.join("|")}), tileStyle (${TILE_STYLE_TYPES.join("|")}), propStyle (${PROP_STYLE_TYPES.join("|")}), hazardStyle (${HAZARD_STYLE_TYPES.join("|")})`,
    `- levels[].powerUps[].kind: ${POWERUP_TYPES.join(", ")}`,
    `- levels[].boss.pattern: ${BOSS_PATTERNS.join(", ")}`,
    "",
    "ПРАВИЛА:",
    "1. Возраст 6–13 лет: никакой жестокости, контактов или ссылок.",
    "2. СТРОГИЙ ЗАПРЕТ ЭМОДЗИ (ZERO EMOJIS): никаких эмодзи ни в тексте, ни в полях.",
    "3. Сохраняй mode: 'platformer' и используй только валидные спрайты, биомы, погоду, пауэр-апы и виды платформ из каталога выше. Для subgenre='runner' не добавляй boss и keys.",
    "4. Поля introLine и victoryLine (до 70 символов каждое): обновляй их, если меняется герой, цель или сюжет.",
  ].join("\n");
}

function stripBossFromRunnerBlueprint(bp: PlatformerBlueprint): void {
  if (bp.subgenre !== "runner") return;
  for (const lvl of bp.levels) {
    delete lvl.bossSprite;
    delete lvl.bossPattern;
    delete lvl.bossHp;
    lvl.blocks = lvl.blocks.map((b) => (b === "boss_goal" ? "goal" : b));
  }
}

export const platformerGenreHandler: GenreHandler = {
  mode: "platformer",
  labelGenitive: "платформера",
  blueprintName: "PlatformerBlueprint",
  defaultReviseSummary: "Игра обновлена",
  generateInvalidJsonHint: "валидный JSON PlatformerBlueprint для 2D платформера",

  buildGeneratorPrompts(
    input: GenerateGameRequest,
    themeConfig?: ThemeConfig
  ): GenrePrompts {
    return {
      systemPrompt: buildGameGeneratorSystemPrompt(themeConfig),
      userPrompt: buildPlatformerUserPrompt(input),
    };
  },

  buildReviserPrompts(
    snapshot: GameDefinition,
    input: ReviseGameRequest
  ): PreparedRevisionPrompts {
    const edits = buildRevisionEditsLines(input);
    const hasBlueprint = Boolean(snapshot.blueprint);
    if (hasBlueprint) {
      return {
        systemPrompt: buildBlueprintReviserSystemPrompt(),
        userPrompt: [
          "Пожелания ребёнка:",
          ...edits,
          "",
          "Текущий сценарий blueprint:",
          JSON.stringify(snapshot.blueprint),
        ].join("\n"),
        maxTokens: 3200,
        hasBlueprint: true,
        expectedShapeHint: '{ "blueprint": <PlatformerBlueprint>, "changeSummary": "..." }',
      };
    }
    return {
      systemPrompt: buildReviserSystemPrompt(),
      userPrompt: [
        "Пожелания ребёнка:",
        ...edits,
        "",
        "Текущая игра:",
        JSON.stringify(snapshot),
      ].join("\n"),
      maxTokens: 8500,
      hasBlueprint: false,
      expectedShapeHint: '{ "definition": <GameDefinition>, "changeSummary": "..." }',
    };
  },

  extractBlueprint(definition: GameDefinition): unknown | undefined {
    return definition.blueprint;
  },

  isBlueprintGeneratePayload(sanitized: unknown): boolean {
    if (!sanitized || typeof sanitized !== "object" || Array.isArray(sanitized)) {
      return false;
    }
    const obj = sanitized as Record<string, unknown>;
    return (
      Array.isArray(obj.levels) &&
      obj.levels.length > 0 &&
      typeof obj.levels[0] === "object" &&
      obj.levels[0] !== null &&
      Array.isArray((obj.levels[0] as Record<string, unknown>).blocks)
    );
  },

  parseAndBuildGenerateBlueprint(
    sanitized: unknown,
    input: GenerateGameRequest
  ): BlueprintParseResult {
    if (sanitized && typeof sanitized === "object" && !Array.isArray(sanitized)) {
      const obj = sanitized as Record<string, unknown>;
      obj.mode = "platformer";
      normalizeGenerateCoverArt(obj, input.coverArt);
    }
    const parsedBp = PlatformerBlueprintSchema.safeParse(sanitized);
    if (parsedBp.success) {
      const bp = structuredClone(parsedBp.data);
      if (bp.subgenre === "runner") {
        stripBossFromRunnerBlueprint(bp);
      } else {
        const explicitBoss = hasExplicitBossRequest(input);
        if (explicitBoss === true && bp.levels.length > 0) {
          const finalLvl = bp.levels[bp.levels.length - 1];
          if (bp.subgenre === "jumper") {
            if (!finalLvl.bossSprite) finalLvl.bossSprite = finalLvl.enemySprite;
          } else if (!finalLvl.blocks.includes("boss_goal")) {
            const withoutEnd = finalLvl.blocks.filter((b) => b !== "goal" && b !== "boss_goal");
            finalLvl.blocks = [...withoutEnd, "boss_goal"];
          }
        } else if (explicitBoss === false && bp.levels.length > 0) {
          const finalLvl = bp.levels[bp.levels.length - 1];
          delete finalLvl.bossSprite;
          delete finalLvl.bossPattern;
          delete finalLvl.bossHp;
          if (bp.subgenre !== "jumper") {
            const withoutEnd = finalLvl.blocks.filter((b) => b !== "goal" && b !== "boss_goal");
            finalLvl.blocks = [...withoutEnd, "goal"];
          }
        }
      }
      const built = buildPlatformerFromBlueprint({
        ...bp,
        seed: generateFreshSeed(),
      });
      return {
        ok: true,
        definition: validateAndSanitizePlatformerGame(built),
      };
    }
    const errorSummary = formatZodIssues(parsedBp.error.issues);
    return {
      ok: false,
      errorSummary,
      errorMessage: `Сценарий платформера не прошёл проверку схемы: ${errorSummary}`,
      retryPrompt: `Исправь JSON сценария PlatformerBlueprint по ошибкам схемы Zod и верни строго один корректный JSON без эмодзи: ${errorSummary}`,
    };
  },

  parseAndBuildReviseBlueprint(
    sanitized: unknown,
    snapshot: GameDefinition
  ): BlueprintParseResult {
    if (sanitized && typeof sanitized === "object" && !Array.isArray(sanitized)) {
      const obj = sanitized as Record<string, unknown>;
      obj.mode = "platformer";
      if (obj.seed === undefined && snapshot.blueprint?.seed !== undefined) {
        obj.seed = snapshot.blueprint.seed;
      }
      applySharedRevisionFields(obj, snapshot);
    }
    const parsedBp = PlatformerBlueprintSchema.safeParse(sanitized);
    if (parsedBp.success) {
      const bp = structuredClone(parsedBp.data);
      stripBossFromRunnerBlueprint(bp);
      const built = buildPlatformerFromBlueprint(bp);
      return {
        ok: true,
        definition: validateAndSanitizePlatformerGame(built),
      };
    }
    const errorSummary = formatZodIssues(parsedBp.error.issues);
    return {
      ok: false,
      errorSummary,
      errorMessage: `Обновлённый сценарий платформера не прошёл проверку схемы: ${errorSummary}`,
      retryPrompt: `Исправь JSON сценария blueprint по ошибкам схемы Zod и верни { "blueprint": ..., "changeSummary": "..." } без эмодзи: ${errorSummary}`,
    };
  },

  validateDefinition(definition: GameDefinition): GameDefinition {
    return validateAndSanitizePlatformerGame(definition);
  },
};
