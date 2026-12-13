import {
  GameDefinitionSchema,
  StickerPlatformerBlueprintSchema,
  stripEmojis,
  stripEmojisDeep,
  type GameDefinition,
  type ReviseGameRequest,
  type StickerActArchetype,
  type StickerBiome,
  type StickerPlatformerBlueprint,
  type ThemeConfig,
} from "@kids-game/shared";
import { z } from "zod";
import type { SqliteDatabase } from "../db/client.js";
import {
  buildBlueprintReviserSystemPrompt,
  buildReviserSystemPrompt,
  buildShooterReviserSystemPrompt,
} from "./genres/index.js";
import { LlmClient, LlmError, type LlmMessage } from "./llmClient.js";
import { buildStickerPlatformer } from "./stickerPlatformerBuilder.js";
import { validateAndRepairStickerPlatformer } from "./stickerPlatformerValidator.js";
import { generateStickerSprites } from "./svgSpriteGenerator.js";

export {
  buildBlueprintReviserSystemPrompt,
  buildReviserSystemPrompt,
  buildShooterReviserSystemPrompt,
};

export interface ReviseGameResult {
  definition: GameDefinition;
  changeSummary: string;
}

export interface ReviseGameOptions {
  maxRetries?: number;
  simulateError?: string;
  headers?: Record<string, string | string[] | undefined>;
  freeModeEnabled?: boolean;
  themeConfig?: ThemeConfig;
  db?: SqliteDatabase;
}

const StickerReviseResponseSchema = z.object({
  blueprint: StickerPlatformerBlueprintSchema,
  changeSummary: z.string().trim().min(2).max(200),
});

function inferCurrentBlueprint(def: GameDefinition): StickerPlatformerBlueprint {
  if (def.stickerPlatformer) {
    const sp = def.stickerPlatformer;
    return {
      title: def.title,
      summary: def.summary,
      victoryLine: sp.victoryLine,
      heroName: sp.heroName,
      enemyName: sp.sprites.enemyLabel,
      itemName: sp.sprites.itemLabel,
      goalName: sp.sprites.goalLabel,
      themeId: def.themeId,
      ability: sp.ability,
      difficulty: def.difficulty,
      ...(sp.ambient ? { ambient: sp.ambient } : {}),
      ...(sp.heroScale ? { heroScale: sp.heroScale } : {}),
      speed: sp.speed,
      jumpPower: sp.jumpPower,
      gravity: sp.gravity,
      acts: sp.acts.map((act) => ({
        title: act.title,
        introLine: act.introLine,
        archetype: act.archetype,
        biome: act.biome,
        ...(act.twist ? { twist: act.twist } : {}),
        ...(act.storyBubble ? { storyBubble: act.storyBubble } : {}),
        ...(act.meteors !== undefined ? { meteors: act.meteors } : {}),
        ...(act.enemies[0]?.behavior ? { enemyBehavior: act.enemies[0].behavior } : {}),
        skyTop: act.skyTop,
        skyBottom: act.skyBottom,
        groundTop: act.groundTop,
        groundBody: act.groundBody,
        platColor: act.platColor,
        enemyCount: Math.max(0, Math.min(8, act.enemies.length)),
        itemCount: Math.max(3, Math.min(12, act.items.length || 6)),
        hasBounce: act.platforms.some((p) => p.kind === "bounce"),
        hasMoving: act.platforms.some((p) => p.kind === "moving"),
        hasCrumbling: act.platforms.some((p) => p.kind === "crumbling"),
        ...(act.boss
          ? { bossName: act.boss.name, bossPattern: act.boss.pattern }
          : {}),
      })),
    };
  }

  return {
    title: def.title,
    summary: def.summary,
    victoryLine: def.victoryLine ?? "Ура! Игра пройдена!",
    heroName: def.hero.name,
    enemyName: "Слайм",
    itemName: "Звезда",
    goalName: "Портал",
    themeId: def.themeId,
    ability: def.hero.action === "shoot" ? "shoot" : def.hero.dashEnabled ? "dash" : "double_jump",
    difficulty: def.difficulty,
    acts: [
      {
        title: "Акт 1",
        introLine: def.introLine ?? "Вперёд к приключению!",
        archetype: "run",
        biome: "sky",
        enemyCount: 3,
        itemCount: 6,
        hasBounce: true,
        hasMoving: false,
        hasCrumbling: false,
      },
      {
        title: "Акт 2",
        introLine: "Прыгай выше по платформам!",
        archetype: "obby",
        biome: "forest",
        enemyCount: 3,
        itemCount: 6,
        hasBounce: true,
        hasMoving: true,
        hasCrumbling: true,
      },
      {
        title: "Акт 3",
        introLine: "Победи босса и открой портал!",
        archetype: "boss",
        biome: "castle",
        enemyCount: 2,
        itemCount: 4,
        hasBounce: true,
        hasMoving: false,
        hasCrumbling: false,
        bossName: "Главный Босс",
        bossPattern: "hop",
      },
    ],
  };
}

function buildReviseMessages(
  currentBp: StickerPlatformerBlueprint,
  input: ReviseGameRequest
): LlmMessage[] {
  const systemPrompt = `Ты — редактор детского 3-актового 2D-платформера.
Тебе дана текущая структура StickerPlatformerBlueprint (JSON) и пожелание ребёнка.
КРИТИЧЕСКИ ВАЖНО: ребёнок должен СРАЗУ ЗАМЕТИТЬ изменение в игре! Делай правки смелыми и заметными, сохраняя остальное, и верни JSON:
{
  "changeSummary": "короткое конкретное описание что изменилось (1 фраза по-русски, без эмодзи)",
  "blueprint": { ...StickerPlatformerBlueprint... }
}
Правила:
- Ровно 3 акта в blueprint.acts. Весь текст на русском, БЕЗ эмодзи.
- Обязательно используй поля, чтобы правка реально меняла геймплей и картинку:
  * twist: "classic" | "floor_is_lava" (лава снизу!) | "low_gravity" (низкая гравитация/невесомость) | "speed_chase" (погоня сзади) | "dark_lantern" (ночь с фонариком!) | "ice_slip" (скользкий лёд) | "trampoline_chaos" (много батутов) | "boss_rush"
  * enemyBehavior: "patrol" | "fly" (летающие враги) | "hop" (прыгающие) | "shooter" (стреляющие враги!)
  * meteors: true/false (падающие метеоры сверху)
  * heroScale: 0.8 (кроха) .. 1.45 (гигант)
  * speed (180..350), jumpPower (450..670), gravity (750..1650)
  * skyTop, skyBottom, groundTop, groundBody, platColor (любые #HEX цвета атмосферы под просьбу)
  * ambient: "adventure" | "space" | "volcano" | "night" | "ocean" | "candy" | "cyber" | "boss"
  * heroName, enemyName, itemName, goalName, ability ("double_jump" | "dash" | "shoot"), difficulty, enemyCount (0..8), storyBubble (2-4 слова, до 28 симв., уверенный стиль без "Ой-ой"/"Ух ты"), bossName, bossPattern.`;

  const userPrompt = `Текущий блюпринт:
${JSON.stringify(currentBp)}

Пожелания к правке:
- Новый герой: ${input.hero ?? "(не менять)"}
- Новая цель: ${input.goal ?? "(не менять)"}
- Сложность: ${input.difficulty ?? "(не менять)"}
- Инструкция: ${input.instruction}`;

  return [
    { role: "system", content: systemPrompt },
    { role: "user", content: userPrompt },
  ];
}

function applyDeterministicReviseAdjustments(
  bp: StickerPlatformerBlueprint,
  input: ReviseGameRequest
): { bp: StickerPlatformerBlueprint; summary: string; notes: string[] } {
  const next = structuredClone(bp);
  const instr = input.instruction.toLowerCase();
  const notes: string[] = [];

  if (input.hero?.trim()) {
    next.heroName = stripEmojis(input.hero).slice(0, 40);
    notes.push(`новый герой ${next.heroName}`);
  }
  if (input.goal?.trim()) {
    next.goalName = stripEmojis(input.goal).slice(0, 40);
    notes.push(`новая цель ${next.goalName}`);
  }
  if (input.difficulty) {
    next.difficulty = input.difficulty;
    notes.push(`сложность ${input.difficulty}`);
  }

  if (/убер.*враг|без враг|0 враг|никто не мешал/.test(instr)) {
    next.acts.forEach((a) => {
      a.enemyCount = 0;
    });
    notes.push("враги убраны");
  } else if (/полегче|проще|легч/.test(instr)) {
    next.difficulty = "easy";
    next.acts.forEach((a) => {
      a.enemyCount = Math.max(0, a.enemyCount - 1);
    });
    notes.push("уровни стали легче");
  } else if (/сложн|больше враг|хард/.test(instr)) {
    next.difficulty = "hard";
    next.acts.forEach((a) => {
      a.enemyCount = Math.min(7, a.enemyCount + 2);
    });
    notes.push("больше врагов и выше сложность");
  }

  if (/быстр|турбо|ускор|скорост/.test(instr)) {
    next.speed = 325;
    notes.push("герой стал быстрее");
  }
  if (/гигант|больш.*геро|огромн.*геро|увелич/.test(instr)) {
    next.heroScale = 1.45;
    notes.push("герой стал гигантским");
  } else if (/маленьк.*геро|крошеч|уменьш/.test(instr)) {
    next.heroScale = 0.8;
    notes.push("герой стал миниатюрным");
  }

  if (/лав|вулкан|огон|огн/.test(instr)) {
    next.ambient = "volcano";
    next.acts[0] = {
      ...next.acts[0]!,
      twist: "floor_is_lava",
      archetype: "tower",
      skyTop: "#451A03",
      skyBottom: "#9A3412",
      groundTop: "#F97316",
      groundBody: "#7C2D12",
      platColor: "#FB923C",
      storyBubble: "Лава поднимается!",
    };
    next.acts.forEach((a) => {
      a.twist = "floor_is_lava";
    });
    notes.push("добавлена поднимающаяся лава");
  } else if (/ноч|темн|фонар|тень/.test(instr)) {
    next.ambient = "night";
    next.acts.forEach((a) => {
      a.twist = "dark_lantern";
      a.skyTop = "#0B1120";
      a.skyBottom = "#1E1B4B";
      a.platColor = "#818CF8";
    });
    next.acts[0]!.storyBubble = "Фонарь включён";
    notes.push("включён ночной режим с фонариком");
  } else if (/невесом|лунн|низк.*гравит|парен/.test(instr)) {
    next.ambient = "space";
    next.gravity = 790;
    next.acts.forEach((a) => {
      a.twist = "low_gravity";
    });
    next.acts[0]!.storyBubble = "Режим невесомости";
    notes.push("включена низкая гравитация");
  } else if (/погон|догон|убег|преслед/.test(instr)) {
    next.ambient = "boss";
    next.acts.forEach((a) => {
      a.twist = "speed_chase";
    });
    next.acts[0]!.storyBubble = "Уходим от погони!";
    notes.push("добавлена волна-преследователь");
  } else if (/скольз|лед|лёд|каток/.test(instr)) {
    next.acts.forEach((a) => {
      a.twist = "ice_slip";
      a.biome = "snow";
    });
    notes.push("добавлен скользкий лёд");
  } else if (/батут|пружин/.test(instr)) {
    next.acts.forEach((a) => {
      a.hasBounce = true;
      a.twist = "trampoline_chaos";
    });
    notes.push("добавлено много батутов");
  }

  if (/летающ/.test(instr)) {
    next.acts.forEach((a) => {
      a.enemyBehavior = "fly";
      a.enemyCount = Math.max(2, a.enemyCount);
    });
    notes.push("враги теперь летают");
  } else if (/стреляющ|пушк|турел|враг.*стрел/.test(instr)) {
    next.acts.forEach((a) => {
      a.enemyBehavior = "shooter";
      a.enemyCount = Math.max(2, a.enemyCount);
    });
    notes.push("враги теперь стреляют");
  } else if (/прыгающ/.test(instr)) {
    next.acts.forEach((a) => {
      a.enemyBehavior = "hop";
    });
    notes.push("враги теперь прыгают");
  }

  if (/метеор|звездопад|с неба|падающ/.test(instr)) {
    next.acts.forEach((a) => {
      a.meteors = true;
    });
    notes.push("добавлен метеоритный дождь");
  }

  if (/подвиж/.test(instr)) {
    next.acts.forEach((a) => {
      a.hasMoving = true;
    });
    notes.push("добавлены подвижные платформы");
  }

  if (/босс/.test(instr)) {
    const requestedPattern = /босс.*стрел|стрел.*босс/.test(instr)
      ? "shoot"
      : /босс.*таран|таран.*босс|быстр.*босс/.test(instr)
        ? "charge"
        : /босс.*прыг|прыг.*босс/.test(instr)
          ? "hop"
          : (next.acts[2]!.bossPattern || "hop");
    next.acts[2] = {
      ...next.acts[2]!,
      archetype: "boss" as StickerActArchetype,
      bossName: next.acts[2]!.bossName || `Босс ${next.enemyName}`,
      bossPattern: requestedPattern,
    };
    notes.push("обновлён босс в 3-м акте");
  } else if (/башн/.test(instr)) {
    next.acts[1] = {
      ...next.acts[1]!,
      archetype: "tower",
    };
    notes.push("добавлена вертикальная башня");
  }

  const biomeMap: Array<[RegExp, StickerBiome]> = [
    [/космос|ракет/, "space"],
    [/конфет|слад/, "candy"],
    [/снег|зим/, "snow"],
    [/лес|трав/, "forest"],
    [/пустын|пес/, "desert"],
    [/замок|кам/, "castle"],
    [/подвод|океан|море/, "underwater"],
  ];
  for (const [re, biome] of biomeMap) {
    if (re.test(instr)) {
      next.acts.forEach((a) => {
        a.biome = biome;
        delete a.skyTop;
        delete a.skyBottom;
        delete a.groundTop;
        delete a.groundBody;
        delete a.platColor;
      });
      notes.push(`сменён мир`);
      break;
    }
  }

  if (/неон|кибер/.test(instr)) {
    next.acts.forEach((a) => {
      a.skyTop = "#0F172A";
      a.skyBottom = "#312E81";
      a.groundTop = "#22D3EE";
      a.groundBody = "#1E293B";
      a.platColor = "#E879F9";
    });
    notes.push("включена неоновая палитра");
  } else if (/фиолет/.test(instr)) {
    next.acts.forEach((a) => {
      a.skyTop = "#2E1065";
      a.skyBottom = "#6D28D9";
      a.platColor = "#F472B6";
    });
    notes.push("фиолетовая палитра");
  } else if (/красн/.test(instr)) {
    next.acts.forEach((a) => {
      a.skyTop = "#7F1D1D";
      a.skyBottom = "#EF4444";
      a.platColor = "#FCA5A5";
    });
    notes.push("красная палитра");
  }

  if (/выстрел|стрел.*геро|дай.*стрел|лазер|бластер/.test(instr)) {
    next.ability = "shoot";
    notes.push("герой получил выстрел");
  } else if (/рывок/.test(instr)) {
    next.ability = "dash";
    notes.push("герой получил рывок");
  } else if (/двойн|высок.*прыж/.test(instr)) {
    next.ability = "double_jump";
    if (/высок/.test(instr)) next.jumpPower = 630;
    notes.push("усилен прыжок");
  }

  return {
    bp: next,
    summary:
      notes.length > 0
        ? notes.slice(0, 3).join(", ")
        : `Обновлено: ${input.instruction.slice(0, 60)}`,
    notes,
  };
}

/**
 * Revises an existing game definition (v1 -> v2) by updating the 3-act StickerPlatformerBlueprint
 * and regenerating sticker SVGs whenever hero, enemy, item, or goal labels changed.
 * Throws LlmError on LLM failure so existing v1 state in SQLite is safely preserved.
 */
export async function reviseGame(
  currentDefinition: GameDefinition,
  input: ReviseGameRequest,
  llmClient: LlmClient,
  options?: ReviseGameOptions
): Promise<ReviseGameResult> {
  const snapshot = structuredClone(currentDefinition);
  const currentBp = inferCurrentBlueprint(snapshot);
  const maxRetries = options?.maxRetries ?? llmClient.config.maxRetries;

  let revisedBp: StickerPlatformerBlueprint | null = null;
  let changeSummary = "";
  let lastError: unknown;

  const messages = buildReviseMessages(currentBp, input);
  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    try {
      const raw = await llmClient.chatJson<unknown>(messages, {
        expectJson: true,
        disableReasoning: true,
        maxTokens: 2200,
        temperature: 0.5,
        simulateError: options?.simulateError,
        headers: options?.headers,
      });
      const cleaned = stripEmojisDeep(raw);
      const parsed = StickerReviseResponseSchema.safeParse(cleaned);
      if (parsed.success) {
        revisedBp = parsed.data.blueprint;
        changeSummary = stripEmojis(parsed.data.changeSummary);
        break;
      }
      lastError = new Error(parsed.error.issues.map((i) => i.message).join("; "));
    } catch (err) {
      if (err instanceof LlmError) {
        if (err.code === "LLM_INVALID_JSON" && attempt < maxRetries) {
          lastError = err;
          continue;
        }
        throw err;
      }
      lastError = err;
    }
  }

  if (!revisedBp) {
    const det = applyDeterministicReviseAdjustments(currentBp, input);
    revisedBp = det.bp;
    changeSummary = det.summary;
    if (lastError instanceof LlmError) {
      throw lastError;
    }
  } else {
    // Guarantee explicit requested mechanics (lava, night lantern, giant hero, meteors, 0 enemies)
    // always materialize cleanly even if the LLM forgot a field.
    const reinforced = applyDeterministicReviseAdjustments(revisedBp, input);
    if (reinforced.notes.length > 0) {
      revisedBp = reinforced.bp;
      if (!changeSummary || changeSummary.length < 6) {
        changeSummary = reinforced.summary;
      }
    }
  }

  // Keep existing SVGs unless labels changed OR user asked to recolor/redraw characters
  const existingSprites = snapshot.stickerPlatformer?.sprites;
  const wantsRedraw = /перерисуй|поменяй вид|другой цвет|костюм/i.test(input.instruction);
  const labelsChanged =
    wantsRedraw ||
    !existingSprites ||
    existingSprites.heroLabel !== revisedBp.heroName ||
    existingSprites.enemyLabel !== revisedBp.enemyName ||
    existingSprites.itemLabel !== revisedBp.itemName ||
    existingSprites.goalLabel !== revisedBp.goalName;

  const nextSprites = labelsChanged
    ? await generateStickerSprites({
        idea: `${revisedBp.heroName} ${revisedBp.summary} ${input.instruction}`,
        heroName: revisedBp.heroName,
        enemyName: revisedBp.enemyName,
        itemName: revisedBp.itemName,
        goalName: revisedBp.goalName,
        llmClient,
        db: options?.db,
        simulateError: options?.simulateError,
        headers: options?.headers,
      })
    : existingSprites;

  const spritesWithLabels = {
    ...nextSprites,
    heroLabel: revisedBp.heroName.slice(0, 40),
    enemyLabel: revisedBp.enemyName.slice(0, 40),
    itemLabel: revisedBp.itemName.slice(0, 40),
    goalLabel: revisedBp.goalName.slice(0, 40),
  };

  const seed = Date.now() & 0xffffff;
  const built = buildStickerPlatformer(revisedBp, spritesWithLabels, seed);
  const { definition: repairedSticker } = validateAndRepairStickerPlatformer(built);
  const act0 = repairedSticker.acts[0];

  const updatedDef = stripEmojisDeep({
    ...snapshot,
    mode: "platformer",
    subgenre: act0.archetype === "obby" ? "obby" : "classic",
    title: stripEmojis(revisedBp.title).slice(0, 78),
    summary: stripEmojis(revisedBp.summary).slice(0, 210),
    introLine: stripEmojis(act0.introLine).slice(0, 108),
    victoryLine: stripEmojis(repairedSticker.victoryLine).slice(0, 108),
    difficulty: revisedBp.difficulty,
    controlsHint:
      repairedSticker.ability === "shoot"
        ? "Стик — бег, A — прыжок, B — выстрел"
        : repairedSticker.ability === "dash"
          ? "Стик — бег, A — прыжок, B — рывок"
          : "Стик — бег, A — прыжок, B — двойной прыжок",
    palette: {
      sky: act0.skyTop,
      ground: act0.groundTop,
      platform: act0.platColor,
      accent: "#FF5A36",
      hazard: "#EF4444",
    },
    hero: {
      ...snapshot.hero,
      name: repairedSticker.heroName,
      maxJumps: repairedSticker.ability === "double_jump" ? 2 : 1,
      dashEnabled: repairedSticker.ability === "dash",
      action: repairedSticker.ability === "shoot" ? "shoot" : "dash",
    },
    stickerPlatformer: repairedSticker,
  }) as GameDefinition;

  return {
    definition: updatedDef,
    changeSummary: changeSummary || "Игра обновлена",
  };
}
