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
      acts: sp.acts.map((act) => ({
        title: act.title,
        introLine: act.introLine,
        archetype: act.archetype,
        biome: act.biome,
        enemyCount: Math.max(1, Math.min(8, act.enemies.length || 3)),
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
  const systemPrompt = `Ты — редактор мультяшного 3-актового 2D-платформера.
Тебе дана текущая структура StickerPlatformerBlueprint (JSON) и пожелание ребёнка.
Внеси точечные или структурные правки, сохраняя то, что не просили менять, и верни JSON:
{
  "changeSummary": "краткое описание правки по-русски (1 фраза)",
  "blueprint": { ...StickerPlatformerBlueprint... }
}
Правила:
- Ровно 3 акта в blueprint.acts.
- Весь текст только на русском языке, БЕЗ эмодзи.
- Можно менять: heroName, enemyName, itemName, goalName, ability ("double_jump" | "dash" | "shoot"), difficulty, title, summary, victoryLine, биомы/архетипы актов ("run" | "tower" | "obby" | "boss"), hasBounce, hasMoving, hasCrumbling, enemyCount, bossName.`;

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
): { bp: StickerPlatformerBlueprint; summary: string } {
  const next = structuredClone(bp);
  const instr = input.instruction.toLowerCase();
  const notes: string[] = [];

  if (input.hero?.trim()) {
    next.heroName = stripEmojis(input.hero).slice(0, 40);
    notes.push(`новый герой ${next.heroName}`);
  }
  if (input.difficulty) {
    next.difficulty = input.difficulty;
    notes.push(`сложность ${input.difficulty}`);
  }
  if (/полегче|проще|легч/.test(instr)) {
    next.difficulty = "easy";
    next.acts.forEach((a) => {
      a.enemyCount = Math.max(1, a.enemyCount - 1);
    });
    notes.push("игра стала легче");
  } else if (/сложн|быстр|больше враг/.test(instr)) {
    next.difficulty = "hard";
    next.acts.forEach((a) => {
      a.enemyCount = Math.min(6, a.enemyCount + 1);
    });
    notes.push("увеличена сложность");
  }

  if (/батут|пружин/.test(instr)) {
    next.acts.forEach((a) => {
      a.hasBounce = true;
    });
    notes.push("добавлены батуты");
  }
  if (/подвиж/.test(instr)) {
    next.acts.forEach((a) => {
      a.hasMoving = true;
    });
    notes.push("добавлены подвижные платформы");
  }
  if (/босс/.test(instr)) {
    next.acts[2] = {
      ...next.acts[2],
      archetype: "boss" as StickerActArchetype,
      bossName: next.acts[2].bossName || `Босс ${next.enemyName}`,
      bossPattern: next.acts[2].bossPattern || "hop",
    };
    notes.push("добавлен босс в 3-й акт");
  } else if (/башн/.test(instr)) {
    next.acts[1] = {
      ...next.acts[1],
      archetype: "tower",
    };
    notes.push("добавлена вертикальная башня");
  }

  const biomeMap: Array<[RegExp, StickerBiome]> = [
    [/космос|лун|ракет/, "space"],
    [/конфет|слад/, "candy"],
    [/снег|лед|лёд|зим/, "snow"],
    [/лес|трав/, "forest"],
    [/пустын|пес/, "desert"],
    [/замок|кам/, "castle"],
    [/подвод|океан|море/, "underwater"],
  ];
  for (const [re, biome] of biomeMap) {
    if (re.test(instr)) {
      next.acts.forEach((a) => {
        a.biome = biome;
      });
      notes.push(`сменён биом на ${biome}`);
      break;
    }
  }

  if (/выстрел|стрел|лазер/.test(instr)) {
    next.ability = "shoot";
    notes.push("способность выстрела");
  } else if (/рывок|ускор/.test(instr)) {
    next.ability = "dash";
    notes.push("способность рывка");
  } else if (/двойн|прыж/.test(instr)) {
    next.ability = "double_jump";
    notes.push("двойной прыжок");
  }

  return {
    bp: next,
    summary: notes.length > 0 ? `Правка: ${notes.join(", ")}` : `Обновлено по запросу: ${input.instruction.slice(0, 60)}`,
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
  }

  // Keep existing SVGs unless labels changed
  const existingSprites = snapshot.stickerPlatformer?.sprites;
  const labelsChanged =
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
