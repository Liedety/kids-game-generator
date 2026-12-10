import { z } from "zod";
import {
  EnemySpriteSchema,
  GoalSpriteSchema,
  HeroSpriteSchema,
  HexColorSchema,
  ItemSpriteSchema,
  WorldPaletteSchema,
} from "./sprites.js";

export const ThemeSuggestedHeroSchema = z.object({
  name: z.string().min(2).max(40),
  sprite: HeroSpriteSchema,
  color: HexColorSchema,
});

export const ThemeConfigSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  title: z.string().min(2).max(40),
  description: z.string().min(5).max(180),
  icon: z.string().min(2).max(40), // имя иконки lucide-react (без эмодзи)
  accentColor: HexColorSchema,
  palette: WorldPaletteSchema,
  suggestedHeroes: z.array(ThemeSuggestedHeroSchema).min(1).max(6),
  suggestedGoals: z.array(z.string().min(4).max(140)).min(1).max(6),
  preferredSprites: z.object({
    enemies: z.array(EnemySpriteSchema).min(1),
    items: z.array(ItemSpriteSchema).min(1),
    goals: z.array(GoalSpriteSchema).min(1),
  }),
});

export type ThemeSuggestedHero = z.infer<typeof ThemeSuggestedHeroSchema>;
export type ThemeConfig = z.infer<typeof ThemeConfigSchema>;
