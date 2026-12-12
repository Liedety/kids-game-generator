import {
  FREE_MAP_DIMENSIONS,
  type FreeBlueprint,
  type FreeEntityBlueprint,
  type FreeStageBlueprint,
} from "../schemas/free.js";

export type FreeLintCode =
  | "WIN_NEEDS_SHOOT"
  | "COLLECT_NOT_ENOUGH"
  | "DEFEAT_NOT_ENOUGH"
  | "CHASER_TOO_FAST"
  | "CAUGHT_NO_ESCAPE"
  | "SURVIVE_TOO_LONG"
  | "TIMER_CONFLICT"
  | "TRIGGER_DEAD"
  | "MISSING_TARGET_ENTITY"
  | "SAME_WIN_ALL";

export interface FreeLintIssue {
  code: FreeLintCode;
  message: string;
  stageIndex?: number;
  entityId?: string;
  canAutofix: boolean;
}

export interface FreeLintOptions {
  /** Optional BFS-derived minimum completion times in seconds per stage [0..2]. */
  stageMinTimesSec?: Array<number | undefined>;
}

export interface FreeAutofixResult {
  blueprint: FreeBlueprint;
  appliedCodes: FreeLintCode[];
  remainingIssues: FreeLintIssue[];
}

function estimateStageMinSeconds(
  stage: FreeStageBlueprint,
  overrideSec?: number
): number {
  if (typeof overrideSec === "number" && Number.isFinite(overrideSec) && overrideSec > 0) {
    return overrideSec;
  }
  const dims = FREE_MAP_DIMENSIONS[stage.layoutParams.size];
  const manhattanDiag = dims.width + dims.height;
  // Base hero speed is ~4.25 tiles/sec; maze/islands add detour factor
  const detourFactor =
    stage.layout === "maze" ? 1.8 : stage.layout === "islands" ? 1.5 : 1.25;
  const baseTraverseSec = (manhattanDiag * detourFactor) / 4.25;

  if (stage.win.type === "survive_seconds") {
    return Math.min(90, stage.win.seconds ?? 20);
  }
  if (stage.win.type === "collect_n") {
    return baseTraverseSec + (stage.win.n ?? 3) * 1.8;
  }
  if (stage.win.type === "defeat_n") {
    return baseTraverseSec + (stage.win.n ?? 3) * 2.4;
  }
  return baseTraverseSec * 1.2;
}

function requiredTimerSeconds(
  stage: FreeStageBlueprint,
  overrideMinSec?: number
): number {
  const est = estimateStageMinSeconds(stage, overrideMinSec);
  const fromBfs = Math.ceil(est * 1.5);
  if (stage.win.type === "survive_seconds") {
    const surviveSec = Math.min(90, stage.win.seconds ?? 20);
    return Math.max(fromBfs, surviveSec + 10);
  }
  return Math.max(15, fromBfs);
}

export function lintFreeBlueprint(
  bp: FreeBlueprint,
  options?: FreeLintOptions
): FreeLintIssue[] {
  const issues: FreeLintIssue[] = [];
  const entityMap = new Map<string, FreeEntityBlueprint>();
  for (const ent of bp.entities) {
    entityMap.set(ent.id, ent);
  }

  // CHASER_TOO_FAST
  for (const ent of bp.entities) {
    if (ent.behavior === "chase" && ent.speed > 0.8) {
      issues.push({
        code: "CHASER_TOO_FAST",
        entityId: ent.id,
        message: `Преследователь "${ent.id}" слишком быстрый (${ent.speed} > 0.8).`,
        canAutofix: true,
      });
    }
  }

  const totalChasers = bp.entities
    .filter((e) => e.behavior === "chase")
    .reduce((acc, e) => acc + e.count, 0);

  let needsShootFlagged = false;

  for (let sIdx = 0; sIdx < bp.stages.length; sIdx += 1) {
    const stage = bp.stages[sIdx];
    const win = stage.win;

    if (win.type === "defeat_n" && bp.hero.freeAction !== "shoot" && !needsShootFlagged) {
      needsShootFlagged = true;
      issues.push({
        code: "WIN_NEEDS_SHOOT",
        stageIndex: sIdx,
        message: `Этап ${sIdx + 1} требует победу defeat_n, но hero.freeAction="${bp.hero.freeAction}" вместо "shoot".`,
        canAutofix: true,
      });
    }

    if (win.type === "collect_n") {
      const target = win.target ? entityMap.get(win.target) : undefined;
      if (!target || target.behavior !== "collectible") {
        issues.push({
          code: "MISSING_TARGET_ENTITY",
          stageIndex: sIdx,
          message: `Этап ${sIdx + 1}: цель collect_n требует сущность с behavior="collectible".`,
          canAutofix: true,
        });
      } else if ((win.n ?? 1) > target.count) {
        issues.push({
          code: "COLLECT_NOT_ENOUGH",
          stageIndex: sIdx,
          entityId: target.id,
          message: `Этап ${sIdx + 1}: нужно собрать ${win.n}, но сущностей "${target.id}" только ${target.count}.`,
          canAutofix: true,
        });
      }
    }

    if (win.type === "defeat_n") {
      const target = win.target ? entityMap.get(win.target) : undefined;
      if (!target || target.role !== "enemy" || target.behavior === "collectible") {
        issues.push({
          code: "MISSING_TARGET_ENTITY",
          stageIndex: sIdx,
          message: `Этап ${sIdx + 1}: цель defeat_n требует врага (role="enemy", behavior!="collectible").`,
          canAutofix: true,
        });
      } else if ((win.n ?? 1) > target.count) {
        issues.push({
          code: "DEFEAT_NOT_ENOUGH",
          stageIndex: sIdx,
          entityId: target.id,
          message: `Этап ${sIdx + 1}: нужно победить ${win.n}, но врагов "${target.id}" только ${target.count}.`,
          canAutofix: true,
        });
      }
    }

    if (win.type === "survive_seconds" && (win.seconds ?? 0) > 90) {
      issues.push({
        code: "SURVIVE_TOO_LONG",
        stageIndex: sIdx,
        message: `Этап ${sIdx + 1}: survive_seconds=${win.seconds} превышает лимит 90 с.`,
        canAutofix: true,
      });
    }

    const hasCaught = stage.lose.some((l) => l.type === "caught");
    if (hasCaught && stage.layoutParams.size === "S" && totalChasers > 3) {
      issues.push({
        code: "CAUGHT_NO_ESCAPE",
        stageIndex: sIdx,
        message: `Этап ${sIdx + 1}: поражение caught на маленькой карте S при ${totalChasers} преследователях (> 3).`,
        canAutofix: true,
      });
    }

    const timerLose = stage.lose.find((l) => l.type === "timer_out");
    if (timerLose) {
      const reqSec = requiredTimerSeconds(stage, options?.stageMinTimesSec?.[sIdx]);
      if ((timerLose.seconds ?? 0) < reqSec) {
        issues.push({
          code: "TIMER_CONFLICT",
          stageIndex: sIdx,
          message: `Этап ${sIdx + 1}: timer_out (${timerLose.seconds ?? 0} с) меньше минимального запаса ${reqSec} с.`,
          canAutofix: true,
        });
      }
    }

    for (const trig of stage.triggers) {
      if (trig.then === "open_exit" && win.type !== "reach_exit") {
        issues.push({
          code: "TRIGGER_DEAD",
          stageIndex: sIdx,
          message: `Этап ${sIdx + 1}: триггер open_exit бесполезен при win.type="${win.type}".`,
          canAutofix: true,
        });
        break;
      }
    }
  }

  const winTypes = new Set(bp.stages.map((s) => s.win.type));
  if (winTypes.size <= 1) {
    issues.push({
      code: "SAME_WIN_ALL",
      message: `У всех 3 этапов одинаковый тип победы "${bp.stages[0]?.win.type}".`,
      canAutofix: true,
    });
  }

  return issues;
}

function makeUniqueEntityId(
  base: string,
  existing: readonly FreeEntityBlueprint[]
): string {
  const taken = new Set(existing.map((e) => e.id));
  if (!taken.has(base)) return base;
  for (let i = 1; i < 99; i += 1) {
    const cand = `${base}_${i}`;
    if (!taken.has(cand)) return cand;
  }
  return `ent_${existing.length + 1}`;
}

export function autofixFreeBlueprint(
  bp: FreeBlueprint,
  options?: FreeLintOptions
): FreeAutofixResult {
  const fixed: FreeBlueprint = structuredClone(bp);
  const applied = new Set<FreeLintCode>();

  // 1. CHASER_TOO_FAST
  for (const ent of fixed.entities) {
    if (ent.behavior === "chase" && ent.speed > 0.8) {
      ent.speed = 0.75;
      applied.add("CHASER_TOO_FAST");
    }
  }

  // 2. CAUGHT_NO_ESCAPE
  const hasSmallCaught = fixed.stages.some(
    (s) => s.layoutParams.size === "S" && s.lose.some((l) => l.type === "caught")
  );
  if (hasSmallCaught) {
    const chasers = fixed.entities.filter((e) => e.behavior === "chase");
    let total = chasers.reduce((sum, e) => sum + e.count, 0);
    if (total > 3) {
      applied.add("CAUGHT_NO_ESCAPE");
      for (let i = chasers.length - 1; i >= 0 && total > 3; i -= 1) {
        const ch = chasers[i];
        while (ch.count > 1 && total > 3) {
          ch.count -= 1;
          total -= 1;
        }
      }
      // If still > 3 (e.g. 4 distinct chaser types), convert extra to patrol
      for (let i = chasers.length - 1; i >= 0 && total > 3; i -= 1) {
        chasers[i].behavior = "patrol";
        total -= chasers[i].count;
      }
    }
  }

  // 3. MISSING_TARGET_ENTITY + COLLECT_NOT_ENOUGH + DEFEAT_NOT_ENOUGH + SURVIVE_TOO_LONG + TRIGGER_DEAD
  for (let sIdx = 0; sIdx < fixed.stages.length; sIdx += 1) {
    const stage = fixed.stages[sIdx];
    const win = stage.win;

    if (win.type === "collect_n") {
      let target = win.target
        ? fixed.entities.find((e) => e.id === win.target && e.behavior === "collectible")
        : undefined;
      if (!target) {
        target = fixed.entities.find((e) => e.behavior === "collectible");
        if (!target) {
          const newItem: FreeEntityBlueprint = {
            id: makeUniqueEntityId("star_item", fixed.entities),
            name: "Звезда",
            role: "item",
            behavior: "collectible",
            sprite: "star",
            speed: 0.2,
            count: Math.max(3, Math.min(6, win.n ?? 4)),
          };
          if (fixed.entities.length >= 6) {
            fixed.entities[fixed.entities.length - 1] = newItem;
          } else {
            fixed.entities.push(newItem);
          }
          target = newItem;
        }
        win.target = target.id;
        applied.add("MISSING_TARGET_ENTITY");
      }
      const needed = win.n ?? Math.min(3, target.count);
      if (needed > target.count || win.n === undefined) {
        win.n = Math.max(1, target.count);
        applied.add("COLLECT_NOT_ENOUGH");
      }
    }

    if (win.type === "defeat_n") {
      let target = win.target
        ? fixed.entities.find(
            (e) => e.id === win.target && e.role === "enemy" && e.behavior !== "collectible"
          )
        : undefined;
      if (!target) {
        target = fixed.entities.find(
          (e) => e.role === "enemy" && e.behavior !== "collectible"
        );
        if (!target) {
          const newEnemy: FreeEntityBlueprint = {
            id: makeUniqueEntityId("slime_foe", fixed.entities),
            name: "Слизень",
            role: "enemy",
            behavior: "patrol",
            sprite: "slime",
            speed: 0.45,
            count: Math.max(3, Math.min(5, win.n ?? 3)),
            hp: 2,
          };
          if (fixed.entities.length >= 6) {
            fixed.entities[fixed.entities.length - 1] = newEnemy;
          } else {
            fixed.entities.push(newEnemy);
          }
          target = newEnemy;
        }
        win.target = target.id;
        applied.add("MISSING_TARGET_ENTITY");
      }
      const needed = win.n ?? Math.min(3, target.count);
      if (needed > target.count || win.n === undefined) {
        win.n = Math.max(1, target.count);
        applied.add("DEFEAT_NOT_ENOUGH");
      }
    }

    if (win.type === "survive_seconds" && (win.seconds ?? 0) > 90) {
      win.seconds = 60;
      applied.add("SURVIVE_TOO_LONG");
    }

    if (win.type !== "reach_exit") {
      const before = stage.triggers.length;
      stage.triggers = stage.triggers.filter((t) => t.then !== "open_exit");
      if (stage.triggers.length !== before) {
        applied.add("TRIGGER_DEAD");
      }
    }
  }

  // 4. SAME_WIN_ALL: vary stage 2 (index 1) so win types are diverse
  const winTypes = new Set(fixed.stages.map((s) => s.win.type));
  if (winTypes.size <= 1) {
    applied.add("SAME_WIN_ALL");
    const stage2 = fixed.stages[1];
    const currentType = stage2.win.type;
    const collectible = fixed.entities.find((e) => e.behavior === "collectible");
    if (currentType === "collect_n" || currentType === "survive_seconds") {
      stage2.win = { type: "reach_exit" };
      if (collectible && stage2.triggers.length < 3) {
        stage2.triggers = [
          ...stage2.triggers.filter((t) => t.then !== "open_exit"),
          { when: "collected_all", then: "open_exit", entityId: collectible.id },
        ];
      }
    } else if (currentType === "reach_exit") {
      stage2.triggers = stage2.triggers.filter((t) => t.then !== "open_exit");
      if (collectible) {
        stage2.win = {
          type: "collect_n",
          target: collectible.id,
          n: Math.max(1, Math.min(collectible.count, 4)),
        };
      } else {
        stage2.win = { type: "survive_seconds", seconds: 25 };
      }
    } else {
      stage2.win = { type: "survive_seconds", seconds: 25 };
    }
  }

  // 5. WIN_NEEDS_SHOOT (check after SAME_WIN_ALL in case win changed)
  if (
    fixed.stages.some((s) => s.win.type === "defeat_n") &&
    fixed.hero.freeAction !== "shoot"
  ) {
    fixed.hero.freeAction = "shoot";
    applied.add("WIN_NEEDS_SHOOT");
  }

  // 6. TIMER_CONFLICT (check after win seconds/types finalized)
  for (let sIdx = 0; sIdx < fixed.stages.length; sIdx += 1) {
    const stage = fixed.stages[sIdx];
    const timerLose = stage.lose.find((l) => l.type === "timer_out");
    if (timerLose) {
      const reqSec = requiredTimerSeconds(stage, options?.stageMinTimesSec?.[sIdx]);
      if ((timerLose.seconds ?? 0) < reqSec) {
        timerLose.seconds = Math.min(300, reqSec);
        applied.add("TIMER_CONFLICT");
      }
    }
  }

  // Sanitize any trigger entityId references that might no longer exist
  const finalEntityIds = new Set(fixed.entities.map((e) => e.id));
  for (const stage of fixed.stages) {
    stage.triggers = stage.triggers.map((t) =>
      t.entityId && !finalEntityIds.has(t.entityId)
        ? { ...t, entityId: undefined }
        : t
    );
  }

  const remainingIssues = lintFreeBlueprint(fixed, options);
  return {
    blueprint: fixed,
    appliedCodes: Array.from(applied),
    remainingIssues,
  };
}
