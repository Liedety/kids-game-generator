import {
  DAILY_LIKE_XP_LIMIT,
  getDailyQuestsForDate,
  getLevelUpBonusCoins,
  getRankInfo,
  STARTER_QUESTS,
  XP_REWARDS,
  type ClaimQuestResponse,
  type ProgressionAction,
  type ProgressionEvent,
  type ProgressionSummary,
  type QuestItem,
  type QuestTemplate,
} from "@kids-game/shared";
import type { SqliteDatabase } from "../db/client.js";
import { AppError } from "../errors.js";

interface StoredProgressionState {
  starterProgress: Record<string, number>;
  starterClaimed: string[];
  dailyDate: string;
  dailyProgress: Record<string, number>;
  dailyClaimed: string[];
  dailyLikeXpDate: string;
  dailyLikeXpCount: number;
}

interface UserProgressionRow {
  xp: number;
  coins: number;
  progression_json: string | null;
}

export interface ProgressionService {
  getSummary(userId: string): ProgressionSummary;
  recordAction(userId: string, action: ProgressionAction): ProgressionEvent | null;
  claimQuest(userId: string, questId: string): ClaimQuestResponse;
}

function emptyState(todayKey: string): StoredProgressionState {
  return {
    starterProgress: {},
    starterClaimed: [],
    dailyDate: todayKey,
    dailyProgress: {},
    dailyClaimed: [],
    dailyLikeXpDate: todayKey,
    dailyLikeXpCount: 0,
  };
}

function toStringNumberMap(raw: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return out;
  }
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const num = Number(v);
    if (Number.isFinite(num) && num >= 0) {
      out[k] = Math.floor(num);
    }
  }
  return out;
}

function toStringArray(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const entry of raw) {
    if (typeof entry === "string" && entry.length > 0 && !seen.has(entry)) {
      seen.add(entry);
      out.push(entry);
    }
  }
  return out;
}

function parseProgressionState(
  rawJson: string | null | undefined,
  todayKey: string
): StoredProgressionState {
  const base = emptyState(todayKey);
  if (!rawJson || rawJson.trim() === "" || rawJson.trim() === "{}") {
    return base;
  }
  try {
    const parsed = JSON.parse(rawJson) as Record<string, unknown>;
    if (!parsed || typeof parsed !== "object") {
      return base;
    }
    base.starterProgress = toStringNumberMap(parsed.starterProgress);
    base.starterClaimed = toStringArray(parsed.starterClaimed);

    if (parsed.dailyDate === todayKey) {
      base.dailyDate = todayKey;
      base.dailyProgress = toStringNumberMap(parsed.dailyProgress);
      base.dailyClaimed = toStringArray(parsed.dailyClaimed);
    }

    if (parsed.dailyLikeXpDate === todayKey) {
      base.dailyLikeXpDate = todayKey;
      const count = Number(parsed.dailyLikeXpCount ?? 0);
      base.dailyLikeXpCount = Number.isFinite(count) && count > 0 ? Math.floor(count) : 0;
    }
    return base;
  } catch {
    return base;
  }
}

function resolveActivePhase(
  state: StoredProgressionState,
  todayKey: string
): {
  phase: "starter" | "daily";
  templates: readonly QuestTemplate[];
  progressMap: Record<string, number>;
  claimedList: string[];
} {
  const allStarterClaimed = STARTER_QUESTS.every((q) =>
    state.starterClaimed.includes(q.id)
  );
  if (allStarterClaimed) {
    return {
      phase: "daily",
      templates: getDailyQuestsForDate(todayKey),
      progressMap: state.dailyProgress,
      claimedList: state.dailyClaimed,
    };
  }
  return {
    phase: "starter",
    templates: STARTER_QUESTS,
    progressMap: state.starterProgress,
    claimedList: state.starterClaimed,
  };
}

function buildSummary(
  xp: number,
  state: StoredProgressionState,
  todayKey: string
): ProgressionSummary {
  const rank = getRankInfo(xp);
  const active = resolveActivePhase(state, todayKey);
  const quests: QuestItem[] = active.templates.map((tpl) => {
    const rawProgress = active.progressMap[tpl.id] ?? 0;
    const progress = Math.min(tpl.target, Math.max(0, rawProgress));
    const claimed = active.claimedList.includes(tpl.id);
    const completed = progress >= tpl.target;
    return {
      id: tpl.id,
      title: tpl.title,
      phase: active.phase,
      progress: claimed ? tpl.target : progress,
      target: tpl.target,
      rewardXp: tpl.rewardXp,
      rewardCoins: tpl.rewardCoins,
      completed: completed || claimed,
      claimed,
    };
  });

  const readyToClaimCount = quests.filter((q) => q.completed && !q.claimed).length;

  return {
    xp: rank.xp,
    level: rank.level,
    rankTitle: rank.title,
    currentLevelXp: rank.currentLevelXp,
    nextLevelXp: rank.nextLevelXp,
    isMaxLevel: rank.isMaxLevel,
    nextRankTitle: rank.nextRankTitle,
    nextLevelBonusCoins: rank.nextLevelBonusCoins,
    progressPercent: rank.progressPercent,
    phase: active.phase,
    readyToClaimCount,
    quests,
  };
}

export function createProgressionService(
  db: SqliteDatabase,
  options: { now?: () => Date } = {}
): ProgressionService {
  const now = options.now ?? (() => new Date());

  const selectUserProgStmt = db.prepare<[string], UserProgressionRow>(
    "SELECT xp, coins, progression_json FROM users WHERE id = ?"
  );

  const updateUserProgStmt = db.prepare<[number, number, string, string]>(
    "UPDATE users SET xp = ?, coins = ?, progression_json = ? WHERE id = ?"
  );

  function todayUtcKey(): string {
    return now().toISOString().slice(0, 10);
  }

  function getSummary(userId: string): ProgressionSummary {
    const row = selectUserProgStmt.get(userId);
    if (!row) {
      throw new AppError({
        statusCode: 404,
        code: "USER_NOT_FOUND",
        message: "Профиль игрока не найден.",
      });
    }
    const todayKey = todayUtcKey();
    const state = parseProgressionState(row.progression_json, todayKey);
    return buildSummary(Math.max(0, Number(row.xp ?? 0)), state, todayKey);
  }

  function recordAction(
    userId: string,
    action: ProgressionAction
  ): ProgressionEvent | null {
    const tx = db.transaction((): ProgressionEvent | null => {
      const row = selectUserProgStmt.get(userId);
      if (!row) return null;

      const todayKey = todayUtcKey();
      const oldXp = Math.max(0, Number(row.xp ?? 0));
      const oldCoins = Math.max(0, Number(row.coins ?? 0));
      const state = parseProgressionState(row.progression_json, todayKey);

      let awardedXp = XP_REWARDS[action] ?? 0;
      if (action === "like_game") {
        if (state.dailyLikeXpDate !== todayKey) {
          state.dailyLikeXpDate = todayKey;
          state.dailyLikeXpCount = 0;
        }
        if (state.dailyLikeXpCount >= DAILY_LIKE_XP_LIMIT) {
          awardedXp = 0;
        } else {
          state.dailyLikeXpCount += 1;
        }
      }

      const active = resolveActivePhase(state, todayKey);
      const newlyReadyQuests: ProgressionEvent["newlyReadyQuests"] = [];

      for (const tpl of active.templates) {
        if (active.claimedList.includes(tpl.id)) continue;
        if (!tpl.matchActions.includes(action)) continue;

        const prevProgress = active.progressMap[tpl.id] ?? 0;
        const nextProgress = Math.min(tpl.target, prevProgress + 1);
        active.progressMap[tpl.id] = nextProgress;

        if (prevProgress < tpl.target && nextProgress >= tpl.target) {
          newlyReadyQuests.push({
            id: tpl.id,
            title: tpl.title,
            rewardXp: tpl.rewardXp,
            rewardCoins: tpl.rewardCoins,
          });
        }
      }

      const nextXp = oldXp + awardedXp;
      const prevRank = getRankInfo(oldXp);
      const nextRank = getRankInfo(nextXp);
      const leveledUp = nextRank.level > prevRank.level;
      const levelBonusCoins = getLevelUpBonusCoins(prevRank.level, nextRank.level);
      const nextCoins = oldCoins + levelBonusCoins;

      updateUserProgStmt.run(nextXp, nextCoins, JSON.stringify(state), userId);
      const summary = buildSummary(nextXp, state, todayKey);

      return {
        awardedXp,
        totalXp: nextXp,
        level: nextRank.level,
        rankTitle: nextRank.title,
        leveledUp,
        levelBonusCoins,
        totalCoins: nextCoins,
        newlyReadyQuests,
        readyToClaimCount: summary.readyToClaimCount,
      };
    });

    return tx.immediate();
  }

  function claimQuest(userId: string, questId: string): ClaimQuestResponse {
    const tx = db.transaction((): ClaimQuestResponse => {
      const row = selectUserProgStmt.get(userId);
      if (!row) {
        throw new AppError({
          statusCode: 404,
          code: "USER_NOT_FOUND",
          message: "Профиль игрока не найден.",
        });
      }

      const todayKey = todayUtcKey();
      const oldXp = Math.max(0, Number(row.xp ?? 0));
      const oldCoins = Math.max(0, Number(row.coins ?? 0));
      const state = parseProgressionState(row.progression_json, todayKey);
      const active = resolveActivePhase(state, todayKey);

      const tpl = active.templates.find((item) => item.id === questId);
      if (!tpl) {
        throw new AppError({
          statusCode: 404,
          code: "QUEST_NOT_FOUND",
          message: "Задание не найдено среди текущих.",
        });
      }

      if (active.claimedList.includes(tpl.id)) {
        throw new AppError({
          statusCode: 409,
          code: "QUEST_ALREADY_CLAIMED",
          message: "Награда за это задание уже получена.",
        });
      }

      const progress = active.progressMap[tpl.id] ?? 0;
      if (progress < tpl.target) {
        throw new AppError({
          statusCode: 400,
          code: "QUEST_NOT_READY",
          message: "Задание ещё не выполнено до конца.",
        });
      }

      active.claimedList.push(tpl.id);

      const nextXp = oldXp + tpl.rewardXp;
      const prevRank = getRankInfo(oldXp);
      const nextRank = getRankInfo(nextXp);
      const leveledUp = nextRank.level > prevRank.level;
      const levelBonusCoins = getLevelUpBonusCoins(prevRank.level, nextRank.level);
      const nextCoins = oldCoins + tpl.rewardCoins + levelBonusCoins;

      updateUserProgStmt.run(nextXp, nextCoins, JSON.stringify(state), userId);
      const progression = buildSummary(nextXp, state, todayKey);

      return {
        claimedQuestId: tpl.id,
        awardedXp: tpl.rewardXp,
        awardedCoins: tpl.rewardCoins + levelBonusCoins,
        leveledUp,
        levelBonusCoins,
        totalCoins: nextCoins,
        progression,
      };
    });

    return tx.immediate();
  }

  return {
    getSummary,
    recordAction,
    claimQuest,
  };
}
