import {
  autofixFreeBlueprint,
  BACKDROP_TYPES,
  BG_MOTIF_TYPES,
  BIOME_TYPES,
  diffFreeBlueprints,
  ENEMY_SPRITES,
  FREE_ENTITY_BEHAVIORS,
  FREE_ENTITY_ROLES,
  FREE_HERO_ACTIONS,
  FREE_LAYOUT_TYPES,
  FREE_LOSE_TYPES,
  FREE_MAP_DENSITIES,
  FREE_MAP_SIZES,
  FREE_TRIGGER_THENS,
  FREE_TRIGGER_WHENS,
  FREE_WIN_TYPES,
  FreeBlueprintSchema,
  GameDefinitionSchema,
  HAZARD_STYLE_TYPES,
  HERO_ACCESSORY_TYPES,
  HERO_HAT_TYPES,
  HERO_SPRITES,
  instructionRequestsMechanicChange,
  ITEM_SPRITES,
  lintFreeBlueprint,
  PROP_STYLE_TYPES,
  stripEmojis,
  stripEmojisDeep,
  TILE_STYLE_TYPES,
  WEATHER_TYPES,
  type FreeBlueprint,
  type FreeLayoutType,
  type FreeLintCode,
  type FreeWinType,
  type GameDefinition,
  type GenerateGameRequest,
  type ReviseGameRequest,
  type ThemeConfig,
} from "@kids-game/shared";
import { z } from "zod";
import {
  buildFreeFromBlueprint,
  buildFreeStageFromBlueprint,
} from "../builders/freeBuilder.js";
import { generateFreshSeed } from "../builders/common.js";
import { selectAndThemeFreeArchetype } from "../freeArchetypes.js";
import { validateFreeGame } from "../freeValidator.js";
import { LlmClient, LlmError, type LlmMessage } from "../llmClient.js";
import {
  applySharedRevisionFields,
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

export const FREE_GENERATOR_TEMPERATURE = 0.7;
export const FREE_GENERATOR_MAX_TOKENS = 2500;

const RUSSIAN_SAFE_RULE =
  "Все тексты (title, summary, introLine, victoryLine, hero.name, entities[].name, customSprites[].name, stages[].name, controlsHint) пиши СТРОГО НА РУССКОМ ЯЗЫКЕ, без эмодзи и без жестокости (используй «догнать / поймать / остановить» вместо «убить»).";

const EXAMPLE_1_MAZE =
  '{"mode":"free","title":"Клад в Лабиринте","summary":"Лисёнок ищет звёзды в лабиринте и открывает портал.","introLine":"Собери звёзды и выберись из древнего лабиринта!","victoryLine":"Все сокровища собраны, ура!","genre":"Лабиринт","themeId":"detectives","accentColor":"#E5B24C","controlsHint":"Крестовина — движение, A — импульс, B — рывок","difficulty":"normal","palette":{"sky":"#1E2233","ground":"#3D4463","platform":"#616C94","accent":"#E5B24C","hazard":"#E11D48"},"hero":{"name":"Лисёнок","sprite":"fox","hat":"cap","accessory":"backpack","accessoryColor":"#E5B24C","color":"#E07A38","speed":74,"jumpForce":150,"gravity":320,"maxJumps":1,"dashEnabled":true,"freeAction":"pulse"},"customSprites":[],"entities":[{"id":"star_gem","name":"Звезда","role":"item","behavior":"collectible","sprite":"star","speed":0.2,"count":4},{"id":"maze_ghost","name":"Призрак","role":"enemy","behavior":"patrol","sprite":"ghost","speed":0.4,"count":2,"hp":2}],"stages":[{"name":"Тайный ход","biome":"castle","weather":"none","layout":"maze","layoutParams":{"size":"S","density":"low"},"win":{"type":"collect_n","target":"star_gem","n":3},"lose":[{"type":"hp_zero"},{"type":"timer_out","seconds":70}],"triggers":[],"difficulty":0.8},{"name":"Зал врат","biome":"castle","weather":"none","layout":"rooms","layoutParams":{"size":"S","density":"mid"},"win":{"type":"reach_exit"},"lose":[{"type":"hp_zero"}],"triggers":[{"when":"collected_all","then":"open_exit","entityId":"star_gem"}],"difficulty":1.0},{"name":"Остров теней","biome":"forest","weather":"clouds","layout":"islands","layoutParams":{"size":"S","density":"mid"},"win":{"type":"survive_seconds","seconds":15},"lose":[{"type":"hp_zero"}],"triggers":[{"when":"timer","then":"speed_up","value":8}],"difficulty":1.1}]}';

const EXAMPLE_2_ARENA =
  '{"mode":"free","title":"Космическая Арена","summary":"Робот отбивается от дронов и спасается на арене.","introLine":"Останови озорных дронов на орбитальной арене!","victoryLine":"Арена спасена, ты настоящий герой!","genre":"Арена","themeId":"space","accentColor":"#38BDF8","controlsHint":"Крестовина — движение, A — огонь, B — рывок","difficulty":"normal","palette":{"sky":"#0F1E36","ground":"#2A4763","platform":"#4C7596","accent":"#38BDF8","hazard":"#EF4444"},"hero":{"name":"Бип","sprite":"robot","hat":"helmet","accessory":"jetpack","accessoryColor":"#38BDF8","color":"#60A5FA","speed":76,"jumpForce":150,"gravity":320,"maxJumps":1,"dashEnabled":true,"freeAction":"shoot"},"customSprites":[],"entities":[{"id":"energy_bat","name":"Батарейка","role":"item","behavior":"collectible","sprite":"battery","speed":0.2,"count":4},{"id":"mini_drone","name":"Дрон","role":"enemy","behavior":"patrol","sprite":"drone","speed":0.4,"count":3,"hp":2},{"id":"fast_chaser","name":"Охотник","role":"enemy","behavior":"chase","sprite":"alien","speed":0.5,"count":2,"hp":2}],"stages":[{"name":"Арена выживания","biome":"space","weather":"stars","layout":"arena","layoutParams":{"size":"S","density":"low"},"win":{"type":"survive_seconds","seconds":15},"lose":[{"type":"hp_zero"}],"triggers":[{"when":"timer","then":"speed_up","value":8}],"difficulty":0.85},{"name":"Отсек дронов","biome":"space","weather":"stars","layout":"rooms","layoutParams":{"size":"S","density":"mid"},"win":{"type":"defeat_n","target":"mini_drone","n":3},"lose":[{"type":"hp_zero"}],"triggers":[],"difficulty":1.0},{"name":"Выход к шаттлу","biome":"snow","weather":"snow","layout":"islands","layoutParams":{"size":"S","density":"mid"},"win":{"type":"reach_exit"},"lose":[{"type":"hp_zero"}],"triggers":[{"when":"collected_all","then":"open_exit","entityId":"energy_bat"}],"difficulty":1.15}]}';

const STARTER_TWISTS = [
  "при сборе всех предметов открывается выход (collected_all -> open_exit)",
  "через 8–10 секунд герой ускоряется (timer -> speed_up)",
  "после сбора 2 предметов враги пугаются и убегают (collected_n -> enemies_flee)",
  "на 3-м этапе добавь хитрую ловушку timed_hazard или турель turret",
];

function buildStarterIdeasHint(rng: () => number = Math.random): string {
  const layouts: FreeLayoutType[] = [...FREE_LAYOUT_TYPES];
  const wins: FreeWinType[] = [...FREE_WIN_TYPES];
  const pick = <T,>(arr: T[]): T => arr[Math.floor(rng() * arr.length)];
  const l1 = pick(layouts);
  const l2 = pick(layouts.filter((l) => l !== l1));
  const l3 = pick(layouts.filter((l) => l !== l2));
  const w1 = pick(wins);
  const w2 = pick(wins.filter((w) => w !== w1));
  const w3 = pick(wins.filter((w) => w !== w2));
  const twist = pick(STARTER_TWISTS);
  return [
    "ИДЕИ ДЛЯ СТАРТА (можно отвергнуть, если противоречат замыслу ребёнка):",
    `- Этап 1: карта "${l1}", цель "${w1}";`,
    `- Этап 2: карта "${l2}", цель "${w2}";`,
    `- Этап 3: карта "${l3}", цель "${w3}";`,
    `- Твист: ${twist}.`,
  ].join("\n");
}

export function buildFreeGeneratorSystemPrompt(themeConfig?: ThemeConfig): string {
  const lines: string[] = [
    "Ты — геймдизайнер 16-битных игр с видом сверху (top-down, mode='free') для детей 6–13 лет.",
    "Преврати идею ребёнка в декларативный сценарий FreeBlueprint (ровно 3 этапа, 1–6 общих сущностей, без JS-кода) и верни СТРОГО ОДИН валидный JSON-объект без пояснений вокруг.",
    "",
    "КОМПАКТНЫЙ СЛОВАРЬ V1:",
    `- hero.sprite: ${HERO_SPRITES.join(", ")}`,
    `- hero.hat: ${HERO_HAT_TYPES.join(", ")} | hero.accessory: ${HERO_ACCESSORY_TYPES.join(", ")}`,
    `- hero.freeAction (кнопка A): ${FREE_HERO_ACTIONS.join(" | ")} (shoot=стрельба с автоприцелом, обязательно при defeat_n; pulse=импульс-оглушение; кнопка B всегда рывок)`,
    `- entities[] (1..6): { id: ^[a-z][a-z0-9_]{1,15}$, name (рус, 2..24), role: ${FREE_ENTITY_ROLES.join("|")}, behavior: ${FREE_ENTITY_BEHAVIORS.join("|")}, sprite: ENEMY_SPRITES/ITEM_SPRITES или "custom:0"/"custom:1", speed: 0.1..1.0 (для chase <= 0.75!), count: 1..12, hp?: 1..5 }`,
    `- ENEMY_SPRITES: ${ENEMY_SPRITES.join(", ")}`,
    `- ITEM_SPRITES: ${ITEM_SPRITES.join(", ")}`,
    '- customSprites[] (0..2, опционально): { name (рус), half: 12 строк по 6 символов из [.1234] (заполненность 15%..90%) }',
    `- stages[3] (ровно 3 этапа):`,
    `  * biome: ${BIOME_TYPES.join("|")} | weather: ${WEATHER_TYPES.join("|")}`,
    `  * visualStyle?: backdrop(${BACKDROP_TYPES.join("|")}), bgMotif(${BG_MOTIF_TYPES.join("|")}), tileStyle(${TILE_STYLE_TYPES.join("|")}), propStyle(${PROP_STYLE_TYPES.join("|")}), hazardStyle(${HAZARD_STYLE_TYPES.join("|")})`,
    `  * layout: ${FREE_LAYOUT_TYPES.join(" | ")}`,
    `  * layoutParams: { size: ${FREE_MAP_SIZES.join("|")}, density: ${FREE_MAP_DENSITIES.join("|")} }`,
    `  * win: { type: ${FREE_WIN_TYPES.join("|")}, target?: entityId, n?: 1..20, seconds?: 10..60 }`,
    `  * lose (1..2): [{ type: ${FREE_LOSE_TYPES.join("|")}, seconds?: 30..180 }]`,
    `  * triggers (0..3): [{ when: ${FREE_TRIGGER_WHENS.join("|")}, then: ${FREE_TRIGGER_THENS.join("|")}, entityId?: string, value?: number }]`,
    "  * difficulty: 0.6..1.5",
    "",
    "ЖЁСТКИЕ ПРАВИЛА ПРОХОДИМОСТИ:",
    "1. Цели 3 этапов должны быть разными (минимум 2 разных win.type среди 3 этапов).",
    "2. Для collect_n target обязан ссылаться на сущность с behavior='collectible', и win.n <= entity.count.",
    "3. Для defeat_n target обязан ссылаться на врага (role='enemy', behavior!='collectible'), win.n <= entity.count, и hero.freeAction='shoot'.",
    "4. Для chase скорость <= 0.75; на карте size='S' при lose='caught' суммарно не более 3 преследователей.",
    "5. Для survive_seconds ставь 15..45 секунд (не больше 90). Если есть timer_out, давай запас >= 50..80 секунд.",
    "6. Триггер open_exit используй ТОЛЬКО когда win.type='reach_exit'.",
    "7. НЕ задавай seed и размеры карты в пикселях — их генерирует сервер.",
    `8. ${RUSSIAN_SAFE_RULE}`,
    "",
    "ЭТАЛОННЫЙ ПРИМЕР 1 (лабиринт со сбором):",
    EXAMPLE_1_MAZE,
    "",
    "ЭТАЛОННЫЙ ПРИМЕР 2 (арена выживания и стрельбы):",
    EXAMPLE_2_ARENA,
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

export function buildFreeUserPrompt(
  input: GenerateGameRequest,
  rng: () => number = Math.random
): string {
  const parts: string[] = [
    "Создай 16-битную игру с видом сверху (mode='free', FreeBlueprint) по идее ребёнка:",
  ];
  if (input.freeIdea) parts.push(`- Идея ребёнка: ${input.freeIdea}`);
  if (input.customTheme) parts.push(`- Мир / тема: ${input.customTheme}`);
  if (input.themeId && input.themeId !== "custom") {
    parts.push(`- themeId: ${input.themeId}`);
  }
  if (input.hero) parts.push(`- Главный герой: ${input.hero}`);
  if (input.goal) parts.push(`- Цель игры: ${input.goal}`);
  parts.push("", buildStarterIdeasHint(rng));
  parts.push(
    "Верни СТРОГО один JSON FreeBlueprint с 3 разными этапами, заполни introLine и victoryLine на русском без эмодзи."
  );
  return parts.join("\n");
}

export function buildFreeReviserSystemPrompt(): string {
  return [
    "Ты — ИИ-редактор 16-битных игр с видом сверху (FreeBlueprint, mode='free') для детей 6–13 лет.",
    "Верни СТРОГО один JSON-объект:",
    '{ "blueprint": <FreeBlueprint>, "changeSummary": "<1 короткое предложение на русском о том, что изменилось>" }',
    "",
    "СЛОВАРЬ V1:",
    `- hero.sprite: ${HERO_SPRITES.join(", ")}`,
    `- hero.freeAction: ${FREE_HERO_ACTIONS.join(" | ")}`,
    `- entities[].role: ${FREE_ENTITY_ROLES.join("|")} | behavior: ${FREE_ENTITY_BEHAVIORS.join("|")}`,
    `- stages[3].layout: ${FREE_LAYOUT_TYPES.join("|")} | size: ${FREE_MAP_SIZES.join("|")} | density: ${FREE_MAP_DENSITIES.join("|")}`,
    `- stages[3].win.type: ${FREE_WIN_TYPES.join("|")} | lose.type: ${FREE_LOSE_TYPES.join("|")}`,
    `- triggers: when(${FREE_TRIGGER_WHENS.join("|")}) -> then(${FREE_TRIGGER_THENS.join("|")})`,
    "",
    RUSSIAN_SAFE_RULE,
    "Меняй конкретные поля FreeBlueprint (сущности, этапы, карту, цель, триггеры, биом), чтобы просьба ребёнка реально отразилась в геймплее. Не меняй seed.",
  ].join("\n");
}

function stripUntrustedServerFields(raw: unknown, coverArt?: GenerateGameRequest["coverArt"]): unknown {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return raw;
  }
  const obj = raw as Record<string, unknown>;
  obj.mode = "free";
  delete obj.seed;
  if (typeof obj.genre === "string") {
    const trimmed = obj.genre.trim().slice(0, 32);
    obj.genre = trimmed.length >= 2 ? trimmed : "Приключение";
  }
  if (typeof obj.themeId === "string") {
    const trimmed = obj.themeId.trim().slice(0, 40);
    obj.themeId = trimmed.length >= 2 ? trimmed : "custom";
  }
  if (typeof obj.controlsHint === "string") {
    const trimmed = obj.controlsHint.trim().slice(0, 160);
    if (trimmed.length < 3) {
      delete obj.controlsHint;
    } else {
      obj.controlsHint = trimmed;
    }
  }
  if (Array.isArray(obj.stages)) {
    for (const st of obj.stages) {
      if (st && typeof st === "object" && !Array.isArray(st)) {
        const sObj = st as Record<string, unknown>;
        delete sObj.seed;
        delete sObj.width;
        delete sObj.height;
      }
    }
  }
  normalizeGenerateCoverArt(obj, coverArt);
  return obj;
}

const FATAL_LLM_CODES = new Set([
  "LLM_TIMEOUT",
  "LLM_SIMULATED_ERROR",
  "LLM_CONFIG_ERROR",
  "LLM_NETWORK_ERROR",
]);

function isFatalLlmError(err: unknown): boolean {
  if (!(err instanceof LlmError)) return false;
  if (FATAL_LLM_CODES.has(err.code)) return true;
  if (
    err.code === "LLM_HTTP_ERROR" &&
    (err.statusCode === 401 || err.statusCode === 402 || err.statusCode === 429)
  ) {
    return true;
  }
  return false;
}

function rebuildWinningStages(
  built: GameDefinition,
  bp: FreeBlueprint,
  validation: ReturnType<typeof validateFreeGame>
): GameDefinition {
  if (!built.free) return built;
  const stages = built.free.stages.map((st, idx) => {
    const rep = validation.stages[idx];
    if (rep?.winningSeed && rep.winningSeed !== st.seed) {
      return buildFreeStageFromBlueprint(bp, idx, rep.winningSeed);
    }
    return st;
  });
  return {
    ...built,
    free: {
      ...built.free,
      stages,
    },
    ...(built.freeBlueprint
      ? {
          freeBlueprint: {
            ...built.freeBlueprint,
            stages: built.freeBlueprint.stages.map((s, idx) => ({
              ...s,
              seed: stages[idx].seed,
            })),
          },
        }
      : {}),
  };
}

export interface GenerateFreePipelineOptions {
  maxRetries?: number;
  simulateError?: string;
  headers?: Record<string, string | string[] | undefined>;
  themeConfig?: ThemeConfig;
  prebuiltRawJson?: unknown;
}

/**
 * Full Free-mode generation pipeline (Section 2):
 * LLM -> Zod -> freeLint -> retry (<= 2 with error codes only) -> autofix ->
 * freeBuilder -> BFS + 3-seed headless bot (<= 150ms/stage) -> curated archetype fallback.
 */
export async function generateFreeGameWithPipeline(
  input: GenerateGameRequest,
  llmClient: LlmClient,
  options?: GenerateFreePipelineOptions
): Promise<GameDefinition> {
  const maxRetries = Math.min(2, options?.maxRetries ?? llmClient.config.maxRetries);
  const systemPrompt = buildFreeGeneratorSystemPrompt(options?.themeConfig);
  const userPrompt = buildFreeUserPrompt(input);
  const messages: LlmMessage[] = [
    { role: "system", content: systemPrompt },
    { role: "user", content: userPrompt },
  ];

  let lastValidBp: FreeBlueprint | undefined;
  let lastLintCodes: FreeLintCode[] = [];
  let retriesUsed = 0;

  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    retriesUsed = attempt;
    let rawJson: unknown;
    try {
      rawJson =
        attempt === 0 && options?.prebuiltRawJson !== undefined
          ? options.prebuiltRawJson
          : await llmClient.chatJson<unknown>(messages, {
              expectJson: true,
              disableReasoning: true,
              maxTokens: FREE_GENERATOR_MAX_TOKENS,
              temperature: FREE_GENERATOR_TEMPERATURE,
              simulateError: options?.simulateError,
              headers: options?.headers,
            });
    } catch (err) {
      if (isFatalLlmError(err)) {
        throw err;
      }
      if (attempt < maxRetries) {
        const errMsg = err instanceof Error ? err.message : "Невалидный JSON";
        messages.push({
          role: "user",
          content: `Ошибка формата (${errMsg}). Верни строго один валидный JSON FreeBlueprint без пояснений и без эмодзи.`,
        });
        continue;
      }
      break;
    }

    const sanitized = stripUntrustedServerFields(
      stripEmojisDeep(rawJson),
      input.coverArt
    );

    const parsed = FreeBlueprintSchema.safeParse(sanitized);
    if (!parsed.success) {
      const errSummary = formatZodIssues(parsed.error.issues);
      if (attempt < maxRetries) {
        // Send ONLY error codes & short messages, NOT the full previous JSON
        messages.push({
          role: "user",
          content: `Исправь ошибки схемы Zod и верни новый валидный JSON FreeBlueprint без эмодзи: ${errSummary}`,
        });
        continue;
      }
      break;
    }

    const bp = parsed.data;
    lastValidBp = bp;

    const lintIssues = lintFreeBlueprint(bp);
    if (lintIssues.length > 0) {
      lastLintCodes = Array.from(new Set(lintIssues.map((i) => i.code)));
      if (attempt < maxRetries) {
        const codesSummary = lintIssues
          .slice(0, 6)
          .map((i) => `${i.code}: ${i.message}`)
          .join("; ");
        messages.push({
          role: "user",
          content: `Исправь ошибки правил игры и верни обновлённый JSON FreeBlueprint без эмодзи: ${codesSummary}`,
        });
        continue;
      }
      // Retries exhausted with lint issues -> proceed to deterministic autofix below
      break;
    }

    // Build & validate (BFS + 3-seed bot + passive threats)
    const built = buildFreeFromBlueprint(bp, generateFreshSeed());
    const validation = validateFreeGame(built, bp);
    if (validation.ok) {
      const finalDef = rebuildWinningStages(built, bp, validation);
      const checked = GameDefinitionSchema.safeParse({
        ...finalDef,
        generationMeta: {
          status: attempt > 0 ? "repaired" : "llm",
          retries: attempt,
          ...(lastLintCodes.length > 0 ? { lintCodes: lastLintCodes } : {}),
          validationMs: validation.totalDurationMs,
        },
      });
      if (checked.success) {
        return checked.data;
      }
    }

    // Check if timer conflict after BFS can be deterministically fixed immediately
    if (validation.reasons.some((r) => r.includes("TIMER_CONFLICT"))) {
      const timerFixed = autofixFreeBlueprint(bp, {
        stageMinTimesSec: validation.stages.map((s) => s.estimatedMinSeconds),
      });
      if (FreeBlueprintSchema.safeParse(timerFixed.blueprint).success) {
        const rebuilt = buildFreeFromBlueprint(timerFixed.blueprint, generateFreshSeed());
        const reval = validateFreeGame(rebuilt, timerFixed.blueprint);
        if (reval.ok) {
          const finalDef = rebuildWinningStages(rebuilt, timerFixed.blueprint, reval);
          const checked = GameDefinitionSchema.safeParse({
            ...finalDef,
            generationMeta: {
              status: "autofixed",
              retries: attempt,
              lintCodes: Array.from(new Set([...lastLintCodes, ...timerFixed.appliedCodes])),
              autofixApplied: true,
              validationMs: reval.totalDurationMs,
            },
          });
          if (checked.success) {
            return checked.data;
          }
        }
      }
    }

    if (attempt < maxRetries) {
      const valSummary = validation.reasons.slice(0, 4).join("; ");
      messages.push({
        role: "user",
        content: `Этап не прошёл проверку проходимости (${valSummary}). Упрости условия или снизь скорость/количество врагов и верни новый JSON FreeBlueprint.`,
      });
      continue;
    }
  }

  // Deterministic autofix layer on lastValidBp
  if (lastValidBp) {
    const fixed = autofixFreeBlueprint(lastValidBp);
    const parsedFixed = FreeBlueprintSchema.safeParse(fixed.blueprint);
    if (parsedFixed.success) {
      const built = buildFreeFromBlueprint(parsedFixed.data, generateFreshSeed());
      let validation = validateFreeGame(built, parsedFixed.data);
      let candidateBp = parsedFixed.data;
      let candidateDef = built;
      const appliedCodes = new Set<FreeLintCode>([
        ...lastLintCodes,
        ...fixed.appliedCodes,
      ]);

      if (!validation.ok && validation.reasons.some((r) => r.includes("TIMER_CONFLICT"))) {
        const timerFixed = autofixFreeBlueprint(candidateBp, {
          stageMinTimesSec: validation.stages.map((s) => s.estimatedMinSeconds),
        });
        for (const c of timerFixed.appliedCodes) appliedCodes.add(c);
        const reParsed = FreeBlueprintSchema.safeParse(timerFixed.blueprint);
        if (reParsed.success) {
          candidateBp = reParsed.data;
          candidateDef = buildFreeFromBlueprint(candidateBp, generateFreshSeed());
          validation = validateFreeGame(candidateDef, candidateBp);
        }
      }

      if (validation.ok) {
        const finalDef = rebuildWinningStages(candidateDef, candidateBp, validation);
        const checked = GameDefinitionSchema.safeParse({
          ...finalDef,
          generationMeta: {
            status: "autofixed",
            retries: retriesUsed,
            lintCodes: Array.from(appliedCodes),
            autofixApplied: true,
            validationMs: validation.totalDurationMs,
          },
        });
        if (checked.success) {
          return checked.data;
        }
      }
    }
  }

  // Final guaranteed fallback: curated archetype themed to the child's idea
  const { archetypeId, blueprint } = selectAndThemeFreeArchetype(
    input,
    options?.themeConfig
  );
  const archBuilt = buildFreeFromBlueprint(blueprint, generateFreshSeed());
  const archValidation = validateFreeGame(archBuilt, blueprint);
  const finalArchDef = archValidation.ok
    ? rebuildWinningStages(archBuilt, blueprint, archValidation)
    : archBuilt;

  return GameDefinitionSchema.parse({
    ...finalArchDef,
    generationMeta: {
      status: "archetype_fallback",
      retries: retriesUsed,
      ...(lastLintCodes.length > 0 ? { lintCodes: lastLintCodes } : {}),
      archetypeId,
      validationMs: archValidation.totalDurationMs,
    },
  });
}

const FreeReviseEnvelopeSchema = z.object({
  blueprint: z.unknown().optional(),
  changeSummary: z.string().min(2).max(240).optional(),
});

export interface ReviseFreeOptions {
  maxRetries?: number;
  simulateError?: string;
  headers?: Record<string, string | string[] | undefined>;
}

export async function reviseFreeGameWithDiff(
  snapshot: GameDefinition,
  input: ReviseGameRequest,
  llmClient: LlmClient,
  options?: ReviseFreeOptions
): Promise<{ definition: GameDefinition; changeSummary: string }> {
  const prevBlueprint = snapshot.freeBlueprint;
  if (!prevBlueprint || !snapshot.free) {
    throw new LlmError(
      "LLM_REVISION_FAILED",
      "У этой свободной игры отсутствует исходный FreeBlueprint для правки.",
      false,
      422
    );
  }

  const maxRetries = Math.max(1, options?.maxRetries ?? llmClient.config.maxRetries);
  const edits = buildRevisionEditsLines(input);
  const messages: LlmMessage[] = [
    { role: "system", content: buildFreeReviserSystemPrompt() },
    {
      role: "user",
      content: [
        "Пожелания ребёнка:",
        ...edits,
        "",
        "Текущий FreeBlueprint:",
        JSON.stringify(prevBlueprint),
      ].join("\n"),
    },
  ];

  let lastError: LlmError | undefined;
  let emptyDiffRetried = false;

  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    try {
      const rawJson = await llmClient.chatJson<unknown>(messages, {
        expectJson: true,
        disableReasoning: true,
        maxTokens: 2800,
        temperature: 0.45,
        simulateError: options?.simulateError,
        headers: options?.headers,
      });

      const env = FreeReviseEnvelopeSchema.safeParse(rawJson);
      const rawObj =
        rawJson && typeof rawJson === "object" && !Array.isArray(rawJson)
          ? (rawJson as Record<string, unknown>)
          : undefined;
      const candidateRaw = env.success
        ? (env.data.blueprint ?? rawJson)
        : (rawObj?.blueprint ?? rawJson);
      const rawSummary = env.success ? env.data.changeSummary : undefined;

      const sanitized = stripEmojisDeep(candidateRaw);
      if (sanitized && typeof sanitized === "object" && !Array.isArray(sanitized)) {
        const obj = sanitized as Record<string, unknown>;
        applySharedRevisionFields(obj, snapshot);
        stripUntrustedServerFields(obj, snapshot.coverArt ?? undefined);
      }

      const parsed = FreeBlueprintSchema.safeParse(sanitized);
      if (!parsed.success) {
        const errSummary = formatZodIssues(parsed.error.issues);
        lastError = new LlmError(
          "LLM_SCHEMA_VALIDATION",
          `Обновлённая свободная игра не прошла проверку схемы: ${errSummary}`,
          true,
          502
        );
        if (attempt < maxRetries) {
          messages.push({
            role: "user",
            content: `Исправь ошибки схемы FreeBlueprint и верни {"blueprint": <FreeBlueprint>, "changeSummary": "..."}: ${errSummary}`,
          });
          continue;
        }
        throw lastError;
      }

      let candidateBp = parsed.data;
      const lintIssues = lintFreeBlueprint(candidateBp);
      if (lintIssues.length > 0) {
        const fixed = autofixFreeBlueprint(candidateBp);
        const reParsed = FreeBlueprintSchema.safeParse(fixed.blueprint);
        if (reParsed.success) {
          candidateBp = reParsed.data;
        }
      }

      const diff = diffFreeBlueprints(prevBlueprint, candidateBp);
      const needsMechanicChange = instructionRequestsMechanicChange(input.instruction);
      const diffInsufficient =
        !diff.hasAnyChange || (diff.onlyTextChanged && needsMechanicChange);

      if (diffInsufficient && !emptyDiffRetried && attempt < maxRetries) {
        emptyDiffRetried = true;
        messages.push({
          role: "user",
          content:
            "В обновлённом FreeBlueprint нет реальных геймплейных изменений (поменялся только текст или ничего не изменилось). Обязательно внеси запрошенные изменения в entities, stages[].layout, win, lose или triggers и верни JSON.",
        });
        continue;
      }

      // Preserve stage seed if layout and layoutParams did NOT change
      const prevStages = snapshot.free.stages;
      const stageSeeds: [number, number, number] = [
        !diff.stageLayoutChanged[0] ? prevStages[0].seed : generateFreshSeed(),
        !diff.stageLayoutChanged[1] ? prevStages[1].seed : generateFreshSeed(),
        !diff.stageLayoutChanged[2] ? prevStages[2].seed : generateFreshSeed(),
      ];

      let built = buildFreeFromBlueprint(
        candidateBp,
        prevBlueprint.seed ?? generateFreshSeed(),
        stageSeeds
      );
      let validation = validateFreeGame(built, candidateBp);

      if (!validation.ok && validation.reasons.some((r) => r.includes("TIMER_CONFLICT"))) {
        const timerFixed = autofixFreeBlueprint(candidateBp, {
          stageMinTimesSec: validation.stages.map((s) => s.estimatedMinSeconds),
        });
        const reParsed = FreeBlueprintSchema.safeParse(timerFixed.blueprint);
        if (reParsed.success) {
          candidateBp = reParsed.data;
          built = buildFreeFromBlueprint(
            candidateBp,
            prevBlueprint.seed ?? generateFreshSeed(),
            stageSeeds
          );
          validation = validateFreeGame(built, candidateBp);
        }
      }

      if (!validation.ok) {
        lastError = new LlmError(
          "LLM_REVISION_FAILED",
          `Обновлённая игра не прошла проверку проходимости: ${validation.reasons.slice(0, 2).join("; ")}`,
          true,
          502
        );
        if (attempt < maxRetries) {
          messages.push({
            role: "user",
            content: `Обновлённые этапы не прошли проверку проходимости (${validation.reasons.slice(0, 3).join("; ")}). Сделай игру проходимой и верни JSON.`,
          });
          continue;
        }
        throw lastError;
      }

      const finalDef = rebuildWinningStages(built, candidateBp, validation);
      const checkedDef = GameDefinitionSchema.safeParse({
        ...finalDef,
        generationMeta: {
          ...snapshot.generationMeta,
          status: lintIssues.length > 0 ? "autofixed" : "llm",
          retries: attempt,
          validationMs: validation.totalDurationMs,
        },
      });
      if (!checkedDef.success) {
        const errSummary = formatZodIssues(checkedDef.error.issues);
        lastError = new LlmError(
          "LLM_SCHEMA_VALIDATION",
          `Обновлённая свободная игра не прошла проверку GameDefinition: ${errSummary}`,
          true,
          502
        );
        if (attempt < maxRetries) {
          messages.push({
            role: "user",
            content: `Исправь ошибки схемы обновлённой игры (${errSummary}) и верни JSON.`,
          });
          continue;
        }
        throw lastError;
      }

      const cleanSummary =
        (diff.hasStructuralChange ? diff.summary : undefined) ||
        (rawSummary ? stripEmojis(rawSummary).trim() : "") ||
        diff.summary ||
        "Свободная игра обновлена";

      return {
        definition: checkedDef.data,
        changeSummary: cleanSummary.slice(0, 220),
      };
    } catch (err) {
      if (err instanceof LlmError) {
        if (
          (err.code === "LLM_INVALID_JSON" || err.code === "LLM_EMPTY_RESPONSE") &&
          attempt < maxRetries
        ) {
          lastError = err;
          messages.push({
            role: "user",
            content: `Ошибка JSON (${err.message}). Верни строго {"blueprint": <FreeBlueprint>, "changeSummary": "..."} без эмодзи.`,
          });
          continue;
        }
        throw err;
      }
      throw new LlmError(
        "LLM_REVISION_FAILED",
        "Не удалось применить правки к свободной игре. Старая версия сохранена.",
        true,
        502,
        err
      );
    }
  }

  throw (
    lastError ??
    new LlmError(
      "LLM_REVISION_FAILED",
      "Не удалось применить правки к свободной игре. Старая версия сохранена.",
      true,
      502
    )
  );
}

export const freeGenreHandler: GenreHandler = {
  mode: "free",
  labelGenitive: "свободной игры",
  blueprintName: "FreeBlueprint",
  defaultReviseSummary: "Свободная игра обновлена",
  generateInvalidJsonHint: "валидный JSON FreeBlueprint для свободной игры",

  buildGeneratorPrompts(
    input: GenerateGameRequest,
    themeConfig?: ThemeConfig
  ): GenrePrompts {
    return {
      systemPrompt: buildFreeGeneratorSystemPrompt(themeConfig),
      userPrompt: buildFreeUserPrompt(input),
    };
  },

  buildReviserPrompts(
    snapshot: GameDefinition,
    input: ReviseGameRequest
  ): PreparedRevisionPrompts {
    const edits = buildRevisionEditsLines(input);
    const hasBlueprint = Boolean(snapshot.freeBlueprint);
    return {
      systemPrompt: buildFreeReviserSystemPrompt(),
      userPrompt: [
        "Пожелания ребёнка:",
        ...edits,
        "",
        "Текущая игра:",
        JSON.stringify(snapshot.freeBlueprint ?? snapshot),
      ].join("\n"),
      maxTokens: 2800,
      hasBlueprint,
      expectedShapeHint: '{ "blueprint": <FreeBlueprint>, "changeSummary": "..." }',
    };
  },

  extractBlueprint(definition: GameDefinition): unknown | undefined {
    return definition.freeBlueprint;
  },

  isBlueprintGeneratePayload(_sanitized: unknown): boolean {
    return true;
  },

  parseAndBuildGenerateBlueprint(
    sanitized: unknown,
    input: GenerateGameRequest
  ): BlueprintParseResult {
    const cleaned = stripUntrustedServerFields(sanitized, input.coverArt);
    const parsed = FreeBlueprintSchema.safeParse(cleaned);
    if (!parsed.success) {
      const errorSummary = formatZodIssues(parsed.error.issues);
      return {
        ok: false,
        errorSummary,
        errorMessage: `Сценарий свободной игры не прошёл проверку схемы: ${errorSummary}`,
        retryPrompt: `Исправь ошибки схемы FreeBlueprint и верни строго JSON без эмодзи: ${errorSummary}`,
      };
    }
    const fixed = autofixFreeBlueprint(parsed.data);
    const finalBp = FreeBlueprintSchema.parse(fixed.blueprint);
    return {
      ok: true,
      definition: buildFreeFromBlueprint(finalBp, generateFreshSeed()),
    };
  },

  parseAndBuildReviseBlueprint(
    sanitized: unknown,
    snapshot: GameDefinition
  ): BlueprintParseResult {
    if (sanitized && typeof sanitized === "object" && !Array.isArray(sanitized)) {
      const obj = sanitized as Record<string, unknown>;
      applySharedRevisionFields(obj, snapshot);
      stripUntrustedServerFields(obj, snapshot.coverArt ?? undefined);
    }
    const parsed = FreeBlueprintSchema.safeParse(sanitized);
    if (!parsed.success) {
      const errorSummary = formatZodIssues(parsed.error.issues);
      return {
        ok: false,
        errorSummary,
        errorMessage: `Обновлённая свободная игра не прошла проверку схемы: ${errorSummary}`,
        retryPrompt: `Исправь ошибки схемы FreeBlueprint: ${errorSummary}`,
      };
    }
    const fixed = autofixFreeBlueprint(parsed.data);
    const finalBp = FreeBlueprintSchema.parse(fixed.blueprint);
    return {
      ok: true,
      definition: buildFreeFromBlueprint(finalBp, generateFreshSeed()),
    };
  },

  validateDefinition(definition: GameDefinition): GameDefinition {
    const out: GameDefinition = { ...definition, mode: "free" };
    delete out.level;
    delete out.levels;
    delete out.blueprint;
    delete out.shooter;
    delete out.shooterBlueprint;
    delete out.puzzle;
    delete out.puzzleBlueprint;
    return out;
  },
};
