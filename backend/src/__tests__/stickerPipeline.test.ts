import { describe, expect, it } from "vitest";
import { createDbClient } from "../db/client.js";
import { seedSampleGames } from "../db/seed.js";
import { loadTrendCharacters, findMatchingTrend, findAllMatchingTrends } from "../services/trendsLoader.js";
import { generateStickerSprites } from "../services/svgSpriteGenerator.js";
import { buildStickerPlatformer } from "../services/stickerPlatformerBuilder.js";
import { validateAndRepairStickerPlatformer } from "../services/stickerPlatformerValidator.js";
import { buildOfflineStickerBlueprint, generateGame } from "../services/gameGenerator.js";
import { coerceRawBlueprint } from "../services/blueprintCoercer.js";
import { resolveThemeFromGenerateInput } from "../routes/gamesAi.js";
import { createThemeLoader } from "../services/themeLoader.js";
import { reviseGame } from "../services/gameReviser.js";
import { createModerationService } from "../services/moderationService.js";
import { LlmClient } from "../services/llmClient.js";
import {
  composeStickerFromRecipe,
  inferStickerRecipeFromText,
  SAMPLE_GAME_ENTRIES,
  SAMPLE_GAMES,
  sanitizeStickerSvg,
  STICKER_BOSS_PATTERNS,
  STICKER_HERO_SVGS,
  StickerPlatformerBlueprintSchema,
  type StickerPlatform,
} from "@kids-game/shared";

function findVerticalBridgeColumns(platforms: readonly StickerPlatform[]) {
  const bridges = platforms.filter((p) => p.id.includes("bridge-"));
  const columns: Array<{ bridges: StickerPlatform[] }> = [];
  for (const b of bridges) {
    const col = columns.find((c) =>
      c.bridges.some((prev) => Math.abs(prev.x - b.x) <= 30 && Math.abs(prev.y - b.y) < 260)
    );
    if (col) {
      col.bridges.push(b);
    } else {
      columns.push({ bridges: [b] });
    }
  }
  return columns.filter((c) => c.bridges.length >= 2);
}

describe("Sticker Platformer Pipeline & Trends", () => {
  it("loads curated trend characters and matches child queries", () => {
    const trends = loadTrendCharacters();
    expect(trends.length).toBeGreaterThanOrEqual(20);

    expect(findMatchingTrend("Тралалеро тралала в кроссовках")?.id).toBe("shark_sneakers");
    expect(findMatchingTrend("Тралалело Тралала бежит")?.id).toBe("shark_sneakers");
    expect(findMatchingTrend("Мишка Фредди ФНАФ бежит за пиццей")?.id).toBe("fnaf_freddy");
    expect(findMatchingTrend("Хагги Вагги в космосе")?.id).toBe("huggy_wuggy");
    expect(findMatchingTrend("Зелёный крипер бежит к замку")?.id).toBe("creeper");
    expect(findMatchingTrend("Капибара и мандарины")?.id).toBe("capybara");

    const multi = findAllMatchingTrends(
      "сделай тун тун тун сахура, который спасает балерино капучино"
    );
    expect(multi.map((t) => t.id)).toEqual(["tung_sahur", "ballerina_cappuccina"]);
  });

  it("uses exact Tung Tung Sahur & Ballerina Cappuccina SVGs independently and composes custom Sticker-Lego prompts", async () => {
    const db = createDbClient(":memory:");
    seedSampleGames(db);

    const sprites = await generateStickerSprites({
      db,
      idea: "сделай тун тун тун сахура, который спасает балерино капучино",
      enemyName: "Сварливый Будильник",
      itemName: "Зерно Кофе",
    });

    expect(sprites.heroSvg).toBe(STICKER_HERO_SVGS.tung_sahur);
    expect(sprites.heroSvg).not.toBe(STICKER_HERO_SVGS.friendly_bear);
    expect(sprites.goalSvg).toBe(STICKER_HERO_SVGS.ballerina_cappuccina);
    expect(sanitizeStickerSvg(sprites.enemySvg).ok).toBe(true);

    const customRecipe = inferStickerRecipeFromText(
      "Космо-Робот в короне спасает пончик",
      "hero",
      7
    );
    expect(customRecipe.body).toBe("robot");
    expect(customRecipe.hat).toBe("crown");
    const customSvg = composeStickerFromRecipe(customRecipe, 7);
    expect(sanitizeStickerSvg(customSvg).ok).toBe(true);

    db.close();
  });

  it("allows friendly child trends in moderation while strictly blocking contacts, URLs and profanity", () => {
    const moderation = createModerationService();

    expect(moderation.moderateText("ФНАФ мишка Фредди на кухне").ok).toBe(true);
    expect(moderation.moderateText("Хагги Вагги в космосе").ok).toBe(true);
    expect(moderation.moderateText("Тралалеро Тралала бежит по радуге").ok).toBe(true);

    expect(moderation.moderateText("Пиши мне в @my_telegram").ok).toBe(false);
    expect(moderation.moderateText("Звони 89991234567").ok).toBe(false);
    expect(moderation.moderateText("Заходи на https://example.com").ok).toBe(false);
    expect(moderation.moderateText("Здесь запрещенное слово блять").ok).toBe(false);
  });

  it("caches generated SVGs in SQLite and falls back cleanly on unsafe SVG", async () => {
    const db = createDbClient(":memory:");
    seedSampleGames(db);

    const fakeLlm = {
      chatJson: async () => ({
        svg: '<svg viewBox="0 0 64 64"><script>alert(1)</script><circle cx="32" cy="32" r="20" fill="#FF5A36" stroke="#111827" stroke-width="3"/><rect x="20" y="20" width="8" height="8" fill="#FFFFFF"/></svg>',
      }),
    } as unknown as LlmClient;

    const first = await generateStickerSprites({
      db,
      llmClient: fakeLlm,
      idea: "Акула Тралалеро",
      heroName: "Акула Тралалеро",
      enemyName: "Робо-краб",
      itemName: "Звёздочка",
      goalName: "Портал",
    });

    // Unsafe SVG from LLM must trigger sanitizer rejection and deterministic fallback
    expect(first.heroSvg).not.toContain("<script");
    expect(sanitizeStickerSvg(first.heroSvg).ok).toBe(true);
    expect(sanitizeStickerSvg(first.enemySvg).ok).toBe(true);
    expect(sanitizeStickerSvg(first.itemSvg).ok).toBe(true);
    expect(sanitizeStickerSvg(first.goalSvg).ok).toBe(true);

    // Clean SVG generation should populate SQLite cache and hit it on the second call
    let cleanCalls = 0;
    const validSvg =
      '<svg viewBox="0 0 64 64"><circle cx="32" cy="34" r="18" fill="#00A896" stroke="#111827" stroke-width="3"/><circle cx="26" cy="28" r="3" fill="#FFFFFF"/><circle cx="38" cy="28" r="3" fill="#FFFFFF"/></svg>';
    const cleanLlm = {
      chatJson: async () => {
        cleanCalls += 1;
        return {
          visualBrief: "Яркий мультяшный стикер",
          heroSvg: validSvg,
          enemySvg: validSvg,
          itemSvg: validSvg,
          goalSvg: validSvg,
        };
      },
    } as unknown as LlmClient;

    await generateStickerSprites({
      db,
      llmClient: cleanLlm,
      idea: "Уникальный герой 777",
      heroName: "Уникальный герой 777",
      enemyName: "Уникальный враг 777",
      itemName: "Уникальная монета 777",
      goalName: "Уникальный финиш 777",
    });
    expect(cleanCalls).toBe(1);

    await generateStickerSprites({
      db,
      llmClient: cleanLlm,
      idea: "Уникальный герой 777",
      heroName: "Уникальный герой 777",
      enemyName: "Уникальный враг 777",
      itemName: "Уникальная монета 777",
      goalName: "Уникальный финиш 777",
    });
    expect(cleanCalls).toBe(1);
    db.close();
  });

  it("builds 3-act sticker platformer and repairs unreachable platform gaps with BFS bridges", () => {
    const blueprint = StickerPlatformerBlueprintSchema.parse({
      title: "Неоновая башня",
      summary: "Бег, прыжки по облакам и босс",
      victoryLine: "Башня пройдена!",
      heroName: "Кот-ниндзя",
      enemyName: "Глитч-слайм",
      itemName: "Батарейка",
      goalName: "Звезда",
      ability: "double_jump",
      difficulty: "normal",
      acts: [
        {
          title: "Старт",
          introLine: "Бежим вперёд",
          archetype: "run",
          biome: "space",
          enemyCount: 3,
          itemCount: 6,
          hasBounce: true,
          hasMoving: false,
          hasCrumbling: false,
        },
        {
          title: "Подъём",
          introLine: "Прыгаем выше",
          archetype: "tower",
          biome: "sky",
          enemyCount: 4,
          itemCount: 6,
          hasBounce: true,
          hasMoving: true,
          hasCrumbling: false,
        },
        {
          title: "Финал с боссом",
          introLine: "Победи Мега-глитча",
          archetype: "boss",
          biome: "castle",
          enemyCount: 2,
          itemCount: 5,
          hasBounce: true,
          hasMoving: false,
          hasCrumbling: false,
          bossName: "Мега-глитч",
          bossPattern: "charge",
        },
      ],
    });

    const heroSvg = sanitizeStickerSvg(
      '<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="20" fill="#FF5A36"/><rect x="24" y="24" width="6" height="6" fill="#111827"/></svg>'
    ).svg!;
    const enemySvg = sanitizeStickerSvg(
      '<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="18" fill="#8B5CF6"/><rect x="24" y="24" width="6" height="6" fill="#111827"/></svg>'
    ).svg!;
    const itemSvg = sanitizeStickerSvg(
      '<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="14" fill="#FACC15"/><circle cx="32" cy="32" r="6" fill="#FFFFFF"/></svg>'
    ).svg!;
    const goalSvg = sanitizeStickerSvg(
      '<svg viewBox="0 0 64 64"><rect x="14" y="10" width="36" height="44" rx="10" fill="#00A896"/><circle cx="32" cy="32" r="8" fill="#FFFFFF"/></svg>'
    ).svg!;

    const built = buildStickerPlatformer(blueprint, {
      heroSvg,
      enemySvg,
      itemSvg,
      goalSvg,
      heroLabel: blueprint.heroName,
      enemyLabel: blueprint.enemyName,
      itemLabel: blueprint.itemName,
      goalLabel: blueprint.goalName,
    });

    expect(built.acts).toHaveLength(3);
    expect(built.acts[2]?.boss).toBeDefined();

    // Introduce an unreachable 900px gap between start platform and goal platform on act 0
    const brokenAct = {
      ...built.acts[0]!,
      platforms: [
        { id: "p_start", x: 0, y: 380, w: 220, h: 48, kind: "solid" as const },
        { id: "p_far", x: 1200, y: 380, w: 300, h: 48, kind: "solid" as const },
      ],
      goal: { x: 1320, y: 320 },
    };

    const { definition: repaired, report } = validateAndRepairStickerPlatformer({
      ...built,
      acts: [brokenAct, built.acts[1]!, built.acts[2]!],
    });

    expect(report.ok).toBe(true);
    expect(report.repairedActs).toContain(0);
    expect(repaired.acts[0]!.platforms.length).toBeGreaterThan(2);
    expect(repaired.acts[0]!.platforms.some((p) => p.id.includes("bridge-"))).toBe(true);

    // Verify procedural chunk diversity and strict enemy-to-platform containment
    const builtB = buildStickerPlatformer(
      blueprint,
      {
        heroSvg,
        enemySvg,
        itemSvg,
        goalSvg,
        heroLabel: blueprint.heroName,
        enemyLabel: blueprint.enemyName,
        itemLabel: blueprint.itemName,
        goalLabel: blueprint.goalName,
      },
      999999
    );
    const builtA = buildStickerPlatformer(
      blueprint,
      {
        heroSvg,
        enemySvg,
        itemSvg,
        goalSvg,
        heroLabel: blueprint.heroName,
        enemyLabel: blueprint.enemyName,
        itemLabel: blueprint.itemName,
        goalLabel: blueprint.goalName,
      },
      12345
    );
    expect(JSON.stringify(builtA.acts[0]!.platforms)).not.toBe(
      JSON.stringify(builtB.acts[0]!.platforms)
    );

    for (const game of [builtA, builtB]) {
      for (const act of game.acts) {
        for (const en of act.enemies) {
          if (en.fly) continue;
          const host = act.platforms.find(
            (p) =>
              p.kind === "solid" &&
              Math.abs(p.y - (en.y + en.h)) <= 2 &&
              en.x - en.range >= p.x &&
              en.x + en.range + en.w <= p.x + p.w
          );
          expect(host).toBeDefined();
        }
      }
    }
  });

  it("guarantees parabolic passability across 20 random seeds covering run, obby, tower, and boss", () => {
    const heroSvg = STICKER_HERO_SVGS.tung_sahur;
    const enemySvg = STICKER_HERO_SVGS.creeper_block;
    const itemSvg = STICKER_HERO_SVGS.electric_mouse;
    const goalSvg = STICKER_HERO_SVGS.ballerina_cappuccina;
    const biomes = ["sky", "forest", "candy", "space", "desert", "snow", "castle", "underwater"] as const;
    const abilities = ["double_jump", "dash", "shoot"] as const;

    for (let s = 1; s <= 20; s += 1) {
      const bp = StickerPlatformerBlueprintSchema.parse({
        title: `Тест сид ${s}`,
        summary: "Проверка проходимости всех актов",
        victoryLine: "Победа!",
        heroName: "Тун-Тун Сахур",
        enemyName: "Слайм",
        itemName: "Звезда",
        goalName: "Балерина Капучино",
        ability: abilities[s % abilities.length],
        difficulty: s % 3 === 0 ? "hard" : s % 2 === 0 ? "easy" : "normal",
        acts: [
          {
            title: "Акт 1",
            introLine: "Старт",
            archetype: s % 2 === 0 ? "run" : "obby",
            biome: biomes[s % biomes.length],
            enemyCount: 3,
            itemCount: 6,
            hasBounce: true,
            hasMoving: true,
            hasCrumbling: s % 2 === 1,
          },
          {
            title: "Акт 2",
            introLine: "Башня или обби",
            archetype: s % 2 === 0 ? "tower" : "obby",
            biome: biomes[(s + 2) % biomes.length],
            enemyCount: 3,
            itemCount: 6,
            hasBounce: true,
            hasMoving: true,
            hasCrumbling: true,
          },
          {
            title: "Акт 3",
            introLine: "Финал",
            archetype: s % 4 === 0 ? "tower" : "boss",
            biome: biomes[(s + 4) % biomes.length],
            enemyCount: 2,
            itemCount: 5,
            hasBounce: true,
            hasMoving: true,
            hasCrumbling: false,
            bossName: "Мега-Слайм",
            bossPattern: "hop",
          },
        ],
      });

      const built = buildStickerPlatformer(
        bp,
        {
          heroSvg,
          enemySvg,
          itemSvg,
          goalSvg,
          heroLabel: bp.heroName,
          enemyLabel: bp.enemyName,
          itemLabel: bp.itemName,
          goalLabel: bp.goalName,
        },
        s * 7919
      );

      const { definition, report } = validateAndRepairStickerPlatformer(built);
      expect(report.ok).toBe(true);
      expect(report.actReachable).toEqual([true, true, true]);
      expect(definition.acts.length).toBe(3);
    }
  });

  it("generates distinct gameplay twists from child ideas and applies bold visible changes on revise", async () => {
    const lavaBp = buildOfflineStickerBlueprint(
      { freeIdea: "Побег от лавы в вулкане со стреляющими врагами", themeId: "custom" },
      101
    );
    expect(lavaBp.acts[0]?.twist).toBe("floor_is_lava");
    expect(lavaBp.acts[0]?.enemyBehavior).toBe("shooter");

    const built = buildStickerPlatformer(
      lavaBp,
      {
        heroSvg: STICKER_HERO_SVGS.capybara_ninja,
        enemySvg: STICKER_HERO_SVGS.alien_blob,
        itemSvg: STICKER_HERO_SVGS.gold_coin,
        goalSvg: STICKER_HERO_SVGS.portal_ring,
        heroLabel: lavaBp.heroName,
        enemyLabel: lavaBp.enemyName,
        itemLabel: lavaBp.itemName,
        goalLabel: lavaBp.goalName,
      },
      101
    );
    expect(built.twist).toBe("floor_is_lava");
    expect(built.acts[0]?.archetype).toBe("tower");
    expect(built.acts[0]?.lavaSpeed).toBeGreaterThan(0);

    const { definition: startDef, report: r1 } = validateAndRepairStickerPlatformer(built);
    expect(r1.ok).toBe(true);

    // Simulate revising to dark_lantern + giant hero + zero enemies (even if LLM omits twist/heroScale)
    const mockGameDef = {
      mode: "platformer" as const,
      subgenre: "classic" as const,
      title: startDef.heroName,
      summary: "Тестовая игра",
      introLine: "Старт",
      victoryLine: "Победа",
      genre: "Платформер",
      themeId: "custom",
      accentColor: "#FF5A36",
      controlsHint: "Стик",
      difficulty: "normal" as const,
      palette: {
        sky: "#7DD3FC",
        ground: "#22C55E",
        platform: "#F59E0B",
        accent: "#FF5A36",
        hazard: "#EF4444",
      },
      hero: {
        name: startDef.heroName,
        sprite: "capybara" as const,
        color: "#00A896",
        speed: 82,
        jumpForce: 160,
        gravity: 320,
        maxJumps: 2,
        dashEnabled: false,
        action: "dash" as const,
        hat: "none" as const,
        accessory: "none" as const,
      },
      stickerPlatformer: startDef,
    };

    const noopLlm = {
      config: { baseUrl: "", apiKey: "", model: "test", timeoutMs: 5000, maxRetries: 0, allowTestHeaders: false },
      chatJson: async () => ({
        changeSummary: "Добавлена ночь и гигантский герой",
        blueprint: lavaBp, // LLM returned stale blueprint without applying request!
      }),
    } as unknown as LlmClient;

    const revised = await reviseGame(
      mockGameDef,
      { instruction: "Сделай ночь с фонариком, гигантского героя и убери врагов" },
      noopLlm
    );

    const sp2 = revised.definition.stickerPlatformer!;
    expect(sp2.twist).toBe("dark_lantern");
    expect(sp2.heroScale).toBeGreaterThanOrEqual(1.4);
    expect(sp2.acts[0]?.twist).toBe("dark_lantern");
    expect(sp2.acts[0]?.enemies.length).toBe(0);
  });

  it("P0-1: seedSampleGames preserves user-published Tung-Tung Sahur games across server restarts", () => {
    const db = createDbClient(":memory:");
    try {
      seedSampleGames(db);
      const now = new Date().toISOString();
      db.prepare("INSERT INTO users (id, nickname, created_at) VALUES (?, ?, ?)").run(
        "user-sahur-1",
        "АвторСахура",
        now
      );
      const userGame = structuredClone(SAMPLE_GAMES[1]!);
      userGame.title = "Тун-Тун Сахур: Мой Уровень";
      userGame.stickerPlatformer!.sprites.heroSvg = STICKER_HERO_SVGS.tung_sahur;
      userGame.stickerPlatformer!.sprites.visualBrief =
        "Забавный мультяшный деревянный цилиндр-полено с битой";

      db.prepare(
        `INSERT INTO games (
          id, author_id, status, version, theme_id, mode, title, summary,
          definition_json, last_change_summary, plays_count, likes_count,
          created_at, updated_at, published_at
        ) VALUES (?, ?, 'published', 1, 'forest', 'platformer', ?, ?, ?, NULL, 0, 0, ?, ?, ?)`
      ).run(
        "user-sahur-game",
        "user-sahur-1",
        userGame.title,
        userGame.summary,
        JSON.stringify(userGame),
        now,
        now,
        now
      );

      // Simulate server restart
      seedSampleGames(db);

      const row = db
        .prepare<[string], { id: string }>("SELECT id FROM games WHERE id = ?")
        .get("user-sahur-game");
      expect(row?.id).toBe("user-sahur-game");
    } finally {
      db.close();
    }
  });

  it("P0-6: does not hijack ordinary kids ideas with unrelated trend presets while keeping real trend hits", () => {
    const nonMemeIdeas = [
      "синий кот собирает звёзды",
      "добрый рыцарь идёт в замок",
      "герой в замке спасает друга",
      "зелёный динозавр ищет кристаллы",
      "рыжий лис бежит по лесу",
      "весёлый щенок прыгает по облакам",
      "красная машинка мчится к финишу",
      "пушистый зайчик собирает морковки",
      "капитан на фестивале в меховой шапке",
      "обби про котёнка",
    ];
    for (const idea of nonMemeIdeas) {
      expect(findMatchingTrend(idea)).toBeNull();
    }

    expect(findMatchingTrend("Тралалеро")?.id).toBe("shark_sneakers");
    expect(findMatchingTrend("Тун тун сахур")?.id).toBe("tung_sahur");
    expect(findMatchingTrend("балерино капучино")?.id).toBe("ballerina_cappuccina");
    expect(findMatchingTrend("Хагги Вагги")?.id).toBe("huggy_wuggy");
    expect(findMatchingTrend("Крипер")?.id).toBe("creeper");
    expect(findMatchingTrend("Соник")?.id).toBe("sonic");
    expect(findMatchingTrend("Капибара")?.id).toBe("capybara");
  });

  it("P0-4 & P1-6: respects Cyrillic word boundaries, negations, night-in-forest palette, and wantsRedraw", async () => {
    const bp1 = buildOfflineStickerBlueprint({ freeIdea: "бегемот прыгает по полянке" }, 11);
    expect(bp1.acts[0]?.twist).toBe("classic");
    expect(bp1.acts[2]?.archetype).toBe("boss");

    const bp2 = buildOfflineStickerBlueprint({ freeIdea: "фиолетовый котик на лугу" }, 12);
    expect(bp2.acts[0]?.enemyBehavior).toBe("patrol");

    const bp3 = buildOfflineStickerBlueprint({ freeIdea: "большое приключение в огороде" }, 13);
    expect(bp3.heroScale).toBeUndefined();

    const bp4 = buildOfflineStickerBlueprint({ freeIdea: "главный приз на последнем уровне" }, 14);
    expect(bp4.acts[0]?.twist).toBe("classic");

    // Revise checks
    const db = createDbClient(":memory:");
    try {
      const current = structuredClone(SAMPLE_GAMES[0]!);
      const noopLlm = {
        config: { baseUrl: "", apiKey: "", model: "test", timeoutMs: 5000, maxRetries: 0, allowTestHeaders: false },
        chatJson: async () => ({
          changeSummary: "Обновлено",
          blueprint: buildOfflineStickerBlueprint({ freeIdea: "акула в кроссовках" }, 1),
        }),
      } as unknown as LlmClient;

      // "главный уровень" must NOT add lava
      const revMain = await reviseGame(current, { instruction: "Сделай главный уровень ярче" }, noopLlm, { db });
      expect(revMain.definition.stickerPlatformer?.acts[0]?.twist).not.toBe("floor_is_lava");

      // "добавь ночь в лесу" must keep forest biome AND dark night sky
      const revNightForest = await reviseGame(
        current,
        { instruction: "Добавь ночь в лесу" },
        noopLlm,
        { db }
      );
      expect(revNightForest.definition.stickerPlatformer?.acts[0]?.biome).toBe("forest");
      expect(revNightForest.definition.stickerPlatformer?.acts[0]?.twist).toBe("dark_lantern");
      expect(revNightForest.definition.stickerPlatformer?.acts[0]?.skyTop).toBe("#0B1120");

      // "убери лаву" must remove lava
      const lavaGame = structuredClone(revMain.definition);
      lavaGame.stickerPlatformer!.acts[0]!.twist = "floor_is_lava";
      const revNoLava = await reviseGame(lavaGame, { instruction: "Убери лаву с уровня" }, noopLlm, { db });
      expect(revNoLava.definition.stickerPlatformer?.acts[0]?.twist).toBe("classic");

      // P1-6: wantsRedraw bypasses preset/cache and produces a different SVG in requested red color
      const beforeSvg = current.stickerPlatformer!.sprites.heroSvg;
      const revRedraw = await reviseGame(
        current,
        { instruction: "Перерисуй героя в красный костюм" },
        noopLlm,
        { db }
      );
      const afterSvg = revRedraw.definition.stickerPlatformer!.sprites.heroSvg;
      expect(afterSvg).not.toBe(beforeSvg);
      expect(afterSvg).toContain("#EF4444");
    } finally {
      db.close();
    }
  });

  it("P1-7: repairs valid low-jump / high-gravity games to ok=true within platform limit", () => {
    const bp = buildOfflineStickerBlueprint({ freeIdea: "башня в замке" }, 55);
    bp.jumpPower = 450;
    bp.gravity = 1650;
    bp.acts[0]!.archetype = "tower";
    bp.acts[1]!.archetype = "tower";

    const built = buildStickerPlatformer(
      bp,
      {
        heroSvg: STICKER_HERO_SVGS.cat_ninja,
        enemySvg: STICKER_HERO_SVGS.creeper_block,
        itemSvg: STICKER_HERO_SVGS.electric_mouse,
        goalSvg: STICKER_HERO_SVGS.ballerina_cappuccina,
        heroLabel: bp.heroName,
        enemyLabel: bp.enemyName,
        itemLabel: bp.itemName,
        goalLabel: bp.goalName,
      },
      55
    );

    const { definition, report } = validateAndRepairStickerPlatformer(built);
    expect(report.ok).toBe(true);
    expect(report.actReachable).toEqual([true, true, true]);
    for (const act of definition.acts) {
      expect(act.platforms.length).toBeLessThanOrEqual(80);
      expect(findVerticalBridgeColumns(act.platforms)).toEqual([]);
    }
  });

  it("30-idea generation engine benchmark: 100% passable, 0 OOB enemies, 0 bounce-pad enemies, grounded checkpoints, high diversity", () => {
    const ideas = [
      "синий кот собирает звёзды на облаках",
      "добрый рыцарь идёт в замок спасать принцессу",
      "зелёный динозавр ищет кристаллы в джунглях",
      "рыжий лис бежит по лесу от волков",
      "весёлый щенок прыгает по конфетному миру",
      "робот в космосе чинит ракету с лазером",
      "побег от лавы в вулкане со стреляющими дронами",
      "ночной детектив с фонариком в тёмном замке",
      "подводная медуза в океане с пузырьками",
      "зимний пингвин скользит по льду",
      "батутный цирк с пружинами и клоунами",
      "погоня на высокой скорости по пустыне",
      "Тун-Тун Сахур спасает Балерину Капучино",
      "Акула Тралалеро в кроссовках на пляже",
      "Капибара с мандарином в тропическом саду",
      "гигантский медведь прыгает по башне",
      "микро-робот в неоновом кибер-городе",
      "пират ищет сундук сокровищ на острове",
      "звёздный дождь и метеоры на луне",
      "битва с мега-боссом в огненной крепости",
      "единорог собирает пончики на радуге",
      "ниндзя-лягушка на лесной полянке",
      "снежный кролик в арктике ищет морковки",
      "летающий дракон над облачной башней",
      "кристальный голем в подземной пещере",
      "космонавт в невесомости собирает батарейки",
      "весёлый краб на коралловом рифе",
      "призрак-сладкоежка в шоколадном королевстве",
      "скоростной ёжик на золотом стадионе",
      "дружелюбный скелетик в древнем замке",
    ];

    const twistSet = new Set<string>();
    const biomeSet = new Set<string>();
    const layoutSignatures = new Set<string>();

    ideas.forEach((idea, idx) => {
      const seed = 1000 + idx * 137;
      const bp = buildOfflineStickerBlueprint({ freeIdea: idea }, seed);
      const built = buildStickerPlatformer(
        bp,
        {
          heroSvg: STICKER_HERO_SVGS.cat_ninja,
          enemySvg: STICKER_HERO_SVGS.creeper_block,
          itemSvg: STICKER_HERO_SVGS.electric_mouse,
          goalSvg: STICKER_HERO_SVGS.ballerina_cappuccina,
          heroLabel: bp.heroName,
          enemyLabel: bp.enemyName,
          itemLabel: bp.itemName,
          goalLabel: bp.goalName,
        },
        seed
      );
      const { definition, report } = validateAndRepairStickerPlatformer(built);
      expect(report.ok).toBe(true);
      expect(report.actReachable).toEqual([true, true, true]);

      for (const act of definition.acts) {
        if (act.twist) twistSet.add(act.twist);
        biomeSet.add(act.biome);

        for (const en of act.enemies) {
          expect(en.x).toBeGreaterThanOrEqual(0);
          expect(en.x + en.w).toBeLessThanOrEqual(act.worldWidth);
          if (!en.fly) {
            const host = act.platforms.find(
              (p) =>
                p.kind === "solid" &&
                Math.abs(p.y - (en.y + en.h)) <= 2 &&
                en.x - en.range >= p.x &&
                en.x + en.range + en.w <= p.x + p.w
            );
            expect(host).toBeDefined();
          }
        }

        for (const cp of act.checkpoints) {
          const host = act.platforms.find(
            (p) =>
              p.kind === "solid" &&
              cp.x >= p.x - 16 &&
              cp.x <= p.x + p.w + 16 &&
              Math.abs(cp.y - p.y) <= 2
          );
          expect(host).toBeDefined();
        }
      }

      layoutSignatures.add(
        definition.acts.map((a) => `${a.archetype}:${a.biome}:${a.platforms.length}`).join("|")
      );
    });

    expect(biomeSet.size).toBeGreaterThanOrEqual(7);
    expect(twistSet.size).toBeGreaterThanOrEqual(6);
    expect(layoutSignatures.size).toBeGreaterThanOrEqual(20);
  });

  it("Block 1 & 2: coerces minor LLM blueprint errors, self-heals on retry, auto-matches themes for custom, and generates distinct bossSvg", async () => {
    // 1. coerceRawBlueprint repairs minor format issues & rejects empty objects
    expect(coerceRawBlueprint({}).coerced).toBe(false);
    const coercedRes = coerceRawBlueprint({
      title: "Супер Игра",
      summary: "Длинное описание",
      victoryLine: "Победа!",
      heroName: "Космо-Лис",
      enemyName: "Робо-Краб",
      itemName: "Звезда",
      goalName: "Ракета",
      difficulty: "medium",
      speed: 999,
      acts: [
        {
          title: "Акт 1",
          introLine: "Поехали!",
          storyBubble: "Очень длинная реплика для проверки обрезки или пропуска ".repeat(3),
          archetype: "run",
          biome: "space",
          skyTop: "bad-hex",
          platColor: "abc",
          enemyCount: 99,
          itemCount: 1,
        },
        {
          title: "Акт 2",
          introLine: "Дальше!",
          archetype: "tower",
          biome: "sky",
        },
      ],
    });
    expect(coercedRes.coerced).toBe(true);
    const parsedCoerced = StickerPlatformerBlueprintSchema.parse(coercedRes.value);
    expect(parsedCoerced.difficulty).toBe("normal");
    expect(parsedCoerced.speed).toBe(360);
    expect(parsedCoerced.acts).toHaveLength(3);
    expect(parsedCoerced.acts[0]!.skyTop).toBeUndefined();
    expect(parsedCoerced.acts[0]!.platColor).toBe("#AABBCC");
    expect(parsedCoerced.acts[0]!.enemyCount).toBe(8);
    expect(parsedCoerced.acts[0]!.itemCount).toBe(3);

    // 2. Self-healing retry feeds Zod validation feedback back into LlmClient
    const seenMessages: Array<Array<{ role: string; content: string }>> = [];
    let callIdx = 0;
    const retryFetch = (async (_url: unknown, init?: RequestInit) => {
      callIdx += 1;
      const body = JSON.parse(String(init?.body ?? "{}")) as {
        messages: Array<{ role: string; content: string }>;
      };
      seenMessages.push(body.messages);
      if (callIdx === 1) {
        return new Response(
          JSON.stringify({ choices: [{ message: { content: "{}" } }] }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      const validBp = buildOfflineStickerBlueprint({ freeIdea: "лисёнок в космосе" }, 42);
      return new Response(
        JSON.stringify({ choices: [{ message: { content: JSON.stringify(validBp) } }] }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }) as typeof fetch;

    const retryClient = new LlmClient({
      baseUrl: "http://localhost:11434/v1",
      maxRetries: 1,
      fetchImpl: retryFetch,
    });
    const genDef = await generateGame({ freeIdea: "лисёнок в космосе" }, retryClient);
    expect(genDef.generationMeta?.status).toBe("llm");
    expect(seenMessages[1]!.some((m) => m.content.includes("Исправь ошибки JSON-схемы"))).toBe(true);

    // 3. resolveThemeFromGenerateInput matches themes even when themeId is "custom"
    const themes = createThemeLoader().getThemes();
    const matchedSpace = resolveThemeFromGenerateInput(
      { themeId: "custom", freeIdea: "Космос и звёздные кристаллы" },
      themes
    );
    expect(matchedSpace.themeId).toBe("space");
    expect(matchedSpace.themeConfig?.id).toBe("space");

    // 4. bossSvg is generated & distinct from enemySvg, cached under v2:, and causes 0 extra LLM calls when cached
    const db = createDbClient(":memory:");
    try {
      const sprites = await generateStickerSprites({
        db,
        idea: "рыцарь побеждает дракона",
        heroName: "Рыцарь Лео",
        enemyName: "Слизень",
        itemName: "Монета",
        goalName: "Сундук",
        bossName: "Мега-Дракон",
        seed: 77,
      });
      expect(sprites.bossSvg).toBeDefined();
      expect(sanitizeStickerSvg(sprites.bossSvg!).ok).toBe(true);
      expect(sprites.bossSvg).not.toBe(sprites.enemySvg);

      const cacheKeys = db
        .prepare<[], { cache_key: string }>("SELECT cache_key FROM svg_sprites_cache")
        .all()
        .map((r) => r.cache_key);
      expect(cacheKeys.some((k) => k.startsWith("v2:boss:"))).toBe(true);
    } finally {
      db.close();
    }
  });

  it("never overlaps items with keys, checkpoints, or qblocks across 30 diverse generated games and avoids double low_gravity", () => {
    const prompts = [
      "космо-робот прыгает по астероидам",
      "котёнок в замке ищет ключ и щит",
      "пингвин на ледяной трассе",
      "рыцарь в подземелье против дракона",
      "акула тралалеро в океане",
      "лисёнок в сказочном лесу",
      "единорог на конфетных батутах",
      "ниндзя в песчаной пустыне",
      "космонавт в невесомости",
      "волшебник в облачной башне",
    ];
    const dummySprites = {
      heroSvg: sanitizeStickerSvg('<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="20" fill="#FF5A36"/></svg>').svg!,
      enemySvg: sanitizeStickerSvg('<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="18" fill="#8B5CF6"/></svg>').svg!,
      itemSvg: sanitizeStickerSvg('<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="14" fill="#FACC15"/></svg>').svg!,
      goalSvg: sanitizeStickerSvg('<svg viewBox="0 0 64 64"><rect x="14" y="10" width="36" height="44" rx="10" fill="#00A896"/></svg>').svg!,
      heroLabel: "Герой",
      enemyLabel: "Враг",
      itemLabel: "Звезда",
      goalLabel: "Портал",
    };

    let totalSwitches = 0;
    let totalChests = 0;
    let totalBreakables = 0;
    let totalTraps = 0;

    for (let i = 0; i < 30; i += 1) {
      const prompt = prompts[i % prompts.length]!;
      const seed = 1000 + i * 37;
      const bp = buildOfflineStickerBlueprint({ freeIdea: prompt }, seed);
      const built = buildStickerPlatformer(bp, dummySprites, seed);
      const { definition, report } = validateAndRepairStickerPlatformer(built);
      expect(report.ok).toBe(true);
      expect(definition.gravity).toBeGreaterThanOrEqual(1200);

      for (const act of definition.acts) {
        totalSwitches += act.switches?.length ?? 0;
        totalChests += act.chests?.length ?? 0;
        totalBreakables += act.platforms.filter((p) => p.kind === "breakable").length;
        totalTraps += act.traps?.length ?? 0;
        const keys = act.keys ?? [];
        const qblocks = act.platforms.filter((p) => p.kind === "qblock");
        const switches = act.switches ?? [];
        const chests = act.chests ?? [];
        const traps = act.traps ?? [];
        const updrafts = act.updrafts ?? [];

        if (act.archetype === "boss") {
          expect(switches.length).toBe(0);
          expect(chests.length).toBe(0);
          expect(traps.length).toBe(0);
          expect(act.items.length).toBe(0);
          expect(act.platforms.some((p) => p.kind === "breakable" || p.kind === "bridge")).toBe(false);
          if (act.boss) {
            for (const p of act.platforms) {
              if (p.h >= 40 || p.kind === "bounce" || p.kind === "boost") continue;
              const yRange = p.kind === "moving" && p.moveAxis === "y" ? (p.moveRange ?? 38) : 0;
              expect(p.y + p.h + yRange).toBeLessThanOrEqual(act.boss.y - 8);
            }
          }
        }

        for (const p of act.platforms) {
          if (p.kind !== "bridge" || !p.triggerId) continue;
          const sw = switches.find((s) => s.targetId === p.triggerId);
          if (sw) {
            expect(Math.abs(p.y - sw.y)).toBeLessThanOrEqual(1);
          }
        }

        for (const ch of chests) {
          const onBridge = act.platforms.some(
            (p) =>
              p.kind === "bridge" &&
              ch.x >= p.x - 10 &&
              ch.x <= p.x + p.w + 10 &&
              Math.abs(ch.y - p.y) <= 10
          );
          expect(onBridge).toBe(false);
        }

        for (const sw of switches) {
          for (const pad of act.platforms) {
            if (pad.kind !== "bounce" && pad.kind !== "boost") continue;
            const overlapsPad =
              sw.x >= pad.x - 20 &&
              sw.x <= pad.x + pad.w + 20 &&
              Math.abs(pad.y + pad.h - sw.y) <= 22;
            expect(overlapsPad).toBe(false);
          }
          for (const up of updrafts) {
            const overlapsUp =
              sw.x >= up.x - 20 &&
              sw.x <= up.x + up.w + 20 &&
              sw.y >= up.y - 20 &&
              sw.y <= up.y + up.h + 20;
            expect(overlapsUp).toBe(false);
          }
        }

        for (const en of act.enemies) {
          if (en.fly) continue;
          const eLeft = en.x - en.range;
          const eRight = en.x + en.w + en.range;
          const eFoot = en.y + en.h;
          for (const tr of traps) {
            if (tr.kind === "pendulum") {
              const len = tr.length ?? 92;
              const reach = Math.sin(tr.swingAngle ?? 0.75) * len + 22;
              const overlapsPend =
                eRight > tr.x - reach - 12 &&
                eLeft < tr.x + reach + 12 &&
                eFoot >= tr.y &&
                eFoot <= tr.y + len + 98;
              expect(overlapsPend).toBe(false);
            } else {
              const overlapsFlatTrap =
                eRight > tr.x - 20 &&
                eLeft < tr.x + (tr.w ?? 52) + 20 &&
                Math.abs(tr.y - eFoot) <= 30;
              expect(overlapsFlatTrap).toBe(false);
            }
          }
          for (const hz of act.hazards) {
            const overlapsHz =
              eRight > hz.x - 12 &&
              eLeft < hz.x + hz.w + 12 &&
              Math.abs(hz.y + hz.h - eFoot) <= 24;
            expect(overlapsHz).toBe(false);
          }
        }

        for (const k of keys) {
          for (const qb of qblocks) {
            const qbCenterX = qb.x + qb.w / 2;
            const underOrInsideQblock =
              Math.abs(k.x - qbCenterX) < qb.w / 2 + 20 &&
              k.y > qb.y - 32 &&
              k.y < qb.y + qb.h + 40;
            expect(underOrInsideQblock).toBe(false);
          }
        }

        for (const it of act.items) {
          const hasSupport = act.platforms.some(
            (p) =>
              (p.kind === "solid" || p.kind === "crumbling") &&
              it.x >= p.x - 8 &&
              it.x <= p.x + p.w + 8 &&
              p.y - it.y >= 12 &&
              p.y - it.y <= 88
          );
          expect(hasSupport).toBe(true);
          expect(Math.hypot(it.x - (act.goal.x + 12), it.y - (act.goal.y + 22))).toBeGreaterThanOrEqual(76);
          expect(Math.hypot(it.x - (act.spawn.x + 17), it.y - (act.spawn.y + 22))).toBeGreaterThanOrEqual(76);
          for (const up of updrafts) {
            const inUpdraft =
              it.x >= up.x - 24 &&
              it.x <= up.x + up.w + 24 &&
              it.y >= up.y - 24 &&
              it.y <= up.y + up.h + 24;
            expect(inUpdraft).toBe(false);
          }
          for (const k of keys) {
            expect(Math.hypot(it.x - k.x, it.y - k.y)).toBeGreaterThanOrEqual(48);
          }
          for (const cp of act.checkpoints) {
            const overlapsCp =
              Math.abs(it.x - (cp.x + 8)) < 60 && it.y >= cp.y - 80 && it.y <= cp.y + 16;
            expect(overlapsCp).toBe(false);
          }
          for (const qb of qblocks) {
            const overlapsQb =
              it.x > qb.x - 22 &&
              it.x < qb.x + qb.w + 22 &&
              it.y > qb.y - 32 &&
              it.y < qb.y + qb.h + 42;
            expect(overlapsQb).toBe(false);
          }
        }

        for (const cp of act.checkpoints) {
          for (const hz of act.hazards) {
            const overlapsHz =
              cp.x > hz.x - 26 &&
              cp.x < hz.x + hz.w + 26 &&
              Math.abs(hz.y + hz.h - cp.y) <= 24;
            expect(overlapsHz).toBe(false);
          }
          for (const en of act.enemies) {
            if (en.fly) continue;
            const onSameCpSpot =
              Math.abs(en.y + en.h - cp.y) <= 14 &&
              Math.abs(en.x + en.w / 2 - cp.x) <= en.range + 48;
            expect(onSameCpSpot).toBe(false);
          }
        }

        for (const p of act.platforms) {
          if (p.kind !== "solid" || p.h >= 40) continue;
          const overlapsGoal =
            p.x < act.goal.x + 46 &&
            p.x + p.w > act.goal.x - 16 &&
            p.y < act.goal.y + 52 &&
            p.y + p.h > act.goal.y - 16;
          expect(overlapsGoal).toBe(false);
        }

        if (act.archetype === "run" || act.archetype === "obby") {
          expect(act.worldWidth).toBeGreaterThanOrEqual(3400);
          expect(act.worldWidth).toBeLessThanOrEqual(5600);
          expect(act.worldHeight).toBe(640);
          expect(act.checkpoints.length).toBeGreaterThanOrEqual(2);
          expect(switches.length).toBeLessThanOrEqual(1);
          expect(chests.length).toBeLessThanOrEqual(2);
        }

        if (act.archetype === "tower") {
          expect(act.worldWidth).toBe(1120);
          expect(act.worldHeight).toBeGreaterThanOrEqual(1650);
          const steps = act.platforms.filter((p) => /^a\d+-t\d+$/.test(p.id));
          for (let s = 1; s < steps.length; s += 1) {
            expect(steps[s - 1]!.y - steps[s]!.y).toBeGreaterThanOrEqual(96);
          }
        }
      }
    }

    expect(totalSwitches).toBeGreaterThan(0);
    expect(totalChests).toBeGreaterThan(0);
    expect(totalBreakables).toBeGreaterThan(0);
    expect(totalTraps).toBeGreaterThan(0);
  });

  it("removes traps when reviseGame is asked to remove traps", async () => {
    const db = createDbClient(":memory:");
    seedSampleGames(db);
    try {
      const baseGame = structuredClone(SAMPLE_GAMES[0]!);
      baseGame.stickerPlatformer!.acts[0]!.traps = [
        { id: "tr-test", kind: "timed_spikes", x: 900, y: 406, w: 48, h: 14, periodMs: 2800 },
      ];
      const noopLlm = {
        isConfigured: () => false,
        config: { baseUrl: "", apiKey: "", model: "test", timeoutMs: 5000, maxRetries: 0, allowTestHeaders: false },
        chatJson: async () => {
          throw new Error("Should not call LLM when heuristic applies");
        },
      } as unknown as LlmClient;

      const revised = await reviseGame(baseGame, { instruction: "Убери ловушки" }, noopLlm, { db });
      expect(revised.definition.stickerPlatformer?.acts.every((a) => (a.traps?.length ?? 0) === 0)).toBe(true);
    } finally {
      db.close();
    }
  });

  it("prevents qblocks near spawn, eliminates qblock/platform and updraft/platform overlaps, avoids useless short bridges, and diversifies elevation/openers", () => {
    const dummySprites = {
      heroSvg: STICKER_HERO_SVGS.cat_ninja,
      enemySvg: STICKER_HERO_SVGS.creeper_block,
      itemSvg: STICKER_HERO_SVGS.electric_mouse,
      goalSvg: STICKER_HERO_SVGS.ballerina_cappuccina,
      heroLabel: "Герой",
      enemyLabel: "Враг",
      itemLabel: "Звезда",
      goalLabel: "Портал",
    };

    const ideas = [
      "лисёнок в сказочном лесу",
      "космо-робот на астероидах",
      "пингвин на ледяной горке",
      "акула в океане",
      "рыцарь в замке против дракона",
      "единорог на конфетных батутах",
      "пират в пустыне ищет клад",
      "побег от лавы в вулкане",
      "ниндзя бежит по крышам",
      "волшебник в облачной башне",
    ];

    const openerSet = new Set<string>();
    const elevationSpans: number[] = [];

    for (let i = 0; i < 30; i += 1) {
      const seed = 3000 + i * 197;
      const bp = buildOfflineStickerBlueprint({ freeIdea: ideas[i % ideas.length]! }, seed);
      const built = buildStickerPlatformer(bp, dummySprites, seed);
      const { definition, report } = validateAndRepairStickerPlatformer(built);
      expect(report.ok).toBe(true);
      expect(report.repairedActs, `seed ${seed} needed unexpected validator repair`).toHaveLength(0);

      for (const act of definition.acts) {
        // 1. No qblock near spawn & ZERO platform-vs-platform overlaps across ALL platform types
        for (let pi = 0; pi < act.platforms.length; pi += 1) {
          const p = act.platforms[pi]!;
          if (p.kind === "qblock") {
            const cx = p.x + p.w / 2;
            const cy = p.y + p.h / 2;
            expect(Math.hypot(cx - (act.spawn.x + 17), cy - (act.spawn.y + 22))).toBeGreaterThanOrEqual(170);
            expect(p.x < act.spawn.x + 125 && Math.abs(cy - act.spawn.y) < 150).toBe(false);
          }

          if (p.kind !== "bounce" && p.kind !== "boost") {
            const prx = p.kind === "moving" && p.moveAxis === "x" ? (p.moveRange ?? 60) : 0;
            const pry = p.kind === "moving" && p.moveAxis === "y" ? (p.moveRange ?? 48) : 0;
            for (let pj = pi + 1; pj < act.platforms.length; pj += 1) {
              const o = act.platforms[pj]!;
              if (o.kind === "bounce" || o.kind === "boost") continue;
              const orx = o.kind === "moving" && o.moveAxis === "x" ? (o.moveRange ?? 60) : 0;
              const ory = o.kind === "moving" && o.moveAxis === "y" ? (o.moveRange ?? 48) : 0;
              const overlaps =
                p.x + p.w + prx > o.x - orx &&
                p.x - prx < o.x + o.w + orx &&
                p.y + p.h + pry > o.y - ory &&
                p.y - pry < o.y + o.h + ory;
              if (!overlaps) continue;
              const pOnO = p.kind === "breakable" && Math.abs(p.y + p.h - o.y) <= 2;
              const oOnP = o.kind === "breakable" && Math.abs(o.y + o.h - p.y) <= 2;
              expect(
                pOnO || oOnP,
                `platform ${p.id} overlapped ${o.id} in seed ${seed} act ${act.index}`
              ).toBe(true);
            }
          }

          // 2. Every switch-triggered bridge spans a real chasm (>=210px wide) AND is BFS-mandatory (cannot be skipped!)
          if (p.kind === "bridge" && p.triggerId) {
            expect(p.w, `bridge ${p.id} too short in seed ${seed}`).toBeGreaterThanOrEqual(210);
            const actWithoutBridge = {
              ...act,
              platforms: act.platforms.filter((pl) => pl.id !== p.id),
            };
            const withoutReport = validateAndRepairStickerPlatformer({
              ...definition,
              acts: [actWithoutBridge],
            }).report;
            expect(
              withoutReport.repairedActs.length,
              `bridge ${p.id} in seed ${seed} act ${act.index} (${act.archetype}) was skippable without pressing switch`
            ).toBeGreaterThan(0);
          }
        }

        // 3. No updraft overlapping spawn, checkpoints, or solid/moving/crumbling/qblock/breakable/bridge platforms
        for (const up of act.updrafts ?? []) {
          const hitsSpawn =
            up.x + up.w > act.spawn.x &&
            up.x < act.spawn.x + 34 &&
            up.y + up.h > act.spawn.y &&
            up.y < act.spawn.y + 44;
          expect(hitsSpawn, `updraft ${up.id} overlapped spawn in seed ${seed} act ${act.index}`).toBe(false);
          for (const cp of act.checkpoints) {
            const hitsCp =
              up.x + up.w > cp.x - 10 &&
              up.x < cp.x + 24 &&
              up.y + up.h > cp.y - 44 &&
              up.y < cp.y;
            expect(hitsCp, `updraft ${up.id} overlapped checkpoint ${cp.id}`).toBe(false);
          }
          for (const o of act.platforms) {
            if (o.kind === "bounce" || o.kind === "boost") continue;
            const rx = o.kind === "moving" && o.moveAxis === "x" ? (o.moveRange ?? 60) : 0;
            const ry = o.kind === "moving" && o.moveAxis === "y" ? (o.moveRange ?? 48) : 0;
            const overlaps =
              up.x + up.w > o.x - rx &&
              up.x < o.x + o.w + rx &&
              up.y + up.h > o.y - ry &&
              up.y < o.y + o.h + ry;
            expect(overlaps, `updraft ${up.id} overlapped ${o.id} in seed ${seed} act ${act.index}`).toBe(false);
          }
        }

        if (act.archetype === "run" || act.archetype === "obby") {
          const ys = act.platforms
            .filter((p) => p.kind === "solid" || p.kind === "moving" || p.kind === "crumbling")
            .map((p) => p.y);
          elevationSpans.push(Math.max(...ys) - Math.min(...ys));
          const c0 = act.platforms.find((p) => /-c0-/.test(p.id));
          if (c0) openerSet.add(c0.id.replace(/^a\d+-c0-/, ""));
        }
      }
    }

    // Verify genuine level variety (multiple openers and real elevation variation, not flat templates)
    expect(openerSet.size).toBeGreaterThanOrEqual(4);
    const avgElev = elevationSpans.reduce((a, b) => a + b, 0) / Math.max(1, elevationSpans.length);
    expect(avgElev).toBeGreaterThanOrEqual(180);
  });

  it("adapts horizontal, tower (all 5 variants), boss, and sample acts for wall-jump, air-dive, and momentum", async () => {
    const sprites = await generateStickerSprites({
      idea: "кот паркур по башням",
      heroName: "Кот",
      enemyName: "Слайм",
      itemName: "Звезда",
      goalName: "Флаг",
      bossName: "Мега-Босс",
      seed: 4242,
    });

    const biomes = ["sky", "forest", "candy", "space", "desert", "snow", "castle", "underwater"] as const;
    for (let i = 0; i < biomes.length; i += 1) {
      const biome = biomes[i]!;
      const seed = 7100 + i * 97;
      const bp = {
        title: `Тест ${biome}`,
        summary: "Тестовая игра",
        victoryLine: "Победа!",
        heroName: "Кот",
        enemyName: "Слайм",
        itemName: "Звезда",
        goalName: "Флаг",
        themeId: "custom",
        ability: "double_jump" as const,
        difficulty: "normal" as const,
        ambient: "adventure" as const,
        acts: [
          {
            title: "Акт 1",
            introLine: "Старт",
            archetype: "run" as const,
            biome,
            twist: "classic" as const,
            enemyCount: 2,
            itemCount: 8,
            hasBounce: true,
            hasMoving: true,
            hasCrumbling: true,
            hasSwitches: true,
            hasBreakables: true,
            hasChests: true,
            hasTraps: true,
          },
          {
            title: "Акт 2",
            introLine: "Башня",
            archetype: "tower" as const,
            biome,
            twist: "classic" as const,
            enemyCount: 2,
            itemCount: 8,
            hasBounce: true,
            hasMoving: true,
            hasCrumbling: true,
            hasSwitches: true,
            hasBreakables: true,
            hasChests: true,
            hasTraps: true,
          },
          {
            title: "Акт 3",
            introLine: "Босс",
            archetype: "boss" as const,
            biome,
            twist: "boss_rush" as const,
            enemyCount: 0,
            itemCount: 0,
            hasBounce: true,
            hasMoving: true,
            hasCrumbling: false,
            hasSwitches: false,
            hasBreakables: false,
            hasChests: false,
            hasTraps: false,
            bossName: "Мега-Босс",
          },
        ],
      };
      const built = buildStickerPlatformer(bp, sprites, seed);
      const { definition, report } = validateAndRepairStickerPlatformer(built);
      expect(report.ok).toBe(true);
      expect(report.repairedActs).toEqual([]);

      const runAct = definition.acts[0]!;
      expect(runAct.worldWidth).toBeLessThanOrEqual(5600);
      expect(runAct.platforms.some((p) => p.kind === "solid" && p.h >= 60 && p.w <= 130)).toBe(true);
      expect(runAct.platforms.some((p) => p.kind === "breakable")).toBe(true);
      expect(runAct.platforms.some((p) => p.kind === "bounce")).toBe(true);
      expect(runAct.platforms.some((p) => p.kind === "boost")).toBe(true);

      const towerAct = definition.acts[1]!;
      expect(towerAct.platforms.some((p) => p.kind === "solid" && p.h >= 60 && p.w <= 130)).toBe(true);

      const bossAct = definition.acts[2]!;
      expect(bossAct.boss?.hp).toBe(8);
      expect(bossAct.checkpoints).toEqual([]);

      // Zero checkpoint-vs-trap conflicts (never on a cannon platform or in a cannon/spike/pendulum zone)
      for (const act of definition.acts) {
        for (const cp of act.checkpoints) {
          const host = act.platforms.find(
            (p) =>
              p.kind === "solid" &&
              cp.x >= p.x - 16 &&
              cp.x <= p.x + p.w + 16 &&
              Math.abs(p.y - cp.y) <= 8
          );
          for (const tr of act.traps ?? []) {
            if (tr.kind === "cannon") {
              const onSameHost =
                host &&
                tr.x >= host.x - 24 &&
                tr.x <= host.x + host.w + 24 &&
                Math.abs(tr.y - host.y) <= 28;
              expect(Boolean(onSameHost), `checkpoint ${cp.id} shared platform with cannon ${tr.id}`).toBe(false);
              const laneLeft = tr.dir === 1 ? tr.x - 36 : tr.x - 160;
              const laneRight = tr.dir === 1 ? tr.x + 160 : tr.x + 36;
              expect(
                cp.x >= laneLeft && cp.x <= laneRight && Math.abs(tr.y - cp.y) <= 28,
                `checkpoint ${cp.id} in cannon ${tr.id} firing lane`
              ).toBe(false);
            } else if (tr.kind === "timed_spikes") {
              expect(
                cp.x > tr.x - 36 && cp.x < tr.x + (tr.w ?? 48) + 36 && Math.abs(tr.y - cp.y) <= 28
              ).toBe(false);
            }
          }
        }
      }
    }

    // All 6 starter games have zero repairs, mandatory bridges, and climbable wall-jump surfaces
    for (const entry of SAMPLE_GAME_ENTRIES) {
      const sp = entry.definition.stickerPlatformer!;
      const { report } = validateAndRepairStickerPlatformer(sp);
      expect(report.ok).toBe(true);
      expect(report.repairedActs).toEqual([]);
      for (const act of sp.acts) {
        if (act.archetype === "run" || act.archetype === "tower") {
          expect(act.platforms.some((p) => p.kind === "solid" && p.h >= 60 && p.w <= 130)).toBe(true);
        }
        for (const cp of act.checkpoints) {
          const host = act.platforms.find(
            (p) =>
              p.kind === "solid" &&
              cp.x >= p.x - 16 &&
              cp.x <= p.x + p.w + 16 &&
              Math.abs(p.y - cp.y) <= 8
          );
          for (const tr of act.traps ?? []) {
            if (tr.kind === "cannon") {
              const onSameHost =
                host &&
                tr.x >= host.x - 24 &&
                tr.x <= host.x + host.w + 24 &&
                Math.abs(tr.y - host.y) <= 28;
              expect(Boolean(onSameHost)).toBe(false);
            }
          }
        }
        for (const br of act.platforms.filter((p) => p.kind === "bridge" && p.triggerId)) {
          const without = validateAndRepairStickerPlatformer({
            ...sp,
            acts: [{ ...act, platforms: act.platforms.filter((p) => p.id !== br.id) }],
          }).report;
          expect(without.repairedActs.length).toBeGreaterThan(0);
        }
      }
    }
  });

  it("builds all 5 boss archetypes with 6/8/10 HP scaling, coerces boss pattern synonyms, and revises swoop/laser deterministically", async () => {
    const sprites = await generateStickerSprites({
      idea: "битва с штормовым боссом в космосе",
      heroName: "Космо-Кот",
      enemyName: "Дрон",
      itemName: "Звезда",
      goalName: "Портал",
      bossName: "Штормовой Босс",
      seed: 909,
    });

    // 1. HP scaling: easy=6, normal=8, hard=10 across all 5 boss archetypes
    const diffExpectations: Array<["easy" | "normal" | "hard", number]> = [
      ["easy", 6],
      ["normal", 8],
      ["hard", 10],
    ];
    for (const [difficulty, expectedHp] of diffExpectations) {
      for (let i = 0; i < STICKER_BOSS_PATTERNS.length; i += 1) {
        const pattern = STICKER_BOSS_PATTERNS[i]!;
        const bp = buildOfflineStickerBlueprint(
          { freeIdea: "арена босса", difficulty },
          101 + i * 17
        );
        bp.acts[2] = {
          ...bp.acts[2]!,
          archetype: "boss",
          bossName: `Босс ${pattern}`,
          bossPattern: pattern,
        };
        const built = buildStickerPlatformer(bp, sprites, 200 + i);
        const { definition, report } = validateAndRepairStickerPlatformer(built);
        expect(report.ok).toBe(true);
        const bossAct = definition.acts[2]!;
        expect(bossAct.boss?.pattern).toBe(pattern);
        expect(bossAct.boss?.hp).toBe(expectedHp);
        for (const p of bossAct.platforms) {
          if (p.h >= 40 || p.kind === "bounce" || p.kind === "boost") continue;
          const yRange = p.kind === "moving" && p.moveAxis === "y" ? (p.moveRange ?? 38) : 0;
          expect(p.y + p.h + yRange).toBeLessThanOrEqual(bossAct.boss!.y - 8);
        }
      }
    }

    // 2. blueprintCoercer accepts all 5 patterns and repairs common LLM aliases
    const aliasPairs: Array<[string, string]> = [
      ["swoop", "swoop"],
      ["laser", "laser"],
      ["fly", "swoop"],
      ["storm", "laser"],
      ["ram", "charge"],
      ["jump", "hop"],
      ["ranged", "shoot"],
    ];
    for (const [rawPattern, expected] of aliasPairs) {
      const { value } = coerceRawBlueprint({
        title: "Тест Босса",
        heroName: "Кот",
        acts: [
          { title: "Акт 1", introLine: "Старт", archetype: "run", biome: "sky" },
          { title: "Акт 2", introLine: "Башня", archetype: "tower", biome: "sky" },
          {
            title: "Акт 3",
            introLine: "Босс",
            archetype: "boss",
            biome: "space",
            bossName: "Мега-Босс",
            bossPattern: rawPattern,
          },
        ],
      });
      const parsed = StickerPlatformerBlueprintSchema.parse(value);
      expect(parsed.acts[2]!.bossPattern).toBe(expected);
    }

    // 3. Offline blueprint infers swoop and laser patterns from thematic ideas
    const swoopBp = buildOfflineStickerBlueprint({ freeIdea: "летающий дракон-босс над облаками" }, 7);
    expect(swoopBp.acts[2]!.bossPattern).toBe("swoop");
    const laserBp = buildOfflineStickerBlueprint({ freeIdea: "штормовой кибер-босс с щитом" }, 11);
    expect(laserBp.acts[2]!.bossPattern).toBe("laser");

    // 4. Deterministic gameReviser switches boss to swoop/laser without corrupting hero ability or regular enemies
    const offlineLlm = new LlmClient({
      baseUrl: "http://mock-llm.local/v1",
      apiKey: "test",
      model: "mock-dead-model",
      timeoutMs: 2000,
      maxRetries: 0,
      allowTestHeaders: false,
      fetchImpl: (async () =>
        new Response(JSON.stringify({ error: { message: "offline" } }), {
          status: 404,
        })) as typeof fetch,
    });
    const base = structuredClone(SAMPLE_GAMES[0]!);
    base.stickerPlatformer!.ability = "double_jump";

    const revSwoop = await reviseGame(base, { instruction: "Сделай летающего босса с бомбами" }, offlineLlm);
    expect(revSwoop.definition.stickerPlatformer?.acts[2]?.boss?.pattern).toBe("swoop");
    expect(revSwoop.definition.stickerPlatformer?.acts[0]?.enemies[0]?.behavior).not.toBe("fly");

    const revLaser = await reviseGame(base, { instruction: "Сделай штормового босса с щитом" }, offlineLlm);
    expect(revLaser.definition.stickerPlatformer?.acts[2]?.boss?.pattern).toBe("laser");
    expect(revLaser.definition.stickerPlatformer?.ability).toBe("double_jump");

    // 5. Additional adversarial Russian boss revision & offline space-UFO boss inference checks
    const revHopBoss = await reviseGame(base, { instruction: "Сделай прыгающего босса" }, offlineLlm);
    expect(revHopBoss.definition.stickerPlatformer?.acts[2]?.boss?.pattern).toBe("hop");
    expect(revHopBoss.definition.stickerPlatformer?.acts[0]?.enemies[0]?.behavior).not.toBe("hop");

    const revFlyBoss = await reviseGame(base, { instruction: "Сделай босса который летает" }, offlineLlm);
    expect(revFlyBoss.definition.stickerPlatformer?.acts[2]?.boss?.pattern).toBe("swoop");
    expect(revFlyBoss.definition.stickerPlatformer?.acts[0]?.enemies[0]?.behavior).not.toBe("fly");

    const revChargeBoss = await reviseGame(base, { instruction: "Пусть босс делает рывок по арене" }, offlineLlm);
    expect(revChargeBoss.definition.stickerPlatformer?.acts[2]?.boss?.pattern).toBe("charge");
    expect(revChargeBoss.definition.stickerPlatformer?.ability).toBe("double_jump");

    const ufoSpaceBp = buildOfflineStickerBlueprint({ freeIdea: "космический кот против НЛО" }, 7);
    expect(ufoSpaceBp.acts[2]!.bossPattern).toBe("laser");
  });

  it("R2: repairTargetReachability never creates stacked bridge columns or overlaps across low-jump/high-gravity sweeps", () => {
    const sprites = {
      heroSvg: STICKER_HERO_SVGS.cat_ninja,
      enemySvg: STICKER_HERO_SVGS.creeper_block,
      itemSvg: STICKER_HERO_SVGS.electric_mouse,
      goalSvg: STICKER_HERO_SVGS.ballerina_cappuccina,
      heroLabel: "Герой",
      enemyLabel: "Враг",
      itemLabel: "Звезда",
      goalLabel: "Портал",
    };

    const combos: Array<[number, number, number]> = [
      [450, 1650, 240],
      [480, 1550, 240],
      [520, 1400, 220],
    ];
    const seeds = [55, 137, 548, 701];
    const archetypes: Array<"run" | "obby" | "tower"> = ["run", "obby", "tower"];

    for (const [jumpPower, gravity, speed] of combos) {
      for (const seed of seeds) {
        for (const arch of archetypes) {
          const bp = buildOfflineStickerBlueprint({ freeIdea: "башня и паркур" }, seed);
          bp.jumpPower = jumpPower;
          bp.gravity = gravity;
          bp.speed = speed;
          bp.acts[0]!.archetype = arch;
          bp.acts[1]!.archetype = arch;

          const built = buildStickerPlatformer(bp, sprites, seed);
          const { definition, report } = validateAndRepairStickerPlatformer(built);
          expect(report.ok, `failed ok for ${arch} seed=${seed} jp=${jumpPower}`).toBe(true);
          expect(report.actReachable).toEqual([true, true, true]);

          for (const act of definition.acts) {
            expect(
              findVerticalBridgeColumns(act.platforms),
              `stacked bridge column in ${arch} act=${act.index} seed=${seed} jp=${jumpPower}`
            ).toEqual([]);

            for (const br of act.platforms.filter((p) => p.id.includes("bridge-"))) {
              for (const hz of act.hazards) {
                const hitsHz =
                  br.x < hz.x + hz.w &&
                  br.x + br.w > hz.x &&
                  br.y + br.h > hz.y &&
                  br.y < hz.y + hz.h;
                expect(hitsHz).toBe(false);
              }
              for (const up of act.updrafts ?? []) {
                const hitsUp =
                  br.x < up.x + up.w &&
                  br.x + br.w > up.x &&
                  br.y + br.h > up.y &&
                  br.y < up.y + up.h;
                expect(hitsUp).toBe(false);
              }
              for (const p of act.platforms) {
                if (p.id === br.id || p.kind === "bounce" || p.kind === "boost") continue;
                const rx = p.kind === "moving" && p.moveAxis === "x" ? (p.moveRange ?? 60) : 0;
                const ry = p.kind === "moving" && p.moveAxis === "y" ? (p.moveRange ?? 48) : 0;
                const overlapsPlat =
                  br.x < p.x + p.w + rx &&
                  br.x + br.w > p.x - rx &&
                  br.y + br.h > p.y - ry &&
                  br.y < p.y + p.h + ry;
                expect(overlapsPlat, `bridge ${br.id} overlapped ${p.id}`).toBe(false);
              }
            }
          }
        }
      }
    }
  }, 20_000);

  it("R2: reviseGame normalizes unsafe physics, prevents stacked bridges, and preserves blueprint flags/behaviors", async () => {
    const db = createDbClient(":memory:");
    seedSampleGames(db);
    try {
      const base = structuredClone(SAMPLE_GAMES[0]!);
      const bp = buildOfflineStickerBlueprint({ freeIdea: "приключение в лесу с сундуками и ящиками" }, 404);
      bp.acts[0]!.hasSwitches = true;
      bp.acts[0]!.hasBreakables = true;
      bp.acts[0]!.hasChests = true;
      bp.acts[0]!.hasTraps = true;
      bp.acts[0]!.enemyBehavior = "patrol";
      bp.acts[0]!.secondaryEnemyBehavior = "hop";
      bp.acts[0]!.enemyCount = 4;

      // Case A: LLM returns unsafe physics -> reviseGame normalizes and keeps 0 repair acts & 0 columns
      const unsafeBp = structuredClone(bp);
      unsafeBp.jumpPower = 460;
      unsafeBp.gravity = 1620;
      unsafeBp.speed = 200;

      const unsafeLlm = {
        isConfigured: () => true,
        config: { baseUrl: "http://mock", apiKey: "test", model: "mock", timeoutMs: 2000, maxRetries: 0, allowTestHeaders: false },
        chatJson: async () => ({
          blueprint: unsafeBp,
          changeSummary: "Изменена физика и препятствия",
        }),
      } as unknown as LlmClient;

      const revA = await reviseGame(base, { instruction: "Сделай сложный паркур в лесу" }, unsafeLlm, { db });
      const spA = revA.definition.stickerPlatformer!;
      expect(spA.jumpPower).toBeGreaterThanOrEqual(560);
      expect(spA.gravity).toBeLessThanOrEqual(1280);
      const valA = validateAndRepairStickerPlatformer(spA);
      expect(valA.report.ok).toBe(true);
      expect(valA.report.repairedActs).toEqual([]);
      for (const act of spA.acts) {
        expect(findVerticalBridgeColumns(act.platforms)).toEqual([]);
      }

      // Case B: Legacy snapshot with unsafe physics + deterministic edit heals physics cleanly
      const legacySnapshot = structuredClone(base);
      legacySnapshot.stickerPlatformer!.jumpPower = 465;
      legacySnapshot.stickerPlatformer!.gravity = 1580;
      legacySnapshot.stickerPlatformer!.speed = 210;

      const offlineLlm = {
        isConfigured: () => false,
        config: { baseUrl: "", apiKey: "", model: "test", timeoutMs: 2000, maxRetries: 0, allowTestHeaders: false },
        chatJson: async () => {
          throw new Error("Should not call LLM on deterministic night edit");
        },
      } as unknown as LlmClient;

      const revB = await reviseGame(legacySnapshot, { instruction: "Сделай ночь с фонариком" }, offlineLlm, { db });
      const spB = revB.definition.stickerPlatformer!;
      expect(spB.jumpPower).toBeGreaterThanOrEqual(560);
      expect(spB.gravity).toBeLessThanOrEqual(1280);
      const valB = validateAndRepairStickerPlatformer(spB);
      expect(valB.report.ok).toBe(true);
      expect(valB.report.repairedActs).toEqual([]);
      for (const act of spB.acts) {
        expect(findVerticalBridgeColumns(act.platforms)).toEqual([]);
      }

      // Case C: Flag & secondaryEnemyBehavior & low_gravity preservation
      const richSp = buildStickerPlatformer(bp, base.stickerPlatformer!.sprites, 404);
      const richGame = { ...structuredClone(base), stickerPlatformer: richSp };
      const revC = await reviseGame(richGame, { instruction: "Сделай невесомость" }, offlineLlm, { db });
      const spC = revC.definition.stickerPlatformer!;
      expect(spC.gravity).toBeLessThanOrEqual(840);
      expect(spC.acts[0]!.twist).toBe("low_gravity");
      expect(spC.acts[0]!.platforms.some((p) => p.kind === "breakable")).toBe(true);
      expect((spC.acts[0]!.chests?.length ?? 0)).toBeGreaterThan(0);
      const behaviors = new Set(spC.acts[0]!.enemies.map((e) => e.behavior));
      expect(behaviors.size).toBeGreaterThanOrEqual(1);
      expect(validateAndRepairStickerPlatformer(spC).report.repairedActs).toEqual([]);
    } finally {
      db.close();
    }
  });

  it("R3: removes vertical wall pillars from all 5 boss arena variants and balances normal vs trampoline_chaos bounce frequency", async () => {
    const sprites = await generateStickerSprites({
      idea: "космический герой на батутах",
      heroName: "Кот",
      enemyName: "Слайм",
      itemName: "Звезда",
      goalName: "Портал",
      bossName: "Мега-Босс",
      seed: 313,
    });

    // 1. All 5 boss arena variants across 15 seeds have zero solid walls with h >= 60 && w <= 130
    const seenBossVariants = new Set<string>();
    for (let seed = 100; seed < 115; seed += 1) {
      const bp = buildOfflineStickerBlueprint({ freeIdea: "битва с боссом" }, seed);
      bp.acts[2]!.archetype = "boss";
      const built = buildStickerPlatformer(bp, sprites, seed);
      const { definition, report } = validateAndRepairStickerPlatformer(built);
      expect(report.ok).toBe(true);
      expect(report.repairedActs).toEqual([]);
      const bossAct = definition.acts[2]!;
      const verticalWalls = bossAct.platforms.filter(
        (p) => p.kind === "solid" && p.h >= 60 && p.w <= 130
      );
      expect(verticalWalls).toEqual([]);
      seenBossVariants.add(bossAct.platforms.map((p) => p.id).join(","));
    }
    expect(seenBossVariants.size).toBeGreaterThanOrEqual(4);

    // 2. Normal horizontal bounce avg (< 2.2, >= 1 per act) vs trampoline_chaos horizontal (>= 5.0)
    let normalHorizBounces = 0;
    let normalHorizActs = 0;
    let chaosHorizBounces = 0;
    let chaosHorizActs = 0;

    for (let i = 0; i < 12; i += 1) {
      const seed = 700 + i * 31;
      const normalBp = buildOfflineStickerBlueprint({ freeIdea: "бег по лесу" }, seed);
      normalBp.acts[0]!.archetype = "run";
      normalBp.acts[0]!.twist = "classic";
      normalBp.acts[0]!.hasBounce = true;
      normalBp.acts[1]!.archetype = "obby";
      normalBp.acts[1]!.twist = "classic";
      normalBp.acts[1]!.hasBounce = true;
      const normalDef = validateAndRepairStickerPlatformer(
        buildStickerPlatformer(normalBp, sprites, seed)
      ).definition;
      for (const actIdx of [0, 1] as const) {
        const count = normalDef.acts[actIdx]!.platforms.filter((p) => p.kind === "bounce").length;
        expect(count).toBeGreaterThanOrEqual(1);
        normalHorizBounces += count;
        normalHorizActs += 1;
      }

      const chaosBp = structuredClone(normalBp);
      chaosBp.acts[0]!.twist = "trampoline_chaos";
      chaosBp.acts[1]!.twist = "trampoline_chaos";
      const chaosDef = validateAndRepairStickerPlatformer(
        buildStickerPlatformer(chaosBp, sprites, seed)
      ).definition;
      for (const actIdx of [0, 1] as const) {
        const count = chaosDef.acts[actIdx]!.platforms.filter((p) => p.kind === "bounce").length;
        expect(count).toBeGreaterThanOrEqual(4);
        chaosHorizBounces += count;
        chaosHorizActs += 1;
      }
    }
    const normalHorizAvg = normalHorizBounces / normalHorizActs;
    const chaosHorizAvg = chaosHorizBounces / chaosHorizActs;
    expect(normalHorizAvg).toBeLessThan(2.2);
    expect(chaosHorizAvg).toBeGreaterThanOrEqual(5.0);

    // 3. Tower normal (<= 2.0 avg) vs trampoline_chaos (>= 4.0 avg) across all 5 tower variants
    let normalTowerBounces = 0;
    let chaosTowerBounces = 0;
    const towerSeeds = [10, 11, 12, 13, 14];
    for (const seed of towerSeeds) {
      const bp = buildOfflineStickerBlueprint({ freeIdea: "башня в небе" }, seed);
      bp.acts[1]!.archetype = "tower";
      bp.acts[1]!.biome = "sky";
      bp.acts[1]!.twist = "classic";
      bp.acts[1]!.hasBounce = true;
      bp.acts[1]!.hasSwitches = true;
      const normalTower = validateAndRepairStickerPlatformer(
        buildStickerPlatformer(bp, sprites, seed)
      );
      expect(normalTower.report.ok).toBe(true);
      expect(normalTower.report.repairedActs).toEqual([]);
      normalTowerBounces += normalTower.definition.acts[1]!.platforms.filter(
        (p) => p.kind === "bounce"
      ).length;

      const chaosBp = structuredClone(bp);
      chaosBp.acts[1]!.twist = "trampoline_chaos";
      const chaosTower = validateAndRepairStickerPlatformer(
        buildStickerPlatformer(chaosBp, sprites, seed)
      );
      expect(chaosTower.report.ok).toBe(true);
      expect(chaosTower.report.repairedActs).toEqual([]);
      const chaosAct = chaosTower.definition.acts[1]!;
      chaosTowerBounces += chaosAct.platforms.filter((p) => p.kind === "bounce").length;

      // Ensure no bounce pad on enemies or checkpoints
      for (const b of chaosAct.platforms.filter((p) => p.kind === "bounce")) {
        for (const cp of chaosAct.checkpoints) {
          const conflict =
            cp.x > b.x - 28 && cp.x < b.x + b.w + 28 && Math.abs(b.y + b.h - cp.y) <= 24;
          expect(conflict).toBe(false);
        }
      }
    }
    expect(normalTowerBounces / towerSeeds.length).toBeLessThanOrEqual(2.0);
    expect(chaosTowerBounces / towerSeeds.length).toBeGreaterThanOrEqual(4.0);
  });

  it("R5: enforces mandatory main-route parkour in Acts 2-3 across abilities/archetypes and rejects impossible 400px gaps", async () => {
    const sprites = await generateStickerSprites({
      idea: "паркур по башням и стенам",
      heroName: "Кот",
      enemyName: "Слайм",
      itemName: "Звезда",
      goalName: "Портал",
      bossName: "Босс",
      seed: 919,
    });

    const abilities = ["double_jump", "dash", "shoot"] as const;
    const difficulties = ["easy", "normal"] as const;

    for (const ability of abilities) {
      for (const difficulty of difficulties) {
        const bp = StickerPlatformerBlueprintSchema.parse({
          title: `Паркур ${ability}`,
          summary: "Тест обязательного паркура",
          victoryLine: "Победа!",
          heroName: "Кот",
          enemyName: "Слайм",
          itemName: "Звезда",
          goalName: "Портал",
          ability,
          difficulty,
          acts: [
            {
              title: "Акт 1",
              introLine: "Старт",
              archetype: "run",
              biome: "sky",
              twist: "classic",
              enemyCount: 2,
              itemCount: 6,
              hasBounce: true,
              hasMoving: true,
              hasCrumbling: true,
              hasSwitches: true,
              hasBreakables: true,
              hasChests: true,
              hasTraps: true,
            },
            {
              title: "Акт 2",
              introLine: "Обязательный паркур",
              archetype: "obby",
              biome: "castle",
              twist: "classic",
              enemyCount: 2,
              itemCount: 6,
              hasBounce: true,
              hasMoving: true,
              hasCrumbling: true,
              hasSwitches: true,
              hasBreakables: true,
              hasChests: true,
              hasTraps: true,
            },
            {
              title: "Акт 3",
              introLine: "Башня паркура",
              archetype: "tower",
              biome: "space",
              twist: "classic",
              enemyCount: 2,
              itemCount: 6,
              hasBounce: true,
              hasMoving: true,
              hasCrumbling: true,
              hasSwitches: true,
              hasBreakables: true,
              hasChests: true,
              hasTraps: true,
            },
          ],
        });

        const built = buildStickerPlatformer(bp, sprites, 1234);
        const { definition, report } = validateAndRepairStickerPlatformer(built);
        expect(report.ok).toBe(true);
        expect(report.repairedActs).toEqual([]);

        // Act 2 (obby) and Act 3 (tower) must have mandatory parkour elements without bypasses
        for (const actIdx of [1, 2] as const) {
          const act = definition.acts[actIdx]!;
          expect(act.platforms.some((p) => p.kind === "solid" && p.h >= 60 && p.w <= 130)).toBe(true);
          expect(act.platforms.some((p) => p.kind === "breakable")).toBe(true);
          expect(act.platforms.some((p) => p.kind === "boost")).toBe(true);
          expect(act.platforms.some((p) => p.kind === "bounce")).toBe(true);
          // No low1/low2 bypasses in dash_express_skyway or mid bypass in dive_superbounce_spire
          expect(act.platforms.some((p) => /-low1$|-low2$|-mid$/.test(p.id))).toBe(false);
        }
      }
    }

    // Negative check: validator must NOT accept an impossible 400px gap without boost/bounce/wall
    const baseDef = buildStickerPlatformer(
      buildOfflineStickerBlueprint({ freeIdea: "тест разрыва" }, 42),
      sprites,
      42
    );
    const impossibleAct = {
      ...baseDef.acts[0]!,
      updrafts: [],
      platforms: [
        { id: "imp-start", x: 0, y: 420, w: 180, h: 40, kind: "solid" as const },
        { id: "imp-goal", x: 580, y: 420, w: 240, h: 40, kind: "solid" as const },
      ],
      spawn: { x: 60, y: 360 },
      goal: { x: 700, y: 356 },
    };
    const impValidation = validateAndRepairStickerPlatformer({
      ...baseDef,
      ability: "shoot",
      acts: [impossibleAct],
    });
    expect(impValidation.report.repairedActs).toEqual([0]);
    expect(impValidation.report.ok).toBe(true);
  });

  it("R2/R5 Iteration 2: switch_bridge_gap and tower v4 tbr1 are unskippable under low_gravity without switches, and extreme 450/1650/200 repairs succeed with 0 stacked columns", async () => {
    const sprites = await generateStickerSprites({
      idea: "паркур с мостами в невесомости",
      heroName: "Кот",
      enemyName: "Слайм",
      itemName: "Звезда",
      goalName: "Портал",
      bossName: "Босс",
      seed: 42,
    });

    // 1. Find generated obby act containing switch_bridge_gap
    let swDef: ReturnType<typeof buildStickerPlatformer> | null = null;
    for (let seed = 1; seed < 50 && !swDef; seed += 1) {
      const bp = buildOfflineStickerBlueprint({ freeIdea: "паркур с мостами" }, seed);
      bp.ability = "dash";
      bp.speed = 280;
      bp.jumpPower = 580;
      bp.gravity = 1150;
      bp.acts[0]!.archetype = "obby";
      bp.acts[0]!.twist = "low_gravity";
      bp.acts[0]!.hasSwitches = true;
      const built = buildStickerPlatformer(bp, sprites, seed);
      if (built.acts[0]!.platforms.some((p) => p.kind === "bridge" && p.triggerId)) {
        swDef = built;
      }
    }
    expect(swDef).not.toBeNull();

    // 2. Build tower variant 4 (seed=13, act index 1) containing tbr1
    const bpTower = buildOfflineStickerBlueprint({ freeIdea: "башня в небе" }, 13);
    bpTower.ability = "dash";
    bpTower.speed = 280;
    bpTower.jumpPower = 580;
    bpTower.gravity = 1150;
    bpTower.acts[1]!.archetype = "tower";
    bpTower.acts[1]!.biome = "sky";
    bpTower.acts[1]!.twist = "low_gravity";
    bpTower.acts[1]!.hasSwitches = true;
    const builtTower = buildStickerPlatformer(bpTower, sprites, 13);
    const towerV4Act = builtTower.acts[1]!;
    expect(towerV4Act.platforms.some((p) => p.kind === "bridge" && p.triggerId)).toBe(true);

    for (const [defBase, targetAct] of [
      [swDef!, swDef!.acts[0]!],
      [builtTower, towerV4Act],
    ] as const) {
      for (const [speed, jumpPower, gravity] of [
        [265, 562, 1280],
        [280, 580, 1150],
        [300, 600, 1050],
        [315, 620, 840],
        [320, 640, 880],
        [340, 660, 780],
      ]) {
        for (const ability of ["dash", "double_jump", "shoot"] as const) {
          const withSwitches = validateAndRepairStickerPlatformer({
            ...defBase,
            ability,
            speed,
            jumpPower,
            gravity,
            acts: [targetAct],
          });
          expect(withSwitches.report.ok).toBe(true);
          expect(withSwitches.report.repairedActs).toEqual([]);

          const withoutSwitches = validateAndRepairStickerPlatformer({
            ...defBase,
            ability,
            speed,
            jumpPower,
            gravity,
            acts: [{ ...targetAct, switches: [] }],
          });
          expect(withoutSwitches.report.repairedActs).toEqual([0]);
        }
      }
    }

    // 3. Extreme 450/1650/200 repair seeds (405, 599, 890, 1084) succeed across run and obby
    for (const seed of [405, 599, 890, 1084]) {
      for (const arch of ["run", "obby"] as const) {
        const bp = buildOfflineStickerBlueprint({ freeIdea: "башня и паркур" }, seed);
        bp.jumpPower = 450;
        bp.gravity = 1650;
        bp.speed = 200;
        bp.acts[0]!.archetype = arch;
        bp.acts[1]!.archetype = arch;
        const built = buildStickerPlatformer(bp, sprites, seed);
        const { definition, report } = validateAndRepairStickerPlatformer(built);
        expect(report.ok, `failed extreme repair for ${arch} seed=${seed}`).toBe(true);
        expect(report.actReachable).toEqual([true, true, true]);
        for (const act of definition.acts) {
          expect(findVerticalBridgeColumns(act.platforms)).toEqual([]);
        }
      }
    }
  }, 15_000);

  it("R2/R5 Iteration 3: clamps upper LLM physics bounds in generateGame and reviseGame while keeping tower v4 and switch_bridge_gap valid", async () => {
    const db = createDbClient(":memory:");
    try {
      const validSvg =
        '<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="20" fill="#FF5A36" stroke="#111827" stroke-width="3"/></svg>';
      const bp = buildOfflineStickerBlueprint({ freeIdea: "башня и мосты в космосе" }, 13);
      bp.speed = 340;
      bp.jumpPower = 660;
      bp.gravity = 780;
      bp.acts[0]!.archetype = "obby";
      bp.acts[0]!.twist = "low_gravity";
      bp.acts[0]!.hasSwitches = true;
      bp.acts[1]!.archetype = "tower";
      bp.acts[1]!.biome = "sky";
      bp.acts[1]!.twist = "low_gravity";
      bp.acts[1]!.hasSwitches = true;

      const upperLlm = {
        isConfigured: () => true,
        config: { baseUrl: "http://mock", apiKey: "test", model: "mock", timeoutMs: 2000, maxRetries: 0, allowTestHeaders: false },
        chatJson: async (_msgs: unknown[], opts?: { maxTokens?: number }) => {
          if (opts?.maxTokens === 2200) {
            return {
              blueprint: bp,
              changeSummary: "Усилены скорость и прыжок",
            };
          }
          if (opts?.maxTokens === 2400) {
            return bp;
          }
          return {
            visualBrief: "Кот в невесомости",
            heroSvg: validSvg,
            enemySvg: validSvg,
            itemSvg: validSvg,
            goalSvg: validSvg,
          };
        },
      } as unknown as LlmClient;

      const generated = await generateGame({ freeIdea: "башня в невесомости" }, upperLlm, { db });
      const genSp = generated.stickerPlatformer!;
      expect(genSp.speed).toBeLessThanOrEqual(315);
      expect(genSp.jumpPower).toBeLessThanOrEqual(620);
      expect(genSp.gravity).toBeGreaterThanOrEqual(840);
      expect(generated.generationMeta?.autofixApplied).toBe(true);

      const revised = await reviseGame(generated, { instruction: "Сделай героя ещё быстрее" }, upperLlm, { db });
      const revSp = revised.definition.stickerPlatformer!;
      expect(revSp.speed).toBeLessThanOrEqual(315);
      expect(revSp.jumpPower).toBeLessThanOrEqual(620);
      expect(revSp.gravity).toBeGreaterThanOrEqual(840);
      for (const act of revSp.acts) {
        const gates = act.platforms.filter((p) => p.id.includes("-gate") || p.id.includes("-tgate"));
        for (const g of gates) {
          expect(g.y).toBeGreaterThanOrEqual(-38);
          expect(g.h).toBeLessThan(60);
        }
      }
    } finally {
      db.close();
    }
  });
});
