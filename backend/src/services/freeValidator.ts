import {
  checkFreeStageBfs,
  runFreeBotSimulation,
  type FreeBlueprint,
  type FreeHeroAction,
  type FreeStageDef,
  type GameDefinition,
} from "@kids-game/shared";
import { buildFreeStageFromBlueprint } from "./builders/freeBuilder.js";

export const FREE_STAGE_CPU_BUDGET_MS = 150;
export const FREE_VALIDATION_SEEDS_COUNT = 3;
export const FREE_MAX_SIM_SECONDS = 90;

export interface FreeStageValidationReport {
  stageIndex: number;
  ok: boolean;
  bfsOk: boolean;
  estimatedMinSeconds: number;
  winsCount: number;
  seedsTested: number;
  passiveAllWon: boolean;
  noEarlyDeath: boolean;
  budgetExceeded: boolean;
  durationMs: number;
  winningSeed?: number;
  reasons: string[];
}

export interface FreeGameValidationReport {
  ok: boolean;
  stages: FreeStageValidationReport[];
  totalDurationMs: number;
  reasons: string[];
}

export interface ValidateFreeOptions {
  stageCpuBudgetMs?: number;
  maxGameSeconds?: number;
}

export function validateFreeStage(
  stage: FreeStageDef,
  stageIndex: number,
  heroAction: FreeHeroAction,
  bp?: FreeBlueprint,
  options?: ValidateFreeOptions
): FreeStageValidationReport {
  const startMs = performance.now();
  const cpuBudgetMs = options?.stageCpuBudgetMs ?? FREE_STAGE_CPU_BUDGET_MS;
  const maxGameSeconds = options?.maxGameSeconds ?? FREE_MAX_SIM_SECONDS;
  const deadlineMs = startMs + cpuBudgetMs;

  const reasons: string[] = [];
  const baseBfs = checkFreeStageBfs(stage);
  if (!baseBfs.ok) {
    return {
      stageIndex,
      ok: false,
      bfsOk: false,
      estimatedMinSeconds: baseBfs.estimatedMinSeconds,
      winsCount: 0,
      seedsTested: 0,
      passiveAllWon: false,
      noEarlyDeath: false,
      budgetExceeded: false,
      durationMs: performance.now() - startMs,
      reasons: baseBfs.reasons,
    };
  }

  const minTimerSec = Math.ceil(baseBfs.estimatedMinSeconds * 1.5);
  for (const loseRule of stage.lose) {
    if (loseRule.type !== "timer_out") continue;
    const sec = loseRule.seconds ?? 0;
    if (sec < minTimerSec) {
      reasons.push(
        `TIMER_CONFLICT: timer_out=${sec}s < BFS*1.5 (${minTimerSec}s)`
      );
      break;
    }
  }

  const testSeeds = [
    stage.seed,
    ((stage.seed + 101) % 999999) || 101,
    ((stage.seed + 202) % 999999) || 202,
  ];

  let winsCount = 0;
  let seedsTested = 0;
  let passiveAllWon = true;
  let noEarlyDeath = true;
  let budgetExceeded = false;
  let winningSeed: number | undefined;

  for (let i = 0; i < testSeeds.length; i += 1) {
    const testSeed = testSeeds[i];
    const remainingBeforeNormal = deadlineMs - performance.now();
    if (remainingBeforeNormal <= 2) {
      budgetExceeded = true;
      reasons.push(`Этап ${stageIndex + 1}: превышен CPU-бюджет ${cpuBudgetMs} мс`);
      break;
    }

    const candidateStage =
      i === 0 || !bp ? stage : buildFreeStageFromBlueprint(bp, stageIndex, testSeed);

    if (i > 0) {
      const seedBfs = checkFreeStageBfs(candidateStage);
      if (!seedBfs.ok) {
        passiveAllWon = false;
        reasons.push(`Этап ${stageIndex + 1} (seed ${testSeed}): провал BFS`);
        seedsTested += 1;
        continue;
      }
    }

    seedsTested += 1;
    const normalRes = runFreeBotSimulation(candidateStage, testSeed, {
      heroAction,
      maxGameSeconds,
      cpuBudgetMs: remainingBeforeNormal,
      passiveThreats: false,
    });

    if (normalRes.status === "budget_exceeded") {
      budgetExceeded = true;
      reasons.push(`Этап ${stageIndex + 1}: превышен CPU-бюджет ${cpuBudgetMs} мс`);
      break;
    }

    if (!normalRes.survivedFirst3Sec) {
      noEarlyDeath = false;
      reasons.push(
        `Этап ${stageIndex + 1} (seed ${testSeed}): поражение в первые 3 с (${normalRes.loseReason ?? "loss"})`
      );
    }

    if (normalRes.status === "won") {
      winsCount += 1;
      if (winningSeed === undefined) {
        winningSeed = testSeed;
      }
    }

    const remainingBeforePassive = deadlineMs - performance.now();
    if (remainingBeforePassive <= 2) {
      budgetExceeded = true;
      reasons.push(`Этап ${stageIndex + 1}: превышен CPU-бюджет ${cpuBudgetMs} мс`);
      break;
    }

    const passiveRes = runFreeBotSimulation(candidateStage, testSeed, {
      heroAction,
      maxGameSeconds,
      cpuBudgetMs: remainingBeforePassive,
      passiveThreats: true,
    });

    if (passiveRes.status === "budget_exceeded") {
      budgetExceeded = true;
      reasons.push(`Этап ${stageIndex + 1}: превышен CPU-бюджет ${cpuBudgetMs} мс`);
      break;
    }

    if (passiveRes.status !== "won") {
      passiveAllWon = false;
      reasons.push(
        `Этап ${stageIndex + 1} (seed ${testSeed}): не пройден без врагов (${passiveRes.status})`
      );
    }
  }

  if (winsCount < 1 && !budgetExceeded) {
    reasons.push(
      `Этап ${stageIndex + 1}: бот не выиграл ни на одном из ${seedsTested} seed`
    );
  }

  const ok =
    baseBfs.ok &&
    !budgetExceeded &&
    noEarlyDeath &&
    winsCount >= 1 &&
    passiveAllWon &&
    reasons.length === 0;

  return {
    stageIndex,
    ok,
    bfsOk: baseBfs.ok,
    estimatedMinSeconds: baseBfs.estimatedMinSeconds,
    winsCount,
    seedsTested,
    passiveAllWon,
    noEarlyDeath,
    budgetExceeded,
    durationMs: Math.round((performance.now() - startMs) * 10) / 10,
    ...(winningSeed !== undefined ? { winningSeed } : {}),
    reasons,
  };
}

export function validateFreeGame(
  definition: GameDefinition,
  bp?: FreeBlueprint,
  options?: ValidateFreeOptions
): FreeGameValidationReport {
  const startMs = performance.now();
  const free = definition.free;
  if (!free || free.stages.length !== 3) {
    return {
      ok: false,
      stages: [],
      totalDurationMs: 0,
      reasons: ["Отсутствует корректная секция free с 3 этапами"],
    };
  }

  const stageReports: FreeStageValidationReport[] = [];
  const allReasons: string[] = [];

  for (let i = 0; i < free.stages.length; i += 1) {
    const rep = validateFreeStage(
      free.stages[i],
      i,
      free.heroAction,
      bp ?? definition.freeBlueprint,
      options
    );
    stageReports.push(rep);
    if (!rep.ok) {
      allReasons.push(...rep.reasons);
    }
  }

  return {
    ok: stageReports.every((r) => r.ok),
    stages: stageReports,
    totalDurationMs: Math.round((performance.now() - startMs) * 10) / 10,
    reasons: allReasons,
  };
}
