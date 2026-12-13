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
  SAMPLE_GAMES,
  sanitizeStickerSvg,
  STICKER_HERO_SVGS,
  StickerPlatformerBlueprintSchema,
} from "@kids-game/shared";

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
});
