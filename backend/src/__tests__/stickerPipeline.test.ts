import { describe, expect, it } from "vitest";
import { createDbClient } from "../db/client.js";
import { seedSampleGames } from "../db/seed.js";
import { loadTrendCharacters, findMatchingTrend, findAllMatchingTrends } from "../services/trendsLoader.js";
import { generateStickerSprites } from "../services/svgSpriteGenerator.js";
import { buildStickerPlatformer } from "../services/stickerPlatformerBuilder.js";
import { validateAndRepairStickerPlatformer } from "../services/stickerPlatformerValidator.js";
import { buildOfflineStickerBlueprint } from "../services/gameGenerator.js";
import { reviseGame } from "../services/gameReviser.js";
import { createModerationService } from "../services/moderationService.js";
import { LlmClient } from "../services/llmClient.js";
import {
  composeStickerFromRecipe,
  inferStickerRecipeFromText,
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
});
