import type {
  FreeBlueprint,
  FreeLayoutType,
  FreeWinRule,
} from "../schemas/free.js";

export interface FreeBlueprintDiff {
  hasAnyChange: boolean;
  hasStructuralChange: boolean;
  onlyTextChanged: boolean;
  stageLayoutChanged: [boolean, boolean, boolean];
  changes: string[];
  summary: string;
}

const LAYOUT_RU: Record<FreeLayoutType, string> = {
  maze: "лабиринт",
  rooms: "комнаты",
  arena: "арена",
  islands: "острова",
};

const ROLE_RU = {
  enemy: "враг",
  item: "предмет",
  hazard: "ловушка",
} as const;

function describeWin(win: FreeWinRule): string {
  switch (win.type) {
    case "collect_n":
      return `собрать ${win.n ?? 1}`;
    case "reach_exit":
      return "дойти до выхода";
    case "survive_seconds":
      return `продержаться ${win.seconds ?? 20} с`;
    case "defeat_n":
      return `победить ${win.n ?? 1}`;
    case "deliver_n":
      return `доставить ${win.n ?? 1} на базу`;
    case "defeat_boss":
      return "победить босса";
  }
}

function stableJson(val: unknown): string {
  return JSON.stringify(val);
}

export function diffFreeBlueprints(
  prev: FreeBlueprint,
  next: FreeBlueprint
): FreeBlueprintDiff {
  const structuralChanges: string[] = [];
  const textChanges: string[] = [];
  const stageLayoutChanged: [boolean, boolean, boolean] = [false, false, false];

  // Text-level fields
  if (prev.title !== next.title) textChanges.push(`Название: «${next.title}»`);
  if (prev.summary !== next.summary) textChanges.push("Обновлено описание");
  if (prev.introLine !== next.introLine) textChanges.push("Обновлена завязка");
  if (prev.victoryLine !== next.victoryLine) textChanges.push("Обновлён финал");
  if (prev.hero.name !== next.hero.name) {
    textChanges.push(`Имя героя: «${next.hero.name}»`);
  }

  // Hero mechanics / appearance
  if (prev.hero.freeAction !== next.hero.freeAction) {
    const actionLabel =
      next.hero.freeAction === "shoot"
        ? "стрельба"
        : next.hero.freeAction === "slash"
          ? "ближний удар"
          : "импульс";
    structuralChanges.push(`Действие героя: ${actionLabel}`);
  }
  if (prev.hero.sprite !== next.hero.sprite) {
    structuralChanges.push(`Спрайт героя: ${next.hero.sprite}`);
  }
  if (
    prev.hero.hat !== next.hero.hat ||
    prev.hero.accessory !== next.hero.accessory ||
    prev.hero.color !== next.hero.color
  ) {
    structuralChanges.push("Обновлён внешний вид героя");
  }
  if (prev.difficulty !== next.difficulty) {
    structuralChanges.push(`Сложность: ${next.difficulty}`);
  }
  if (stableJson(prev.palette) !== stableJson(next.palette)) {
    structuralChanges.push("Обновлена палитра мира");
  }

  // Entities diff
  const prevEntMap = new Map(prev.entities.map((e) => [e.id, e]));
  const nextEntMap = new Map(next.entities.map((e) => [e.id, e]));

  for (const [id, ent] of nextEntMap) {
    const old = prevEntMap.get(id);
    if (!old) {
      structuralChanges.push(`Добавлен ${ROLE_RU[ent.role]} «${ent.name}»`);
      continue;
    }
    if (old.name !== ent.name) {
      textChanges.push(`Переименовано: «${old.name}» -> «${ent.name}»`);
    }
    if (
      old.role !== ent.role ||
      old.behavior !== ent.behavior ||
      old.sprite !== ent.sprite ||
      old.count !== ent.count ||
      Math.abs(old.speed - ent.speed) > 0.01 ||
      old.hp !== ent.hp
    ) {
      structuralChanges.push(`Изменён ${ROLE_RU[ent.role]} «${ent.name}»`);
    }
  }

  for (const [id, old] of prevEntMap) {
    if (!nextEntMap.has(id)) {
      structuralChanges.push(`Убран ${ROLE_RU[old.role]} «${old.name}»`);
    }
  }

  // Custom sprites diff
  if (stableJson(prev.customSprites) !== stableJson(next.customSprites)) {
    structuralChanges.push("Обновлены кастомные спрайты");
  }

  // Stages diff
  for (let i = 0; i < 3; i += 1) {
    const ps = prev.stages[i];
    const ns = next.stages[i];
    if (!ps || !ns) continue;

    if (ps.name !== ns.name) {
      textChanges.push(`Этап ${i + 1}: название «${ns.name}»`);
    }
    if (ps.layout !== ns.layout) {
      stageLayoutChanged[i] = true;
      structuralChanges.push(
        `этап ${i + 1}: ${LAYOUT_RU[ns.layout]} вместо ${LAYOUT_RU[ps.layout]}`
      );
    }
    if (
      ps.layoutParams.size !== ns.layoutParams.size ||
      ps.layoutParams.density !== ns.layoutParams.density
    ) {
      stageLayoutChanged[i] = true;
      structuralChanges.push(
        `этап ${i + 1}: параметры карты ${ns.layoutParams.size}/${ns.layoutParams.density}`
      );
    }
    if (stableJson(ps.win) !== stableJson(ns.win)) {
      structuralChanges.push(`этап ${i + 1}: цель — ${describeWin(ns.win)}`);
    }
    if (stableJson(ps.lose) !== stableJson(ns.lose)) {
      structuralChanges.push(`этап ${i + 1}: обновлены условия поражения`);
    }
    if (stableJson(ps.triggers) !== stableJson(ns.triggers)) {
      structuralChanges.push(`этап ${i + 1}: обновлены триггеры`);
    }
    if (
      ps.biome !== ns.biome ||
      ps.weather !== ns.weather ||
      stableJson(ps.visualStyle) !== stableJson(ns.visualStyle) ||
      stableJson(ps.palette) !== stableJson(ns.palette)
    ) {
      structuralChanges.push(`этап ${i + 1}: обновлён биом (${ns.biome})`);
    }
    if (Math.abs(ps.difficulty - ns.difficulty) > 0.05) {
      structuralChanges.push(`этап ${i + 1}: изменена сложность`);
    }
    if ((ps.lighting ?? "normal") !== (ns.lighting ?? "normal")) {
      structuralChanges.push(
        `этап ${i + 1}: освещение ${ns.lighting === "dark" ? "тёмное (фонарь)" : "обычное"}`
      );
    }
    if (stableJson(ps.features ?? []) !== stableJson(ns.features ?? [])) {
      stageLayoutChanged[i] = true;
      structuralChanges.push(`этап ${i + 1}: обновлены интерактивные объекты`);
    }
    if (stableJson(ps.boss ?? null) !== stableJson(ns.boss ?? null)) {
      structuralChanges.push(`этап ${i + 1}: изменён мини-босс`);
    }
  }

  const allChanges = [...structuralChanges, ...textChanges];
  const hasStructuralChange = structuralChanges.length > 0;
  const hasAnyChange = allChanges.length > 0;
  const onlyTextChanged = hasAnyChange && !hasStructuralChange;

  const summary =
    allChanges.length > 0
      ? allChanges.slice(0, 4).join("; ").slice(0, 220)
      : "Изменений не обнаружено";

  return {
    hasAnyChange,
    hasStructuralChange,
    onlyTextChanged,
    stageLayoutChanged,
    changes: allChanges,
    summary,
  };
}

const MECHANIC_REQUEST_RE =
  /добав|убер|удал|враг|монстр|босс|турел|ловуш|предмет|монет|кристалл|ключ|лабиринт|арен|комнат|остров|выход|стрел|импульс|быстр|медлен|сложн|легч|прощ|таймер|выжив|побед|собир|биом|космос|лава|снег|лес|вода|мост|триггер|спрайт|меч|удар|ближн|ящик|плит|кнопк|ускор|лед|лёд|фонар|темно|мрак|доста|принес|щит|магнит|бонус|героя?\s+на\s+/i;

const TEXT_ONLY_REQUEST_RE =
  /переимену|смен[а-яё]*\s+назван|назови|поменя[а-яё]*\s+имя|измени\s+текст|описани/i;

/**
 * Returns true if a child's revise instruction asks for a structural/gameplay change
 * rather than purely renaming text.
 */
export function instructionRequestsMechanicChange(instruction: string): boolean {
  const lower = instruction.toLowerCase();
  if (MECHANIC_REQUEST_RE.test(lower)) return true;
  if (TEXT_ONLY_REQUEST_RE.test(lower)) return false;
  return true;
}
