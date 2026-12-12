import type { HeroSpriteId } from "@kids-game/shared";
import { AVATAR_OPTIONS, AVATAR_STORAGE_KEY } from "../../constants/avatars.ts";

export const SAVED_ACCOUNTS_STORAGE_KEY = "kg_saved_accounts_v1";

export interface SavedDeviceAccount {
  userId: string;
  nickname: string;
  token: string;
  avatarId: HeroSpriteId;
  lastUsedAt: string;
}

function isValidAvatarId(value: unknown): value is HeroSpriteId {
  return (
    typeof value === "string" && AVATAR_OPTIONS.some((item) => item.id === value)
  );
}

export function persistSelectedHero(heroId: HeroSpriteId): void {
  try {
    if (typeof globalThis.localStorage === "undefined") return;
    globalThis.localStorage.setItem(AVATAR_STORAGE_KEY, heroId);
  } catch {
    // Ignore storage errors
  }
}

export function loadSavedAccounts(): SavedDeviceAccount[] {
  try {
    if (typeof globalThis.localStorage === "undefined") return [];
    const raw = globalThis.localStorage.getItem(SAVED_ACCOUNTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const result: SavedDeviceAccount[] = [];
    for (const item of parsed) {
      if (
        item &&
        typeof item === "object" &&
        typeof item.userId === "string" &&
        typeof item.nickname === "string" &&
        typeof item.token === "string" &&
        item.token.length > 0
      ) {
        result.push({
          userId: item.userId,
          nickname: item.nickname,
          token: item.token,
          avatarId: isValidAvatarId(item.avatarId) ? item.avatarId : "cat",
          lastUsedAt:
            typeof item.lastUsedAt === "string"
              ? item.lastUsedAt
              : new Date(0).toISOString(),
        });
      }
    }
    return result.sort((a, b) => b.lastUsedAt.localeCompare(a.lastUsedAt));
  } catch {
    return [];
  }
}

export function saveSavedAccounts(list: SavedDeviceAccount[]): void {
  try {
    if (typeof globalThis.localStorage === "undefined") return;
    globalThis.localStorage.setItem(
      SAVED_ACCOUNTS_STORAGE_KEY,
      JSON.stringify(list.slice(0, 8))
    );
  } catch {
    // Ignore storage errors
  }
}

export function upsertSavedAccount(
  entry: Omit<SavedDeviceAccount, "lastUsedAt"> & { lastUsedAt?: string }
): SavedDeviceAccount[] {
  const existing = loadSavedAccounts();
  const prev = existing.find((item) => item.userId === entry.userId);
  const nextEntry: SavedDeviceAccount = {
    userId: entry.userId,
    nickname: entry.nickname,
    token: entry.token,
    avatarId: entry.avatarId ?? prev?.avatarId ?? "cat",
    lastUsedAt: entry.lastUsedAt ?? new Date().toISOString(),
  };
  const filtered = existing.filter((item) => item.userId !== entry.userId);
  const updated = [nextEntry, ...filtered].slice(0, 8);
  saveSavedAccounts(updated);
  return updated;
}

export function updateSavedAccountAvatar(
  userId: string,
  avatarId: HeroSpriteId
): SavedDeviceAccount[] {
  const existing = loadSavedAccounts();
  const updated = existing.map((item) =>
    item.userId === userId ? { ...item, avatarId } : item
  );
  saveSavedAccounts(updated);
  return updated;
}

export function removeSavedAccountById(userId: string): SavedDeviceAccount[] {
  const existing = loadSavedAccounts();
  const updated = existing.filter((item) => item.userId !== userId);
  saveSavedAccounts(updated);
  return updated;
}
