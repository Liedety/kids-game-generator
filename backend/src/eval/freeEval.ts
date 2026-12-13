import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  BIOME_TYPES,
  ENEMY_SPRITES,
  FREE_LAYOUT_TYPES,
  FREE_WIN_TYPES,
  GameDefinitionSchema,
  hasEmoji,
  HERO_SPRITES,
  ITEM_SPRITES,
  lintFreeBlueprint,
  type FreeBlueprint,
  type FreeEntityBehavior,
  type FreeLayoutType,
  type FreeWinType,
  type GameDefinition,
  type GenerationStatus,
} from "@kids-game/shared";
import { z } from "zod";
import { validateFreeGame } from "../services/freeValidator.js";
import { generateGame } from "../services/gameGenerator.js";
import { LlmClient } from "../services/llmClient.js";
import {
  createModerationService,
  type ModerationService,
} from "../services/moderationService.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(__dirname, "../../..");
export const DEFAULT_IDEAS_PATH = path.resolve(__dirname, "../../eval/ideas.json");
export const DEFAULT_EVAL_OUT_DIR = path.join(REPO_ROOT, "data/eval");

export const FREE_EVAL_THRESHOLDS = {
  minPassRate: 0.9,
  maxFallbackRate: 0.15,
  minUniqueCombos: 20,
  maxP95Ms: 30_000,
} as const;

export const FreeEvalIdeaSchema = z.object({
  id: z.string().trim().min(1).max(40),
  category: z.string().trim().min(1).max(40),
  idea: z.string().trim().min(4).max(400),
  hero: z.string().trim().min(1).max(40).optional(),
  theme: z.string().trim().min(1).max(40).optional(),
});
export type FreeEvalIdea = z.infer<typeof FreeEvalIdeaSchema>;

export interface FreeEvalItemResult {
  id: string;
  category: string;
  idea: string;
  passed: boolean;
  status: GenerationStatus | "error";
  retries: number;
  lintCodes: string[];
  archetypeId?: string;
  durationMs: number;
  validationMs: number;
  comboSignature: string;
  title?: string;
  failureReasons: string[];
}

export interface FreeEvalThresholdChecks {
  passRateOk: boolean;
  fallbackRateOk: boolean;
  uniqueCombosOk: boolean;
  p95MsOk: boolean;
  allPassed: boolean;
}

export interface FreeEvalSummary {
  total: number;
  passedCount: number;
  passRate: number;
  fallbackCount: number;
  fallbackRate: number;
  uniqueComboCount: number;
  minRequiredCombos: number;
  p50Ms: number;
  p95Ms: number;
  meanMs: number;
  statusCounts: Record<string, number>;
  lintCodeCounts: Record<string, number>;
  thresholds: FreeEvalThresholdChecks;
}

export interface FreeEvalReport {
  generatedAt: string;
  mode: "live" | "mock";
  modelName: string;
  totalDurationMs: number;
  summary: FreeEvalSummary;
  results: FreeEvalItemResult[];
}

export function loadFreeEvalIdeas(ideasPath = DEFAULT_IDEAS_PATH): FreeEvalIdea[] {
  const raw = fs.readFileSync(ideasPath, "utf-8");
  const parsed = z.array(FreeEvalIdeaSchema).min(1).parse(JSON.parse(raw));
  return parsed;
}

export function extractGameComboSignature(def: GameDefinition): string {
  if (!def.free || def.free.stages.length === 0) {
    return `${def.mode}:none`;
  }
  return def.free.stages
    .map((stage) => {
      const behaviors = Array.from(
        new Set(stage.instances.map((inst) => inst.behavior))
      ).sort();
      return `${stage.layout}:${stage.win.type}:${behaviors.join("+")}`;
    })
    .join(" | ");
}

export function computePercentile(values: readonly number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const rank = Math.ceil((p / 100) * sorted.length) - 1;
  const idx = Math.max(0, Math.min(sorted.length - 1, rank));
  return Math.round(sorted[idx] * 100) / 100;
}

export function computeFreeEvalSummary(
  results: readonly FreeEvalItemResult[]
): FreeEvalSummary {
  const total = results.length;
  const passedCount = results.filter((r) => r.passed).length;
  const fallbackCount = results.filter(
    (r) => r.status === "archetype_fallback"
  ).length;
  const passRate = total > 0 ? passedCount / total : 0;
  const fallbackRate = total > 0 ? fallbackCount / total : 0;

  const uniqueCombos = new Set(
    results.map((r) => r.comboSignature).filter((s) => s.length > 0 && !s.startsWith("error:"))
  );
  const uniqueComboCount = uniqueCombos.size;
  const minRequiredCombos =
    total >= 30
      ? FREE_EVAL_THRESHOLDS.minUniqueCombos
      : Math.max(1, Math.floor((total * FREE_EVAL_THRESHOLDS.minUniqueCombos) / 30));

  const durations = results.map((r) => r.durationMs);
  const p50Ms = computePercentile(durations, 50);
  const p95Ms = computePercentile(durations, 95);
  const meanMs =
    durations.length > 0
      ? Math.round((durations.reduce((acc, v) => acc + v, 0) / durations.length) * 100) /
        100
      : 0;

  const statusCounts: Record<string, number> = {};
  const lintCodeCounts: Record<string, number> = {};
  for (const r of results) {
    statusCounts[r.status] = (statusCounts[r.status] ?? 0) + 1;
    for (const code of r.lintCodes) {
      lintCodeCounts[code] = (lintCodeCounts[code] ?? 0) + 1;
    }
  }

  const passRateOk = passRate >= FREE_EVAL_THRESHOLDS.minPassRate;
  const fallbackRateOk = fallbackRate <= FREE_EVAL_THRESHOLDS.maxFallbackRate;
  const uniqueCombosOk = uniqueComboCount >= minRequiredCombos;
  const p95MsOk = p95Ms <= FREE_EVAL_THRESHOLDS.maxP95Ms;

  return {
    total,
    passedCount,
    passRate,
    fallbackCount,
    fallbackRate,
    uniqueComboCount,
    minRequiredCombos,
    p50Ms,
    p95Ms,
    meanMs,
    statusCounts,
    lintCodeCounts,
    thresholds: {
      passRateOk,
      fallbackRateOk,
      uniqueCombosOk,
      p95MsOk,
      allPassed: passRateOk && fallbackRateOk && uniqueCombosOk && p95MsOk,
    },
  };
}

function hashText(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function buildMockBlueprintForPrompt(userText: string, seq: number): FreeBlueprint {
  const h = hashText(userText) + seq * 31;
  const layouts: FreeLayoutType[] = [...FREE_LAYOUT_TYPES];
  const stage12Wins: FreeWinType[] = [
    "collect_n",
    "reach_exit",
    "survive_seconds",
    "defeat_n",
    "deliver_n",
  ];
  const enemyBehaviors: FreeEntityBehavior[] = ["patrol", "chase", "flee", "turret"];

  const l1 = layouts[h % layouts.length];
  const l2 = layouts[(h + 1) % layouts.length];
  const l3 = layouts[(h + 2) % layouts.length];

  const w1 = stage12Wins[h % stage12Wins.length];
  const w2 = stage12Wins[(h + 1 + Math.floor(h / 4)) % stage12Wins.length];
  const w3: FreeWinType =
    h % 3 === 0 ? "defeat_boss" : stage12Wins[(h + 2 + Math.floor(h / 7)) % stage12Wins.length];

  const extraBehavior = enemyBehaviors[h % enemyBehaviors.length];
  const secondEnemyBehavior = enemyBehaviors[(h + 1) % enemyBehaviors.length];
  const useTimedHazard = h % 3 === 0;
  const heroAction =
    w1 === "defeat_n" || w2 === "defeat_n" || w3 === "defeat_n" || w3 === "defeat_boss"
      ? h % 2 === 0
        ? "shoot"
        : "slash"
      : (["shoot", "slash", "pulse"] as const)[h % 3];

  const biome1 = BIOME_TYPES[h % BIOME_TYPES.length];
  const biome2 = BIOME_TYPES[(h + 2) % BIOME_TYPES.length];
  const biome3 = BIOME_TYPES[(h + 5) % BIOME_TYPES.length];

  const heroSprite = HERO_SPRITES[h % HERO_SPRITES.length];
  const enemySprite1 = ENEMY_SPRITES[h % ENEMY_SPRITES.length];
  const enemySprite2 = ENEMY_SPRITES[(h + 3) % ENEMY_SPRITES.length];
  const itemSprite = ITEM_SPRITES[h % ITEM_SPRITES.length];

  const makeStageWin = (w: FreeWinType) => {
    if (w === "collect_n") return { type: "collect_n" as const, target: "star_item", n: 4 };
    if (w === "deliver_n") return { type: "deliver_n" as const, target: "star_item", n: 2 };
    if (w === "defeat_n") return { type: "defeat_n" as const, target: "guard_bot", n: 2 };
    if (w === "defeat_boss") return { type: "defeat_boss" as const };
    if (w === "survive_seconds") return { type: "survive_seconds" as const, seconds: 12 };
    return { type: "reach_exit" as const };
  };

  const makeTriggers = (w: FreeWinType) => {
    if (w === "reach_exit" && h % 2 === 1) {
      return [{ when: "collected_all" as const, then: "open_exit" as const, entityId: "star_item" }];
    }
    if (w === "survive_seconds") {
      return [{ when: "timer" as const, then: "speed_up" as const, value: 6 }];
    }
    return [];
  };

  const entities: FreeBlueprint["entities"] = [
    {
      id: "star_item",
      name: "Сокровище",
      role: "item",
      behavior: "collectible",
      sprite: itemSprite,
      speed: 0.2,
      count: 5,
    },
    {
      id: "guard_bot",
      name: "Страж",
      role: "enemy",
      behavior: extraBehavior,
      sprite: enemySprite1,
      speed: extraBehavior === "chase" ? 0.45 : 0.4,
      count: 3,
      hp: 2,
    },
  ];

  if (h % 2 === 0 || secondEnemyBehavior !== extraBehavior) {
    entities.push({
      id: "scout_mob",
      name: "Разведчик",
      role: "enemy",
      behavior: secondEnemyBehavior,
      sprite: enemySprite2,
      speed: secondEnemyBehavior === "chase" ? 0.48 : 0.42,
      count: 2,
      hp: 2,
    });
  }

  if (useTimedHazard) {
    entities.push({
      id: "spark_trap",
      name: "Ловушка",
      role: "hazard",
      behavior: "timed_hazard",
      sprite: "fire_imp",
      speed: 0.2,
      count: 2,
    });
  }

  return {
    mode: "free",
    title: `Приключение ${seq + 1}`,
    summary: "Герой проходит три уникальных этапа с испытаниями.",
    introLine: "Вперёд навстречу приключениям!",
    victoryLine: "Все испытания пройдены успешно!",
    genre: "Приключение",
    themeId: "custom",
    accentColor: "#E5B24C",
    controlsHint: `Крестовина — движение, A — ${heroAction === "shoot" ? "огонь" : heroAction === "slash" ? "удар" : "импульс"}, B — рывок`,
    difficulty: "normal",
    palette: {
      sky: "#14243B",
      ground: "#2F5E4E",
      platform: "#4D826E",
      hazard: "#EF4444",
      accent: "#FFE066",
    },
    hero: {
      name: "Герой",
      sprite: heroSprite,
      color: "#F4B942",
      speed: 74,
      jumpForce: 150,
      gravity: 320,
      maxJumps: 1,
      dashEnabled: true,
      freeAction: heroAction,
    },
    customSprites: [],
    entities,
    stages: [
      {
        name: "Этап 1",
        biome: biome1,
        weather: "none",
        features: ["crates"],
        layout: l1,
        layoutParams: { size: "S", density: "low" },
        win: makeStageWin(w1),
        lose: [{ type: "hp_zero" }],
        triggers: makeTriggers(w1),
        difficulty: 0.85,
      },
      {
        name: "Этап 2",
        biome: biome2,
        weather: "clouds",
        lighting: h % 4 === 0 ? "dark" : "normal",
        features: ["plates", "boosts"],
        layout: l2,
        layoutParams: { size: "M", density: "mid" },
        win: makeStageWin(w2),
        lose: [{ type: "hp_zero" }],
        triggers: makeTriggers(w2),
        difficulty: 1.0,
      },
      {
        name: "Этап 3",
        biome: biome3,
        weather: "stars",
        features: ["crates", "boosts"],
        layout: l3,
        layoutParams: { size: "S", density: "mid" },
        win: makeStageWin(w3),
        ...(w3 === "defeat_boss"
          ? {
              boss: {
                name: "Главарь",
                sprite: enemySprite1,
                pattern: (["charge", "burst", "orbit"] as const)[h % 3],
                hp: 5,
              },
            }
          : {}),
        lose: [{ type: "hp_zero" }],
        triggers: makeTriggers(w3),
        difficulty: 1.1,
      },
    ],
  };
}

export function createMockFreeEvalLlmClient(): LlmClient {
  let seq = 0;
  return new LlmClient({
    baseUrl: "http://localhost:11434/v1",
    apiKey: "",
    model: "mock-eval",
    timeoutMs: 5000,
    maxRetries: 1,
    fetchImpl: (async (_url, init) => {
      const body = init?.body ? (JSON.parse(String(init.body)) as { messages?: Array<{ content?: string }> }) : {};
      const userMsg =
        body.messages?.find((m) => m.content?.includes("Идея ребёнка"))?.content ??
        body.messages?.[body.messages.length - 1]?.content ??
        `idea-${seq}`;
      const bp = buildMockBlueprintForPrompt(userMsg, seq);
      seq += 1;
      return new Response(
        JSON.stringify({
          choices: [{ message: { content: JSON.stringify(bp) } }],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }) as typeof fetch,
  });
}

export interface RunFreeEvalOptions {
  ideas: readonly FreeEvalIdea[];
  llmClient: LlmClient;
  moderationService?: ModerationService;
  concurrency?: number;
  mode?: "live" | "mock";
  modelName?: string;
}

export async function runFreeEval(options: RunFreeEvalOptions): Promise<FreeEvalReport> {
  const startTotal = performance.now();
  const moderation = options.moderationService ?? createModerationService();
  const ideas = options.ideas;
  const concurrency = Math.max(1, Math.min(6, options.concurrency ?? 2));
  const results: FreeEvalItemResult[] = new Array(ideas.length);
  let cursor = 0;

  async function evaluateOne(item: FreeEvalIdea): Promise<FreeEvalItemResult> {
    const startMs = performance.now();
    try {
      const def = await generateGame(
        {
          mode: "free",
          freeIdea: item.idea,
          ...(item.hero ? { hero: item.hero } : {}),
          ...(item.theme ? { customTheme: item.theme } : {}),
        },
        options.llmClient,
        { freeModeEnabled: true }
      );

      const failureReasons: string[] = [];
      const schemaCheck = GameDefinitionSchema.safeParse(def);
      if (!schemaCheck.success) {
        failureReasons.push(
          `Zod: ${schemaCheck.error.issues.map((i) => i.message).slice(0, 2).join("; ")}`
        );
      }

      if (hasEmoji(JSON.stringify(def))) {
        failureReasons.push("Обнаружены эмодзи в определении игры");
      }

      const modRes = moderation.moderateGameDefinition(def);
      if (!modRes.ok) {
        failureReasons.push(
          `Модерация: ${modRes.violations.map((v) => v.reason).slice(0, 2).join("; ")}`
        );
      }

      if (def.freeBlueprint) {
        const lint = lintFreeBlueprint(def.freeBlueprint);
        if (lint.length > 0) {
          failureReasons.push(
            `Линтер: ${lint.map((l) => l.code).join(", ")}`
          );
        }
      }

      const validation = validateFreeGame(def, def.freeBlueprint);
      if (!validation.ok) {
        failureReasons.push(...validation.reasons.slice(0, 3));
      }

      const meta = def.generationMeta;
      return {
        id: item.id,
        category: item.category,
        idea: item.idea,
        passed: failureReasons.length === 0,
        status: meta?.status ?? "llm",
        retries: meta?.retries ?? 0,
        lintCodes: meta?.lintCodes ?? [],
        ...(meta?.archetypeId ? { archetypeId: meta.archetypeId } : {}),
        durationMs: Math.round((performance.now() - startMs) * 100) / 100,
        validationMs: Math.round(validation.totalDurationMs * 100) / 100,
        comboSignature: extractGameComboSignature(def),
        title: def.title,
        failureReasons,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      return {
        id: item.id,
        category: item.category,
        idea: item.idea,
        passed: false,
        status: "error",
        retries: 0,
        lintCodes: [],
        durationMs: Math.round((performance.now() - startMs) * 100) / 100,
        validationMs: 0,
        comboSignature: `error:${item.id}`,
        failureReasons: [msg],
      };
    }
  }

  const workers = Array.from({ length: Math.min(concurrency, ideas.length) }, async () => {
    while (true) {
      const idx = cursor;
      cursor += 1;
      if (idx >= ideas.length) break;
      results[idx] = await evaluateOne(ideas[idx]);
    }
  });
  await Promise.all(workers);

  const summary = computeFreeEvalSummary(results);
  return {
    generatedAt: new Date().toISOString(),
    mode: options.mode ?? "live",
    modelName: options.modelName ?? options.llmClient.config.model,
    totalDurationMs: Math.round((performance.now() - startTotal) * 100) / 100,
    summary,
    results,
  };
}

export function formatFreeEvalMarkdown(report: FreeEvalReport): string {
  const { summary } = report;
  const pct = (v: number) => `${(v * 100).toFixed(1)}%`;
  const lines: string[] = [
    "# Отчёт eval:free (30 идей)",
    "",
    `- Дата: ${report.generatedAt}`,
    `- Режим: ${report.mode}`,
    `- Модель: ${report.modelName}`,
    `- Общее время: ${(report.totalDurationMs / 1000).toFixed(2)} с`,
    "",
    "## Пороги приёмки (Фаза 5)",
    "",
    "| Метрика | Значение | Порог | Статус |",
    "|---|---|---|---|",
    `| Успешность проверок (3 слоя) | ${summary.passedCount}/${summary.total} (${pct(summary.passRate)}) | >= 90.0% | ${summary.thresholds.passRateOk ? "OK" : "FAIL"} |`,
    `| Доля фолбэков в архетипы | ${summary.fallbackCount}/${summary.total} (${pct(summary.fallbackRate)}) | <= 15.0% | ${summary.thresholds.fallbackRateOk ? "OK" : "FAIL"} |`,
    `| Уникальных сочетаний (карта+цель+поведения) | ${summary.uniqueComboCount}/${summary.total} | >= ${summary.minRequiredCombos} | ${summary.thresholds.uniqueCombosOk ? "OK" : "FAIL"} |`,
    `| p95 времени генерации | ${(summary.p95Ms / 1000).toFixed(2)} с | <= 30.00 с | ${summary.thresholds.p95MsOk ? "OK" : "FAIL"} |`,
    "",
    `- Итог по всем порогам: **${summary.thresholds.allPassed ? "PASS" : "FAIL"}**`,
    `- p50 времени: ${(summary.p50Ms / 1000).toFixed(2)} с | среднее: ${(summary.meanMs / 1000).toFixed(2)} с`,
    `- Статусы генерации: ${JSON.stringify(summary.statusCounts)}`,
    `- Сработавшие коды линтера: ${JSON.stringify(summary.lintCodeCounts)}`,
    "",
    "## Детализация по идеям",
    "",
    "| ID | Категория | Статус | Повторы | Время (с) | Проверка (мс) | Название | Причины |",
    "|---|---|---|---:|---:|---:|---|---|",
  ];

  for (const r of report.results) {
    const okTag = r.passed ? `${r.status}` : `FAIL(${r.status})`;
    const title = (r.title ?? "-").replace(/\|/g, "/");
    const reasons = r.failureReasons.join("; ").replace(/\|/g, "/") || "-";
    lines.push(
      `| ${r.id} | ${r.category} | ${okTag} | ${r.retries} | ${(r.durationMs / 1000).toFixed(2)} | ${r.validationMs.toFixed(1)} | ${title} | ${reasons} |`
    );
  }

  return `${lines.join("\n")}\n`;
}

export function writeFreeEvalReports(
  report: FreeEvalReport,
  outDir = DEFAULT_EVAL_OUT_DIR
): {
  latestJsonPath: string;
  latestMdPath: string;
  timestampedJsonPath: string;
} {
  fs.mkdirSync(outDir, { recursive: true });
  const stamp = report.generatedAt.replace(/[:.]/g, "-");
  const latestJsonPath = path.join(outDir, "free-eval-latest.json");
  const latestMdPath = path.join(outDir, "free-eval-latest.md");
  const timestampedJsonPath = path.join(outDir, `free-eval-${stamp}.json`);

  const jsonContent = JSON.stringify(report, null, 2);
  const mdContent = formatFreeEvalMarkdown(report);

  fs.writeFileSync(latestJsonPath, jsonContent, "utf-8");
  fs.writeFileSync(timestampedJsonPath, jsonContent, "utf-8");
  fs.writeFileSync(latestMdPath, mdContent, "utf-8");

  return { latestJsonPath, latestMdPath, timestampedJsonPath };
}
