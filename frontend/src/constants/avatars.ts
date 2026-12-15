import {
  AVATAR_SHOP_ITEMS,
  DEFAULT_UNLOCKED_AVATARS,
  STICKER_HERO_SVGS,
  type AvatarShopItem,
  type HeroSpriteId,
} from "@kids-game/shared";

export const AVATAR_STORAGE_KEY = "kg_player_avatar";

export type AvatarOption = AvatarShopItem;

export const AVATAR_OPTIONS: readonly AvatarOption[] = AVATAR_SHOP_ITEMS;
export const FREE_AVATAR_OPTIONS: readonly AvatarOption[] = AVATAR_SHOP_ITEMS.filter(
  (a) => a.price === 0
);
export { DEFAULT_UNLOCKED_AVATARS };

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
  return "unicorn";
}
