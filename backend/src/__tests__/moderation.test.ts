import { describe, expect, it } from "vitest";
import { SAMPLE_GAMES } from "@kids-game/shared";
import {
  createModerationService,
  normalizeText,
} from "../services/moderationService.js";

describe("moderationService (ФТ-6)", () => {
  const moderation = createModerationService();

  it("normalizes NFKC, case, ё->е, zero-width chars, and extra spaces", () => {
    expect(normalizeText("  Ёж\u200Bик   Бежит  ")).toBe("ежик бежит");
  });

  it("allows clean child-friendly text including tricky substrings and all 4 SAMPLE_GAMES", () => {
    const cleanTexts = [
      "Космический кот прыгает по звёздам и собирает кристаллы!",
      "Моя героиня спасает барсуков и изучает колебания волн.",
      "Углублять туннель и рисовать рисунки в волшебном лесу.",
      "Level 1: collect 15 coins before 2026 ends.",
      "Робот Бип 42 защищает космическую станцию от метеоритов.",
    ];

    for (const text of cleanTexts) {
      const res = moderation.moderateText(text, "idea");
      expect(res.ok, `Expected clean text to pass: ${text}`).toBe(true);
      expect(res.violations).toEqual([]);
    }

    for (const sample of SAMPLE_GAMES) {
      const res = moderation.moderateHtmlGame(sample);
      expect(res.ok, `Expected sample ${sample.title} to pass`).toBe(true);
      expect(res.violations).toEqual([]);
    }
  });

  it("allows clean CSS @media / @keyframes and numeric JS without false positives, while catching hidden contacts/links/profanity inside htmlCode", () => {
    const cleanCssGame = structuredClone(SAMPLE_GAMES[0]);
    cleanCssGame.htmlCode = cleanCssGame.htmlCode.replace(
      "</style>",
      "@keyframes bob { 0%{transform:translateY(0)} } @media (max-width:600px){ body{margin:0} }\n</style>"
    );
    cleanCssGame.htmlCode = cleanCssGame.htmlCode.replace(
      "const items = []",
      "const bigNumber = 100000; const items = []"
    );
    expect(moderation.moderateHtmlGame(cleanCssGame).ok).toBe(true);

    const unsafeGame = structuredClone(SAMPLE_GAMES[1]);
    unsafeGame.htmlCode = unsafeGame.htmlCode.replace(
      "Ой, кочка!",
      "Пиши в t.me/secret_chat или +7 999 123-45-67"
    );
    const res = moderation.moderateHtmlGame(unsafeGame);
    expect(res.ok).toBe(false);
    expect(
      res.violations.some((v) => v.type === "contact" && v.field === "htmlCode")
    ).toBe(true);
  });

  it("blocks phone numbers in multiple formats and 7+ digit sequences", () => {
    const phoneSamples = [
      "Позвони мне +7 (916) 123-45-67",
      "Мой номер 89991234567",
      "Пиши 8 921 555 00 11",
      "Код 1234567",
    ];

    for (const sample of phoneSamples) {
      const res = moderation.moderateText(sample, "goal");
      expect(res.ok).toBe(false);
      expect(res.violations.some((v) => v.type === "contact" && v.field === "goal")).toBe(
        true
      );
    }
  });

  it("blocks emails, @handles, and messenger links", () => {
    const contactSamples = [
      "Напиши на kid@example.com",
      "Ищи меня в t.me/cool_gamer",
      "Группа vk.com/secret_club",
      "Чат wa.me/79991234567",
      "Ник @super_kid_123 в телеге",
    ];

    for (const sample of contactSamples) {
      const res = moderation.moderateText(sample, "summary");
      expect(res.ok, `Expected contact to be blocked: ${sample}`).toBe(false);
      expect(res.violations.some((v) => v.type === "contact")).toBe(true);
    }
  });

  it("blocks HTTP/HTTPS URLs and domains", () => {
    const linkSamples = [
      "Заходи на https://example.com/free",
      "Сайт www.games-forkids.ru ждёт тебя",
      "Открывай portal.org прямо сейчас",
    ];

    for (const sample of linkSamples) {
      const res = moderation.moderateText(sample, "goal");
      expect(res.ok, `Expected link to be blocked: ${sample}`).toBe(false);
      expect(res.violations.some((v) => v.type === "link")).toBe(true);
    }
  });

  it("blocks RU/EN banned dictionary terms including homoglyphs and separator obfuscation", () => {
    const unsafeSamples = [
      "Здесь запрещённое слово блять",
      "Казино и ставки на спорт в космосе",
      "This is a fuck test",
      "Обыск с.у.к.а через точки",
      "Маскировка cука латиницей",
      "Разделённое б л я т ь",
      "Пиши f-u-c-k сюда",
      "Реклама наркотиков",
    ];

    for (const sample of unsafeSamples) {
      const res = moderation.moderateText(sample, "freeIdea");
      expect(res.ok, `Expected unsafe phrase to be blocked: ${sample}`).toBe(
        false
      );
      expect(res.violations.some((v) => v.type === "profanity")).toBe(true);
    }
  });

  it("deepModerateJson traverses nested objects and arrays and reports exact field paths", () => {
    const gamePayload = {
      title: "Космос Бип",
      hero: {
        name: "Робот @my_tg",
      },
      levels: [
        {
          hintText: "Заходи на https://bad-site.ru за призом!",
        },
      ],
    };

    const res = moderation.deepModerateJson(gamePayload);
    expect(res.ok).toBe(false);
    expect(res.violations).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          type: "contact",
          field: "hero.name",
        }),
        expect.objectContaining({
          type: "link",
          field: "levels[0].hintText",
        }),
      ])
    );
  });
});
