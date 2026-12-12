import type { HeroSpriteId } from "@kids-game/shared";

export const AVATAR_STORAGE_KEY = "kg_player_avatar";

export interface AvatarOption {
  id: HeroSpriteId;
  color: string;
  accent: string;
}

export const AVATAR_OPTIONS: readonly AvatarOption[] = [
  { id: "cat", color: "#E5B24C", accent: "#D9A414" },
  { id: "robot", color: "#7CA8B0", accent: "#E5B24C" },
  { id: "dino", color: "#6AA332", accent: "#C89B42" },
  { id: "knight", color: "#A5B0B5", accent: "#E6B84D" },
  { id: "capybara", color: "#B87E40", accent: "#E3B341" },
  { id: "unicorn", color: "#E8E2F0", accent: "#D95F8C" },
  { id: "panda", color: "#EAEFF2", accent: "#4E8F5B" },
  { id: "fox", color: "#D96A32", accent: "#F2C94C" },
  { id: "ninja", color: "#435361", accent: "#C93256" },
  { id: "astronaut", color: "#E6EEF2", accent: "#4BA3C7" },
  { id: "wizard", color: "#634894", accent: "#F2C94C" },
  { id: "dragon_kid", color: "#4E8F5B", accent: "#E5A032" },
];

export function readSelectedHero(): HeroSpriteId {
  try {
    const val = window.localStorage.getItem(AVATAR_STORAGE_KEY);
    if (val && AVATAR_OPTIONS.some((a) => a.id === val)) {
      return val as HeroSpriteId;
    }
  } catch {
    // Ignore storage errors
  }
  return "cat";
}
