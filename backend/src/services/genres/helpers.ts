import {
  COVER_ART_IDS,
  type GameDefinition,
  type GameMode,
  type GenerateGameRequest,
  type ReviseGameRequest,
} from "@kids-game/shared";

const VALID_COVER_ARTS = new Set<string>(COVER_ART_IDS);

export function formatZodIssues(
  issues: Array<{ path: (string | number)[]; message: string }>
): string {
  return issues
    .slice(0, 8)
    .map((i) => `${i.path.join(".") || "root"}: ${i.message}`)
    .join("; ");
}

export function normalizeGenerateCoverArt(
  obj: Record<string, unknown>,
  requestedCoverArt?: string
): void {
  if (requestedCoverArt) {
    obj.coverArt = requestedCoverArt;
  } else if (
    obj.coverArt !== undefined &&
    obj.coverArt !== null &&
    !VALID_COVER_ARTS.has(String(obj.coverArt))
  ) {
    obj.coverArt = null;
  }
}

export function applySharedRevisionFields(
  obj: Record<string, unknown>,
  snapshot: GameDefinition
): void {
  if (obj.coverArt === undefined && snapshot.coverArt !== undefined) {
    obj.coverArt = snapshot.coverArt;
  } else if (
    obj.coverArt !== undefined &&
    obj.coverArt !== null &&
    !VALID_COVER_ARTS.has(String(obj.coverArt))
  ) {
    obj.coverArt = snapshot.coverArt ?? null;
  }
  if (obj.introLine === undefined && snapshot.introLine) {
    obj.introLine = snapshot.introLine;
  }
  if (obj.victoryLine === undefined && snapshot.victoryLine) {
    obj.victoryLine = snapshot.victoryLine;
  }
}

export function buildRevisionEditsLines(input: ReviseGameRequest): string[] {
  const edits: string[] = [`Что поменять: ${input.instruction}`];
  if (input.hero) edits.push(`Герой: ${input.hero}`);
  if (input.difficulty) edits.push(`Сложность: ${input.difficulty}`);
  if (input.goal) edits.push(`Новая цель: ${input.goal}`);
  return edits;
}

const CREATIVE_PALETTES = [
  {
    name: "Янтарный закат",
    palette: { sky: "#2B1E36", ground: "#5C4033", platform: "#8C5E3C", accent: "#F59E0B", hazard: "#E11D48" },
  },
  {
    name: "Изумрудная роща",
    palette: { sky: "#18302E", ground: "#3E5443", platform: "#5D7A5E", accent: "#4ADE80", hazard: "#F97316" },
  },
  {
    name: "Неоновый арктик",
    palette: { sky: "#0F1E36", ground: "#2A4763", platform: "#4C7596", accent: "#38BDF8", hazard: "#EF4444" },
  },
  {
    name: "Медная мастерская",
    palette: { sky: "#241B19", ground: "#4D3B32", platform: "#7A5D47", accent: "#FBBF24", hazard: "#DC2626" },
  },
  {
    name: "Коралловый риф",
    palette: { sky: "#0E2D3D", ground: "#1F5263", platform: "#387D8C", accent: "#FB7185", hazard: "#FACC15" },
  },
  {
    name: "Лунный базальт",
    palette: { sky: "#131722", ground: "#2C3548", platform: "#4D5A75", accent: "#A78BFA", hazard: "#FB7185" },
  },
  {
    name: "Песчаный каньон",
    palette: { sky: "#38251C", ground: "#7A4E31", platform: "#A87449", accent: "#FDE047", hazard: "#DC2626" },
  },
  {
    name: "Лавандовая башня",
    palette: { sky: "#1E1930", ground: "#3D3559", platform: "#635785", accent: "#34D399", hazard: "#F43F5E" },
  },
];

export const CREATIVE_GEAR_COMBOS = [
  "hat='wizard_hat', accessory='cape'",
  "hat='crown', accessory='wings'",
  "hat='helmet', accessory='jetpack'",
  "hat='headphones', accessory='scarf'",
  "hat='pirate_hat', accessory='cape'",
  "hat='horns', accessory='wings'",
  "hat='cap', accessory='backpack'",
  "hat='bow', accessory='glasses'",
] as const;

export const CREATIVE_PLATFORMER_HOOKS = [
  "Сделай акцент на стрельбе героя (action='shoot', projectileKind='star' или 'fireball') и 2 разных типа врагов на уровень (enemySprite + secondaryEnemySprite).",
  "Добавь альтернативную цель уровня (goalCoinsRequired: 4..6) на среднем уровне, чтобы игрок собирал сокровища перед флагом.",
  "Используй контрастную экипировку и разные визуальные стили (visualStyle) на каждом уровне, чередуя редких врагов и предметы.",
  "Попробуй динамичный поджанр (obby, jumper или runner), если он подходит по смыслу, либо разнообразь classic разными механиками.",
] as const;

export const CREATIVE_SHOOTER_STYLES = [
  "weaponStyle='rapid' (быстрая скорострельная очередь, projectileKind='laser' или 'star')",
  "weaponStyle='twin' (парные параллельные выстрелы, projectileKind='star' или 'laser')",
  "weaponStyle='heavy' (мощные тяжёлые снаряды с двойным уроном, projectileKind='fireball' или 'snowball')",
] as const;

const CREATIVE_PUZZLE_HOOKS = [
  "Начни с простой 10x7 комнаты, затем введи лёд (ice), потом ключ и дверь (key_door), а в финале 12x8 с хрупким полом (cracked).",
  "Подбери необычный тематический crateStyle (chest, battery, book, crystal, barrel) и меняй visualStyle комнат от зала к залу.",
];

export function buildCreativeDirectorBrief(
  mode: GameMode,
  input: GenerateGameRequest,
  rng: () => number = Math.random
): string {
  const palettePick = CREATIVE_PALETTES[Math.floor(rng() * CREATIVE_PALETTES.length)];
  const gearPick = CREATIVE_GEAR_COMBOS[Math.floor(rng() * CREATIVE_GEAR_COMBOS.length)];
  const parts: string[] = [
    "АНТИ-ШАБЛОННЫЙ БРИФ (НЕ копируй значения из примера JSON-схемы — сделай уникальную игру!):",
    `  * Экипировка-ориентир (можно адаптировать под идею): ${gearPick}`,
  ];
  if (!input.themeId || input.themeId === "custom") {
    parts.push(
      `  * Свежая палитра-ориентир «${palettePick.name}»: ${JSON.stringify(palettePick.palette)}`
    );
  }
  if (mode === "platformer") {
    const hook = CREATIVE_PLATFORMER_HOOKS[Math.floor(rng() * CREATIVE_PLATFORMER_HOOKS.length)];
    parts.push(`  * Геймплейный акцент: ${hook}`);
  } else if (mode === "shooter") {
    const style = CREATIVE_SHOOTER_STYLES[Math.floor(rng() * CREATIVE_SHOOTER_STYLES.length)];
    parts.push(`  * Стиль оружия: ${style}`);
  } else {
    const hook = CREATIVE_PUZZLE_HOOKS[Math.floor(rng() * CREATIVE_PUZZLE_HOOKS.length)];
    parts.push(`  * Прогрессия комнат: ${hook}`);
  }
  return parts.join("\n");
}
