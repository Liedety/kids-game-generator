import {
  FREE_MAP_DIMENSIONS,
  type FreeBlueprint,
  type FreeEntityBlueprint,
  type FreeHeroAction,
  type FreeStageBlueprint,
} from "../schemas/free.js";
import { ENEMY_SPRITES, type EnemySpriteId } from "../schemas/sprites.js";

const VALID_ENEMY_SPRITES: ReadonlySet<string> = new Set(ENEMY_SPRITES);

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
  | "SAME_WIN_ALL"
  | "MISSING_BOSS"
  | "TOO_MANY_DARK_STAGES";

function isCombatAction(action: FreeHeroAction): boolean {
  return action === "shoot" || action === "slash";
}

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
  if (stage.win.type === "deliver_n") {
    return baseTraverseSec * 1.35 + (stage.win.n ?? 3) * 3.4;
  }
  if (stage.win.type === "defeat_n") {
    return baseTraverseSec + (stage.win.n ?? 3) * 2.4;
  }
  if (stage.win.type === "defeat_boss") {
    return baseTraverseSec + (stage.boss?.hp ?? 5) * 2.2;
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

    const openExitDefeatTrig =
      win.type === "reach_exit"
        ? stage.triggers.find(
            (t) => t.then === "open_exit" && t.when === "defeated_n"
          )
        : undefined;

    if (
      (win.type === "defeat_n" ||
        win.type === "defeat_boss" ||
        Boolean(openExitDefeatTrig)) &&
      !isCombatAction(bp.hero.freeAction) &&
      !needsShootFlagged
    ) {
      needsShootFlagged = true;
      issues.push({
        code: "WIN_NEEDS_SHOOT",
        stageIndex: sIdx,
        message: `Этап ${sIdx + 1} требует победу в бою, но hero.freeAction="${bp.hero.freeAction}" вместо "shoot" или "slash".`,
        canAutofix: true,
      });
    }

    if (win.type === "reach_exit") {
      for (const trig of stage.triggers) {
        if (trig.then !== "open_exit") continue;
        if (trig.when === "collected_all" || trig.when === "collected_n") {
          const matching = bp.entities.filter(
            (e) =>
              e.behavior === "collectible" &&
              (trig.entityId === undefined || e.id === trig.entityId)
          );
          const totalItems = matching.reduce((sum, e) => sum + e.count, 0);
          if (totalItems === 0) {
            issues.push({
              code: "MISSING_TARGET_ENTITY",
              stageIndex: sIdx,
              message: `Этап ${sIdx + 1}: триггер open_exit (${trig.when}) требует предмет с behavior="collectible".`,
              canAutofix: true,
            });
          } else if (trig.when === "collected_n" && (trig.value ?? 1) > totalItems) {
            issues.push({
              code: "COLLECT_NOT_ENOUGH",
              stageIndex: sIdx,
              entityId: trig.entityId,
              message: `Этап ${sIdx + 1}: триггер open_exit требует собрать ${trig.value}, но предметов только ${totalItems}.`,
              canAutofix: true,
            });
          }
        } else if (trig.when === "defeated_n") {
          const matching = bp.entities.filter(
            (e) =>
              e.role === "enemy" &&
              e.behavior !== "collectible" &&
              (trig.entityId === undefined || e.id === trig.entityId)
          );
          const totalFoes = matching.reduce((sum, e) => sum + e.count, 0);
          if (totalFoes === 0) {
            issues.push({
              code: "MISSING_TARGET_ENTITY",
              stageIndex: sIdx,
              message: `Этап ${sIdx + 1}: триггер open_exit (defeated_n) требует врага (role="enemy").`,
              canAutofix: true,
            });
          } else if ((trig.value ?? 1) > totalFoes) {
            issues.push({
              code: "DEFEAT_NOT_ENOUGH",
              stageIndex: sIdx,
              entityId: trig.entityId,
              message: `Этап ${sIdx + 1}: триггер open_exit требует победить ${trig.value}, но врагов только ${totalFoes}.`,
              canAutofix: true,
            });
          }
        }
      }
    }

    if (win.type === "collect_n" || win.type === "deliver_n") {
      const target = win.target ? entityMap.get(win.target) : undefined;
      if (!target || target.behavior !== "collectible") {
        issues.push({
          code: "MISSING_TARGET_ENTITY",
          stageIndex: sIdx,
          message: `Этап ${sIdx + 1}: цель ${win.type} требует сущность с behavior="collectible".`,
          canAutofix: true,
        });
      } else if ((win.n ?? 1) > target.count) {
        issues.push({
          code: "COLLECT_NOT_ENOUGH",
          stageIndex: sIdx,
          entityId: target.id,
          message: `Этап ${sIdx + 1}: нужно ${win.type === "deliver_n" ? "доставить" : "собрать"} ${win.n}, но сущностей "${target.id}" только ${target.count}.`,
          canAutofix: true,
        });
      }
    }

    if (win.type === "defeat_boss" && !stage.boss) {
      issues.push({
        code: "MISSING_BOSS",
        stageIndex: sIdx,
        message: `Этап ${sIdx + 1}: цель defeat_boss требует stage.boss.`,
        canAutofix: true,
      });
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

    for (const loseRule of stage.lose) {
      if (loseRule.type !== "timer_out") continue;
      const reqSec = requiredTimerSeconds(stage, options?.stageMinTimesSec?.[sIdx]);
      if ((loseRule.seconds ?? 0) < reqSec) {
        issues.push({
          code: "TIMER_CONFLICT",
          stageIndex: sIdx,
          message: `Этап ${sIdx + 1}: timer_out (${loseRule.seconds ?? 0} с) меньше минимального запаса ${reqSec} с.`,
          canAutofix: true,
        });
        break;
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

  const darkCount = bp.stages.filter((s) => s.lighting === "dark").length;
  if (darkCount > 1) {
    issues.push({
      code: "TOO_MANY_DARK_STAGES",
      message: `Тёмных этапов с фонарём (${darkCount}) больше 1.`,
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

function insertEntityWithoutClobberingTargets(
  bp: FreeBlueprint,
  newEnt: FreeEntityBlueprint
): void {
  if (bp.entities.length < 6) {
    bp.entities.push(newEnt);
    return;
  }
  const protectedIds = new Set<string>();
  for (const s of bp.stages) {
    if (s.win.target) protectedIds.add(s.win.target);
    for (const t of s.triggers) {
      if (t.then === "open_exit" && t.entityId) {
        protectedIds.add(t.entityId);
      }
    }
  }
  let replaceIdx = -1;
  for (let i = bp.entities.length - 1; i >= 0; i -= 1) {
    if (!protectedIds.has(bp.entities[i].id)) {
      replaceIdx = i;
      break;
    }
  }
  bp.entities[replaceIdx >= 0 ? replaceIdx : bp.entities.length - 1] = newEnt;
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

    if (win.type === "collect_n" || win.type === "deliver_n") {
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
          insertEntityWithoutClobberingTargets(fixed, newItem);
          target = newItem;
        }
        win.target = target.id;
        applied.add("MISSING_TARGET_ENTITY");
      }
      const needed = win.n ?? Math.min(target.count, win.type === "deliver_n" ? 3 : 4);
      if (needed > target.count || win.n === undefined) {
        win.n = Math.max(1, win.type === "deliver_n" ? Math.min(target.count, 5) : target.count);
        applied.add("COLLECT_NOT_ENOUGH");
      }
    }

    if (win.type === "defeat_boss" && !stage.boss) {
      const firstEnemy = fixed.entities.find(
        (e) => e.role === "enemy" && VALID_ENEMY_SPRITES.has(e.sprite)
      );
      stage.boss = {
        name: "Главарь",
        sprite: (firstEnemy?.sprite as EnemySpriteId | undefined) ?? "golem",
        pattern: "charge",
        hp: 5,
      };
      applied.add("MISSING_BOSS");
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
          insertEntityWithoutClobberingTargets(fixed, newEnemy);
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
    } else {
      for (const trig of stage.triggers) {
        if (trig.then !== "open_exit") continue;
        if (trig.when === "collected_all" || trig.when === "collected_n") {
          let matching = fixed.entities.filter(
            (e) =>
              e.behavior === "collectible" &&
              (trig.entityId === undefined || e.id === trig.entityId)
          );
          if (matching.length === 0) {
            let fallbackItem = fixed.entities.find((e) => e.behavior === "collectible");
            if (!fallbackItem) {
              fallbackItem = {
                id: makeUniqueEntityId("star_item", fixed.entities),
                name: "Звезда",
                role: "item",
                behavior: "collectible",
                sprite: "star",
                speed: 0.2,
                count: Math.max(3, Math.min(6, trig.value ?? 4)),
              };
              insertEntityWithoutClobberingTargets(fixed, fallbackItem);
            }
            trig.entityId = fallbackItem.id;
            matching = [fallbackItem];
            applied.add("MISSING_TARGET_ENTITY");
          }
          const totalItems = matching.reduce((sum, e) => sum + e.count, 0);
          if (trig.when === "collected_n" && (trig.value ?? 1) > totalItems) {
            trig.value = Math.max(1, totalItems);
            applied.add("COLLECT_NOT_ENOUGH");
          }
        } else if (trig.when === "defeated_n") {
          let matching = fixed.entities.filter(
            (e) =>
              e.role === "enemy" &&
              e.behavior !== "collectible" &&
              (trig.entityId === undefined || e.id === trig.entityId)
          );
          if (matching.length === 0) {
            let fallbackEnemy = fixed.entities.find(
              (e) => e.role === "enemy" && e.behavior !== "collectible"
            );
            if (!fallbackEnemy) {
              fallbackEnemy = {
                id: makeUniqueEntityId("slime_foe", fixed.entities),
                name: "Слизень",
                role: "enemy",
                behavior: "patrol",
                sprite: "slime",
                speed: 0.45,
                count: Math.max(2, Math.min(5, trig.value ?? 2)),
                hp: 2,
              };
              insertEntityWithoutClobberingTargets(fixed, fallbackEnemy);
            }
            trig.entityId = fallbackEnemy.id;
            matching = [fallbackEnemy];
            applied.add("MISSING_TARGET_ENTITY");
          }
          const totalFoes = matching.reduce((sum, e) => sum + e.count, 0);
          if ((trig.value ?? 1) > totalFoes) {
            trig.value = Math.max(1, totalFoes);
            applied.add("DEFEAT_NOT_ENOUGH");
          }
        }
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
  const needsCombat = fixed.stages.some(
    (s) =>
      s.win.type === "defeat_n" ||
      s.win.type === "defeat_boss" ||
      (s.win.type === "reach_exit" &&
        s.triggers.some((t) => t.then === "open_exit" && t.when === "defeated_n"))
  );
  if (needsCombat && !isCombatAction(fixed.hero.freeAction)) {
    fixed.hero.freeAction = "shoot";
    applied.add("WIN_NEEDS_SHOOT");
  }

  // 5b. TOO_MANY_DARK_STAGES: keep at most 1 dark stage (prefer Stage 2 or Stage 3)
  const darkIndices: number[] = [];
  for (let i = 0; i < fixed.stages.length; i += 1) {
    if (fixed.stages[i].lighting === "dark") darkIndices.push(i);
  }
  if (darkIndices.length > 1) {
    const keepIdx = darkIndices.includes(1)
      ? 1
      : darkIndices[darkIndices.length - 1];
    for (const idx of darkIndices) {
      if (idx !== keepIdx) {
        fixed.stages[idx].lighting = "normal";
      }
    }
    applied.add("TOO_MANY_DARK_STAGES");
  }

  // 6. TIMER_CONFLICT (check ALL timer_out rules after win seconds/types finalized)
  for (let sIdx = 0; sIdx < fixed.stages.length; sIdx += 1) {
    const stage = fixed.stages[sIdx];
    const reqSec = requiredTimerSeconds(stage, options?.stageMinTimesSec?.[sIdx]);
    for (const loseRule of stage.lose) {
      if (loseRule.type !== "timer_out") continue;
      if ((loseRule.seconds ?? 0) < reqSec) {
        loseRule.seconds = Math.min(300, reqSec);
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
