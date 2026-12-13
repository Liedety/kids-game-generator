import {
  STICKER_HERO_SVGS,
  type HeroSpriteId,
  type StickerHeroPresetId,
} from "@kids-game/shared";

export const AVATAR_STORAGE_KEY = "kg_player_avatar";

export interface AvatarOption {
  id: HeroSpriteId;
  stickerId: StickerHeroPresetId;
  color: string;
  accent: string;
}

export const AVATAR_OPTIONS: readonly AvatarOption[] = [
  { id: "shark", stickerId: "shark_sneakers", color: "#38BDF8", accent: "#2563EB" },
  { id: "capybara", stickerId: "capybara_ninja", color: "#D97706", accent: "#EF4444" },
  { id: "knight", stickerId: "block_crafter", color: "#22D3EE", accent: "#0EA5E9" },
  { id: "cat", stickerId: "cyber_cat", color: "#A5B4FC", accent: "#6366F1" },
  { id: "unicorn", stickerId: "candy_unicorn", color: "#F472B6", accent: "#FACC15" },
  { id: "pirate", stickerId: "pirate_fox", color: "#F97316", accent: "#DC2626" },
  { id: "panda", stickerId: "friendly_bear", color: "#B45309", accent: "#FDE68A" },
  { id: "dino", stickerId: "speed_hedgehog", color: "#3B82F6", accent: "#EF4444" },
  { id: "robot", stickerId: "robot_buddy", color: "#94A3B8", accent: "#FACC15" },
  { id: "frog", stickerId: "creeper_block", color: "#22C55E", accent: "#15803D" },
  { id: "bunny", stickerId: "huggy_plush", color: "#2563EB", accent: "#FACC15" },
  { id: "bee_hero", stickerId: "electric_mouse", color: "#FDE047", accent: "#EF4444" },
];

export function getStickerSvgForAvatar(heroId: string): string {
  const found = AVATAR_OPTIONS.find((a) => a.id === heroId) ?? AVATAR_OPTIONS[0]!;
  return STICKER_HERO_SVGS[found.stickerId];
}

export function readSelectedHero(): HeroSpriteId {
  try {
    const val = window.localStorage.getItem(AVATAR_STORAGE_KEY);
    if (val && AVATAR_OPTIONS.some((a) => a.id === val)) {
      return val as HeroSpriteId;
    }
  } catch {
    // Ignore storage errors
  }
  return "shark";
}
