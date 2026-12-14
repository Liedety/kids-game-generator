import {
  STICKER_ABILITIES,
  STICKER_ACT_ARCHETYPES,
  STICKER_AMBIENTS,
  STICKER_BIOMES,
  STICKER_BOSS_PATTERNS,
  STICKER_ENEMY_BEHAVIORS,
  STICKER_TWISTS,
  stripEmojis,
} from "@kids-game/shared";

export interface BlueprintCoerceHint {
  heroName?: string;
  themeId?: string;
  difficulty?: "easy" | "normal" | "hard";
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function normalizeString(
  raw: unknown,
  fallback: string,
  minLen: number,
  maxLen: number
): { val: string; changed: boolean } {
  if (typeof raw !== "string") {
    return { val: fallback.slice(0, maxLen), changed: true };
  }
  const clean = stripEmojis(raw).trim();
  if (clean.length < minLen) {
    return { val: fallback.slice(0, maxLen), changed: true };
  }
  if (clean.length > maxLen) {
    return { val: clean.slice(0, maxLen).trim(), changed: true };
  }
  return { val: clean, changed: clean !== raw };
}

function normalizeEnum<T extends string>(
  raw: unknown,
  allowed: readonly T[],
  fallback?: T
): { val: T | undefined; changed: boolean } {
  if (typeof raw === "string") {
    const norm = raw.trim().toLowerCase();
    const hit = allowed.find((a) => a === norm);
    if (hit) {
      return { val: hit, changed: hit !== raw };
    }
  }
  return { val: fallback, changed: raw !== undefined && raw !== fallback };
}

function normalizeDifficulty(
  raw: unknown,
  fallback: "easy" | "normal" | "hard"
): { val: "easy" | "normal" | "hard"; changed: boolean } {
  if (raw === "easy" || raw === "normal" || raw === "hard") {
    return { val: raw, changed: false };
  }
  if (typeof raw === "string") {
    const t = raw.trim().toLowerCase();
    if (t === "medium" || t === "средняя" || t === "средний") return { val: "normal", changed: true };
    if (t === "легкая" || t === "лёгкая" || t === "простая") return { val: "easy", changed: true };
    if (t === "сложная" || t === "трудная") return { val: "hard", changed: true };
  }
  return { val: fallback, changed: true };
}

function normalizeHex(raw: unknown): { val: string | undefined; changed: boolean } {
  if (raw === undefined || raw === null) return { val: undefined, changed: false };
  if (typeof raw !== "string") return { val: undefined, changed: true };
  const s = raw.trim();
  if (/^#[0-9A-Fa-f]{6}$/.test(s)) {
    return { val: s.toUpperCase(), changed: false };
  }
  if (/^[0-9A-Fa-f]{6}$/.test(s)) {
    return { val: `#${s.toUpperCase()}`, changed: true };
  }
  const short = s.match(/^#?([0-9A-Fa-f])([0-9A-Fa-f])([0-9A-Fa-f])$/);
  if (short) {
    return {
      val: `#${short[1]}${short[1]}${short[2]}${short[2]}${short[3]}${short[3]}`.toUpperCase(),
      changed: true,
    };
  }
  return { val: undefined, changed: true };
}

function normalizeBossPattern(
  raw: unknown
): { val: (typeof STICKER_BOSS_PATTERNS)[number] | undefined; changed: boolean } {
  const direct = normalizeEnum(raw, STICKER_BOSS_PATTERNS);
  if (direct.val) return direct;
  if (typeof raw === "string") {
    const t = raw.trim().toLowerCase();
    if (t === "fly" || t === "dive" || t === "air" || t === "bomber" || t === "летун") {
      return { val: "swoop", changed: true };
    }
    if (t === "beam" || t === "storm" || t === "shield" || t === "шторм" || t === "лазер") {
      return { val: "laser", changed: true };
    }
    if (t === "dash" || t === "ram" || t === "rush" || t === "таран") {
      return { val: "charge", changed: true };
    }
    if (t === "jump" || t === "stomp" || t === "прыгун") {
      return { val: "hop", changed: true };
    }
    if (t === "ranged" || t === "gun" || t === "volley" || t === "стрелок") {
      return { val: "shoot", changed: true };
    }
  }
  return { val: undefined, changed: raw !== undefined };
}

function coerceAct(
  rawAct: unknown,
  idx: number,
  enemyName: string
): { act: Record<string, unknown>; changed: boolean } {
  const src =
    rawAct && typeof rawAct === "object" && !Array.isArray(rawAct)
      ? ({ ...(rawAct as Record<string, unknown>) })
      : {};
  let changed = !rawAct || typeof rawAct !== "object" || Array.isArray(rawAct);

  const title = normalizeString(src.title, `Акт ${idx + 1}`, 2, 48);
  if (title.changed) changed = true;
  src.title = title.val;

  const intro = normalizeString(src.introLine, "Вперёд к победе!", 2, 108);
  if (intro.changed) changed = true;
  src.introLine = intro.val;

  if (src.storyBubble !== undefined) {
    const bubble = stripEmojis(String(src.storyBubble)).trim();
    if (bubble.length < 2) {
      delete src.storyBubble;
      changed = true;
    } else if (bubble.length > 88) {
      src.storyBubble = bubble.slice(0, 88).trim();
      changed = true;
    } else if (bubble !== src.storyBubble) {
      src.storyBubble = bubble;
      changed = true;
    }
  }

  const arch = normalizeEnum(src.archetype, STICKER_ACT_ARCHETYPES, idx === 2 ? "boss" : "run");
  if (arch.changed) changed = true;
  src.archetype = arch.val;

  const biome = normalizeEnum(src.biome, STICKER_BIOMES, "sky");
  if (biome.changed) changed = true;
  src.biome = biome.val;

  if (src.twist !== undefined) {
    const tw = normalizeEnum(src.twist, STICKER_TWISTS);
    if (tw.changed) changed = true;
    if (tw.val) src.twist = tw.val;
    else delete src.twist;
  }

  if (src.enemyBehavior !== undefined) {
    const eb = normalizeEnum(src.enemyBehavior, STICKER_ENEMY_BEHAVIORS);
    if (eb.changed) changed = true;
    if (eb.val) src.enemyBehavior = eb.val;
    else delete src.enemyBehavior;
  }

  if (src.secondaryEnemyBehavior !== undefined) {
    const seb = normalizeEnum(src.secondaryEnemyBehavior, STICKER_ENEMY_BEHAVIORS);
    if (seb.changed) changed = true;
    if (seb.val) src.secondaryEnemyBehavior = seb.val;
    else delete src.secondaryEnemyBehavior;
  }

  if (typeof src.enemyCount === "number" && Number.isFinite(src.enemyCount)) {
    const ec = Math.round(clamp(src.enemyCount, 0, 8));
    if (ec !== src.enemyCount) changed = true;
    src.enemyCount = ec;
  } else {
    src.enemyCount = 3;
    changed = true;
  }

  if (typeof src.itemCount === "number" && Number.isFinite(src.itemCount)) {
    const ic = Math.round(clamp(src.itemCount, 3, 24));
    if (ic !== src.itemCount) changed = true;
    src.itemCount = ic;
  } else {
    src.itemCount = 10;
    changed = true;
  }

  for (const boolKey of [
    "hasBounce",
    "hasMoving",
    "hasCrumbling",
    "hasSwitches",
    "hasBreakables",
    "hasChests",
    "hasTraps",
    "meteors",
  ] as const) {
    if (src[boolKey] !== undefined && typeof src[boolKey] !== "boolean") {
      src[boolKey] = Boolean(src[boolKey]);
      changed = true;
    }
  }

  for (const hexKey of ["skyTop", "skyBottom", "groundTop", "groundBody", "platColor"] as const) {
    const hx = normalizeHex(src[hexKey]);
    if (hx.changed) changed = true;
    if (hx.val) src[hexKey] = hx.val;
    else delete src[hexKey];
  }

  if (src.bossName !== undefined) {
    const bn = stripEmojis(String(src.bossName)).trim();
    if (bn.length < 2) {
      delete src.bossName;
      changed = true;
    } else if (bn.length > 40) {
      src.bossName = bn.slice(0, 40).trim();
      changed = true;
    } else {
      src.bossName = bn;
    }
  } else if (src.archetype === "boss") {
    src.bossName = `Босс ${enemyName}`.slice(0, 40);
    changed = true;
  }

  if (src.bossPattern !== undefined) {
    const bp = normalizeBossPattern(src.bossPattern);
    if (bp.changed) changed = true;
    if (bp.val) src.bossPattern = bp.val;
    else delete src.bossPattern;
  }

  return { act: src, changed };
}

/**
 * Softly repairs minor LLM formatting mistakes (long strings, out-of-range numbers, bad hex colors,
 * 1-2 acts instead of 3) before Zod validation, eliminating unnecessary LLM retries.
 * Returns coerced=false without fabricating when payload doesn't look like a blueprint at all.
 */
export function coerceRawBlueprint(
  raw: unknown,
  hint?: BlueprintCoerceHint
): { value: unknown; coerced: boolean } {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { value: raw, coerced: false };
  }
  const src = { ...(raw as Record<string, unknown>) };
  const looksLikeBlueprint =
    (typeof src.title === "string" && src.title.trim().length > 0) ||
    (typeof src.heroName === "string" && src.heroName.trim().length > 0) ||
    (Array.isArray(src.acts) && src.acts.length > 0);
  if (!looksLikeBlueprint) {
    return { value: raw, coerced: false };
  }

  let changed = false;

  const heroName = normalizeString(src.heroName, hint?.heroName || "Смелый Герой", 2, 40);
  if (heroName.changed) changed = true;
  src.heroName = heroName.val;

  const enemyName = normalizeString(src.enemyName, "Хитрый Слайм", 2, 40);
  if (enemyName.changed) changed = true;
  src.enemyName = enemyName.val;

  const itemName = normalizeString(src.itemName, "Золотая Звезда", 2, 40);
  if (itemName.changed) changed = true;
  src.itemName = itemName.val;

  const goalName = normalizeString(src.goalName, "Портал Победы", 2, 40);
  if (goalName.changed) changed = true;
  src.goalName = goalName.val;

  const title = normalizeString(src.title, `${heroName.val}: Приключение`, 2, 78);
  if (title.changed) changed = true;
  src.title = title.val;

  const summary = normalizeString(
    src.summary,
    `${heroName.val} отправляется в захватывающее приключение через 3 уровня.`,
    4,
    218
  );
  if (summary.changed) changed = true;
  src.summary = summary.val;

  const victory = normalizeString(src.victoryLine, `Победа! ${heroName.val} прошёл игру!`, 2, 108);
  if (victory.changed) changed = true;
  src.victoryLine = victory.val;

  const themeId = normalizeString(src.themeId, hint?.themeId || "custom", 2, 40);
  if (themeId.changed) changed = true;
  src.themeId = themeId.val;

  const ability = normalizeEnum(src.ability, STICKER_ABILITIES, "double_jump");
  if (ability.changed) changed = true;
  src.ability = ability.val;

  const diff = normalizeDifficulty(src.difficulty, hint?.difficulty ?? "normal");
  if (diff.changed) changed = true;
  src.difficulty = diff.val;

  if (src.ambient !== undefined) {
    const amb = normalizeEnum(src.ambient, STICKER_AMBIENTS);
    if (amb.changed) changed = true;
    if (amb.val) src.ambient = amb.val;
    else delete src.ambient;
  }

  if (src.heroScale !== undefined) {
    if (typeof src.heroScale === "number" && Number.isFinite(src.heroScale)) {
      const hs = clamp(src.heroScale, 0.75, 1.6);
      if (hs !== src.heroScale) changed = true;
      src.heroScale = hs;
    } else {
      delete src.heroScale;
      changed = true;
    }
  }

  const numBounds: Array<[string, number, number]> = [
    ["speed", 180, 360],
    ["jumpPower", 420, 680],
    ["gravity", 700, 1750],
  ];
  for (const [k, min, max] of numBounds) {
    if (src[k] !== undefined) {
      if (typeof src[k] === "number" && Number.isFinite(src[k] as number)) {
        const clamped = Math.round(clamp(src[k] as number, min, max));
        if (clamped !== src[k]) changed = true;
        src[k] = clamped;
      } else {
        delete src[k];
        changed = true;
      }
    }
  }

  const rawActs = Array.isArray(src.acts) ? src.acts : [];
  if (!Array.isArray(src.acts) || rawActs.length !== 3) {
    changed = true;
  }
  const coercedActs: Array<Record<string, unknown>> = [];
  for (let i = 0; i < Math.min(3, rawActs.length); i += 1) {
    const res = coerceAct(rawActs[i], i, enemyName.val);
    if (res.changed) changed = true;
    coercedActs.push(res.act);
  }
  while (coercedActs.length < 3) {
    const idx = coercedActs.length;
    const base = coercedActs[0] ?? {};
    const padded = coerceAct(
      {
        title: idx === 2 ? "Финальная арена" : "Испытание мира",
        introLine: idx === 2 ? "Победи босса и открой портал!" : "Прыгай к вершине!",
        archetype: idx === 2 ? "boss" : "obby",
        biome: typeof base.biome === "string" ? base.biome : "sky",
        enemyCount: 3,
        itemCount: 6,
        hasBounce: true,
        hasMoving: idx >= 1,
        ...(idx === 2 ? { bossName: `Босс ${enemyName.val}`, bossPattern: "hop" } : {}),
      },
      idx,
      enemyName.val
    );
    coercedActs.push(padded.act);
    changed = true;
  }
  src.acts = coercedActs;

  return { value: src, coerced: changed };
}
