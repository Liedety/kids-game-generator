import type { HeroSpriteId } from "../schemas/sprites.js";
import type { StickerHeroPresetId } from "../utils/stickerFallbacks.js";

export interface AvatarShopItem {
  id: HeroSpriteId;
  stickerId: StickerHeroPresetId;
  name: string;
  price: number;
  coinMultiplier: number;
  color: string;
  accent: string;
}

export const DEFAULT_UNLOCKED_AVATARS: readonly HeroSpriteId[] = [
  "unicorn",
  "pirate",
  "panda",
];

export const AVATAR_SHOP_ITEMS: readonly AvatarShopItem[] = [
  { id: "unicorn", stickerId: "candy_unicorn", name: "Единорог", price: 0, coinMultiplier: 1, color: "#F472B6", accent: "#FACC15" },
  { id: "pirate", stickerId: "pirate_fox", name: "Лис", price: 0, coinMultiplier: 1, color: "#F97316", accent: "#DC2626" },
  { id: "panda", stickerId: "friendly_bear", name: "Медведь", price: 0, coinMultiplier: 1, color: "#B45309", accent: "#FDE68A" },
  { id: "shark", stickerId: "shark_sneakers", name: "Акула", price: 50, coinMultiplier: 1.15, color: "#38BDF8", accent: "#2563EB" },
  { id: "cat", stickerId: "cyber_cat", name: "Космо-Кот", price: 100, coinMultiplier: 1.2, color: "#A5B4FC", accent: "#6366F1" },
  { id: "robot", stickerId: "robot_buddy", name: "Робот", price: 150, coinMultiplier: 1.25, color: "#94A3B8", accent: "#FACC15" },
  { id: "dino", stickerId: "speed_hedgehog", name: "Супер-Ёж", price: 200, coinMultiplier: 1.3, color: "#3B82F6", accent: "#EF4444" },
  { id: "capybara", stickerId: "capybara_ninja", name: "Капибара", price: 250, coinMultiplier: 1.35, color: "#D97706", accent: "#EF4444" },
  { id: "knight", stickerId: "block_crafter", name: "Стив-Блок", price: 300, coinMultiplier: 1.4, color: "#22D3EE", accent: "#0EA5E9" },
  { id: "frog", stickerId: "creeper_block", name: "Крипер", price: 350, coinMultiplier: 1.5, color: "#22C55E", accent: "#15803D" },
  { id: "bunny", stickerId: "huggy_plush", name: "Хаги", price: 400, coinMultiplier: 1.6, color: "#2563EB", accent: "#FACC15" },
  { id: "bee_hero", stickerId: "electric_mouse", name: "Пика-Мышь", price: 450, coinMultiplier: 1.75, color: "#FDE047", accent: "#EF4444" },
  { id: "verity", stickerId: "verity_smile", name: "Verity", price: 500, coinMultiplier: 2, color: "#FDE047", accent: "#111827" },
];

export function getAvatarShopItem(id: string): AvatarShopItem | undefined {
  return AVATAR_SHOP_ITEMS.find((item) => item.id === id);
}

export function getAvatarCoinMultiplier(id?: string | null): number {
  if (!id) return 1;
  return getAvatarShopItem(id)?.coinMultiplier ?? 1;
}

export function formatCoinMultiplier(multiplier: number): string {
  return `x${Number(multiplier.toFixed(2))}`;
}
