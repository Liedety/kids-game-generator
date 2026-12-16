export type ProgressionAction =
  | "create_game"
  | "revise_game"
  | "publish_game"
  | "complete_game"
  | "like_game";

export interface ProgressionRankDef {
  level: number;
  title: string;
  minXp: number;
  bonusCoins: number;
}

export const PROGRESSION_RANKS: readonly ProgressionRankDef[] = [
  { level: 1, title: "Новичок", minXp: 0, bonusCoins: 0 },
  { level: 2, title: "Искатель", minXp: 80, bonusCoins: 25 },
  { level: 3, title: "Изобретатель", minXp: 180, bonusCoins: 40 },
  { level: 4, title: "Мастер игр", minXp: 330, bonusCoins: 60 },
  { level: 5, title: "Звезда студии", minXp: 530, bonusCoins: 90 },
  { level: 6, title: "Легенда", minXp: 800, bonusCoins: 150 },
] as const;

export const XP_REWARDS: Record<ProgressionAction, number> = {
  create_game: 35,
  complete_game: 30,
  publish_game: 25,
  revise_game: 15,
  like_game: 5,
};

export const DAILY_LIKE_XP_LIMIT = 3;

export interface RankInfo {
  level: number;
  title: string;
  xp: number;
  currentLevelXp: number;
  nextLevelXp: number;
  isMaxLevel: boolean;
  nextRankTitle: string | null;
  nextLevelBonusCoins: number;
  progressPercent: number;
}

export function getRankInfo(rawXp: number): RankInfo {
  const xp = Math.max(0, Math.floor(Number.isFinite(rawXp) ? rawXp : 0));
  let idx = 0;
  for (let i = PROGRESSION_RANKS.length - 1; i >= 0; i -= 1) {
    if (xp >= PROGRESSION_RANKS[i]!.minXp) {
      idx = i;
      break;
    }
  }

  const current = PROGRESSION_RANKS[idx]!;
  const next = PROGRESSION_RANKS[idx + 1] ?? null;

  if (!next) {
    const spanBase = current.minXp;
    return {
      level: current.level,
      title: current.title,
      xp,
      currentLevelXp: xp - spanBase,
      nextLevelXp: xp - spanBase,
      isMaxLevel: true,
      nextRankTitle: null,
      nextLevelBonusCoins: 0,
      progressPercent: 100,
    };
  }

  const currentLevelXp = xp - current.minXp;
  const nextLevelXp = Math.max(1, next.minXp - current.minXp);
  const progressPercent = Math.max(
    0,
    Math.min(100, Math.round((currentLevelXp / nextLevelXp) * 100))
  );

  return {
    level: current.level,
    title: current.title,
    xp,
    currentLevelXp,
    nextLevelXp,
    isMaxLevel: false,
    nextRankTitle: next.title,
    nextLevelBonusCoins: next.bonusCoins,
    progressPercent,
  };
}

export function getLevelUpBonusCoins(fromLevel: number, toLevel: number): number {
  if (toLevel <= fromLevel) return 0;
  let total = 0;
  for (const rank of PROGRESSION_RANKS) {
    if (rank.level > fromLevel && rank.level <= toLevel) {
      total += rank.bonusCoins;
    }
  }
  return total;
}

export interface QuestTemplate {
  id: string;
  title: string;
  phase: "starter" | "daily";
  matchActions: readonly ProgressionAction[];
  target: number;
  rewardXp: number;
  rewardCoins: number;
}

export const STARTER_QUESTS: readonly QuestTemplate[] = [
  {
    id: "starter_create",
    title: "Создай свою первую игру",
    phase: "starter",
    matchActions: ["create_game"],
    target: 1,
    rewardXp: 40,
    rewardCoins: 20,
  },
  {
    id: "starter_play",
    title: "Пройди игру из Ленты",
    phase: "starter",
    matchActions: ["complete_game"],
    target: 1,
    rewardXp: 40,
    rewardCoins: 25,
  },
  {
    id: "starter_grow",
    title: "Улучши или выложи игру",
    phase: "starter",
    matchActions: ["revise_game", "publish_game"],
    target: 1,
    rewardXp: 35,
    rewardCoins: 20,
  },
] as const;

export const DAILY_QUEST_SLOTS: readonly (readonly [QuestTemplate, QuestTemplate])[] = [
  [
    {
      id: "daily_create_1",
      title: "Создай новую игру",
      phase: "daily",
      matchActions: ["create_game"],
      target: 1,
      rewardXp: 35,
      rewardCoins: 20,
    },
    {
      id: "daily_revise_1",
      title: "Улучши игру в редакторе",
      phase: "daily",
      matchActions: ["revise_game"],
      target: 1,
      rewardXp: 25,
      rewardCoins: 15,
    },
  ],
  [
    {
      id: "daily_complete_1",
      title: "Пройди игру из Ленты",
      phase: "daily",
      matchActions: ["complete_game"],
      target: 1,
      rewardXp: 40,
      rewardCoins: 25,
    },
    {
      id: "daily_complete_2",
      title: "Пройди 2 игры из Ленты",
      phase: "daily",
      matchActions: ["complete_game"],
      target: 2,
      rewardXp: 55,
      rewardCoins: 35,
    },
  ],
  [
    {
      id: "daily_like_1",
      title: "Поставь лайк игре в Ленте",
      phase: "daily",
      matchActions: ["like_game"],
      target: 1,
      rewardXp: 15,
      rewardCoins: 10,
    },
    {
      id: "daily_publish_1",
      title: "Опубликуй игру в Ленту",
      phase: "daily",
      matchActions: ["publish_game"],
      target: 1,
      rewardXp: 30,
      rewardCoins: 20,
    },
  ],
] as const;

function hashDateKey(dateKey: string): number {
  let h = 2166136261;
  for (let i = 0; i < dateKey.length; i += 1) {
    h ^= dateKey.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function getDailyQuestsForDate(dateKey: string): QuestTemplate[] {
  const hash = hashDateKey(dateKey);
  return DAILY_QUEST_SLOTS.map((slot, idx) => {
    const pick = ((hash >> idx) ^ (hash >> (idx + 5))) & 1;
    return slot[pick]!;
  });
}
