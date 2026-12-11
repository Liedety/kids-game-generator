import {
  type GameDefinition,
  type PlatformerSubgenre,
  type PlatformTile,
} from "@kids-game/shared";

const EMOJI_REGEX =
  /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2300}-\u{23FF}\u{2B00}-\u{2BFF}\u{FE0E}\u{FE0F}\u{200D}\u{20E3}]/gu;

export function stripEmojis(text: string): string {
  return text.replace(EMOJI_REGEX, "").replace(/[ \t]{2,}/g, " ").trim();
}

const PRESERVED_KEYS = new Set([
  "themeId",
  "mode",
  "subgenre",
  "accentColor",
  "coverArt",
  "difficulty",
  "sprite",
  "behavior",
  "kind",
  "moveAxis",
  "itemSprite",
  "color",
  "sky",
  "ground",
  "platform",
  "accent",
  "hazard",
]);

export function stripEmojisDeep<T>(value: T): T {
  if (typeof value === "string") {
    return stripEmojis(value) as T;
  }
  if (Array.isArray(value)) {
    return value.map((item) => stripEmojisDeep(item)) as T;
  }
  if (value !== null && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value)) {
      if (PRESERVED_KEYS.has(key)) {
        out[key] = structuredClone(val);
      } else {
        out[key] = stripEmojisDeep(val);
      }
    }
    return out as T;
  }
  return value;
}

const SUBGENRE_GENRES: Record<PlatformerSubgenre, string> = {
  classic: "Классика",
  obby: "Обби",
  jumper: "Джампер",
  runner: "Раннер",
};

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

function hasSolidSupportUnder(
  platforms: PlatformTile[],
  x: number,
  y: number
): boolean {
  const footX = x + 4;
  const footY = y + 10;
  return platforms.some(
    (p) =>
      p.kind !== "hazard" &&
      footX >= p.x - 4 &&
      footX <= p.x + p.w + 4 &&
      p.y >= footY - 8 &&
      p.y <= footY + 26
  );
}

/** Validates and normalizes AI-generated platformer geometry so levels are always playable without soft-locks. */
export function validateAndSanitizePlatformerGame(
  definition: GameDefinition
): GameDefinition {
  const width = clamp(definition.level.width, 160, 1400);
  const height = clamp(definition.level.height, 120, 1000);

  const spawnX = clamp(definition.level.spawn.x, 8, width - 20);
  const spawnY = clamp(definition.level.spawn.y, 12, height - 24);

  let goalX = clamp(definition.level.goal.x, 12, width - 20);
  const goalY = clamp(definition.level.goal.y, 12, height - 24);
  if (Math.abs(goalX - spawnX) < 18 && Math.abs(goalY - spawnY) < 18) {
    goalX = width > 120 ? width - 28 : clamp(spawnX + 48, 12, width - 20);
  }

  const platforms: PlatformTile[] = definition.level.platforms.map((p) => ({
    ...p,
    x: clamp(p.x, -16, width - 8),
    y: clamp(p.y, 12, height - 4),
    w: clamp(p.w, 10, 400),
    h: clamp(p.h, 5, 120),
  }));

  if (!hasSolidSupportUnder(platforms, spawnX, spawnY)) {
    const padX = clamp(spawnX - 18, 0, Math.max(0, width - 48));
    const padY = clamp(spawnY + 11, 20, height - 10);
    platforms.unshift({
      x: padX,
      y: padY,
      w: 48,
      h: Math.min(14, height - padY),
      kind: "solid",
    });
  }

  if (!hasSolidSupportUnder(platforms, goalX, goalY)) {
    const padX = clamp(goalX - 18, 0, Math.max(0, width - 48));
    const padY = clamp(goalY + 12, 20, height - 10);
    platforms.push({
      x: padX,
      y: padY,
      w: 48,
      h: Math.min(12, height - padY),
      kind: "solid",
    });
  }

  const enemies = definition.level.enemies.map((e) => ({
    ...e,
    x: clamp(e.x, 6, width - 14),
    y: clamp(e.y, 8, height - 12),
  }));

  const coins = definition.level.coins.map((c) => ({
    ...c,
    x: clamp(c.x, 6, width - 10),
    y: clamp(c.y, 8, height - 10),
  }));

  const checkpoints = definition.level.checkpoints.map((cp) => ({
    x: clamp(cp.x, 8, width - 16),
    y: clamp(cp.y, 10, height - 16),
  }));

  const teleports = definition.level.teleports.map((tp) => ({
    ...tp,
    x: clamp(tp.x, 8, width - 16),
    y: clamp(tp.y, 10, height - 16),
    targetX: clamp(tp.targetX, 8, width - 16),
    targetY: clamp(tp.targetY, 10, height - 20),
  }));

  const defaultGenre = SUBGENRE_GENRES[definition.subgenre];

  return {
    ...definition,
    mode: "platformer",
    title: stripEmojis(definition.title) || "Новый платформер",
    summary: stripEmojis(definition.summary) || "Увлекательный пиксель-платформер",
    genre: stripEmojis(definition.genre) || defaultGenre,
    themeId: definition.themeId.trim() || "custom",
    controlsHint:
      stripEmojis(definition.controlsHint) ||
      "Крестовина — бег, A — прыжок, B — рывок",
    hero: {
      ...definition.hero,
      name: stripEmojis(definition.hero.name) || "Герой",
    },
    level: {
      ...definition.level,
      width,
      height,
      spawn: { x: spawnX, y: spawnY },
      goal: {
        ...definition.level.goal,
        x: goalX,
        y: goalY,
      },
      platforms: platforms.slice(0, 60),
      enemies,
      coins,
      checkpoints,
      teleports,
    },
  };
}
