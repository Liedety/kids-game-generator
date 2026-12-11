import type { GameDefinition, ModerationViolation } from "@kids-game/shared";
import { LlmError } from "./llmClient.js";

const EMOJI_REGEX =
  /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2300}-\u{23FF}\u{2B00}-\u{2BFF}\u{FE0E}\u{FE0F}\u{200D}\u{20E3}]/gu;

export function stripEmojis(text: string): string {
  return text.replace(EMOJI_REGEX, "").replace(/[ \t]{2,}/g, " ").trim();
}

export function stripEmojisCode(code: string): string {
  return code.replace(EMOJI_REGEX, "");
}

const PRESERVED_KEYS = new Set([
  "themeId",
  "mode",
  "accentColor",
  "coverArt",
  "difficulty",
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
      } else if (key === "htmlCode" && typeof val === "string") {
        out[key] = stripEmojisCode(val);
      } else {
        out[key] = stripEmojisDeep(val);
      }
    }
    return out as T;
  }
  return value;
}

const INLINE_SCRIPT_REGEX = /<script(?:\s([^>]*))?>([\s\S]*?)<\/script>/gi;

const SECURITY_RULES: Array<{
  regex: RegExp;
  type: ModerationViolation["type"];
  reason: string;
}> = [
  {
    regex: /https?:\/\/[^\s"'<>)]+/i,
    type: "link",
    reason: "Внешние HTTP/HTTPS-ссылки в коде игры запрещены",
  },
  {
    regex: /wss?:\/\/[^\s"'<>)]+/i,
    type: "link",
    reason: "Внешние WebSocket-ссылки в коде игры запрещены",
  },
  {
    regex: /['"`]\/\/[a-z0-9.-]+/i,
    type: "link",
    reason: "Внешние CDN/протокол-относительные ссылки в игре запрещены",
  },
  {
    regex: /<(?:iframe|object|embed)\b/i,
    type: "invalid_schema",
    reason: "Вложенные iframe/object/embed внутри игры запрещены",
  },
  {
    regex: /<link[^>]+href=/i,
    type: "link",
    reason: "Подключение внешних стилей/ссылок через <link> запрещено",
  },
  {
    regex: /<script[^>]+src=/i,
    type: "link",
    reason: "Подключение внешних скриптов через <script src> запрещено",
  },
  {
    regex:
      /\bfetch\s*\(|\beval\s*\(|\bnew\s+Function\s*\(|\b(?:XMLHttpRequest|WebSocket|navigator\.sendBeacon|window\.open|window\.top|document\.cookie|localStorage|sessionStorage)\b/i,
    type: "invalid_schema",
    reason: "Запрещённый сетевой или небезопасный вызов API в коде игры",
  },
];

export function validateHtmlCodeSecurity(htmlCode: string): ModerationViolation[] {
  const violations: ModerationViolation[] = [];

  if (!/<canvas\b/i.test(htmlCode) && !/<svg\b/i.test(htmlCode)) {
    violations.push({
      type: "invalid_schema",
      field: "htmlCode",
      reason: "В игре должен быть элемент <canvas> или <svg>",
    });
  }

  let hasExecutableScript = false;
  INLINE_SCRIPT_REGEX.lastIndex = 0;
  for (const match of htmlCode.matchAll(INLINE_SCRIPT_REGEX)) {
    const attrs = match[1] ?? "";
    const body = (match[2] ?? "").trim();
    if (!/\bsrc\s*=/i.test(attrs) && body.length > 0) {
      hasExecutableScript = true;
    }
  }
  if (!hasExecutableScript) {
    violations.push({
      type: "invalid_schema",
      field: "htmlCode",
      reason: "В HTML5-игре должен быть непустой встроенный <script>",
    });
  }

  const seenReasons = new Set<string>();
  for (const rule of SECURITY_RULES) {
    if (rule.regex.test(htmlCode) && !seenReasons.has(rule.reason)) {
      seenReasons.add(rule.reason);
      violations.push({
        type: rule.type,
        field: "htmlCode",
        reason: rule.reason,
      });
    }
  }

  return violations;
}

export function validateHtmlCodeSyntax(htmlCode: string): string | null {
  let scriptCount = 0;
  INLINE_SCRIPT_REGEX.lastIndex = 0;

  for (const match of htmlCode.matchAll(INLINE_SCRIPT_REGEX)) {
    const attrs = match[1] ?? "";
    const body = (match[2] ?? "").trim();
    if (/\bsrc\s*=/i.test(attrs) || body.length === 0) {
      continue;
    }
    scriptCount += 1;
    try {
      new Function(body);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      return `Синтаксическая ошибка в JS-скрипте #${scriptCount}: ${msg}`;
    }
  }

  if (scriptCount === 0) {
    return "Отсутствует встроенный <script> с логикой игры";
  }

  return null;
}

function extractStringLiteralsFromJs(js: string): string[] {
  const results: string[] = [];
  let i = 0;
  const n = js.length;

  while (i < n) {
    const ch = js[i];
    if (ch === "/" && js[i + 1] === "/") {
      i += 2;
      while (i < n && js[i] !== "\n") i += 1;
      continue;
    }
    if (ch === "/" && js[i + 1] === "*") {
      i += 2;
      while (i < n && !(js[i] === "*" && js[i + 1] === "/")) i += 1;
      i += 2;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === "`") {
      const quote = ch;
      i += 1;
      let buf = "";
      while (i < n) {
        const c = js[i];
        if (c === "\\") {
          buf += js[i + 1] ?? "";
          i += 2;
          continue;
        }
        if (c === quote) {
          i += 1;
          break;
        }
        buf += c;
        i += 1;
      }
      const trimmed = buf.trim();
      if (trimmed.length >= 3 && !/^#[0-9a-fA-F]{3,8}$/.test(trimmed)) {
        results.push(trimmed);
      }
      continue;
    }
    i += 1;
  }

  return results;
}

export function extractModerationStringsFromHtml(htmlCode: string): string[] {
  const strings: string[] = [];

  INLINE_SCRIPT_REGEX.lastIndex = 0;
  for (const match of htmlCode.matchAll(INLINE_SCRIPT_REGEX)) {
    const body = match[2] ?? "";
    if (body.trim()) {
      strings.push(...extractStringLiteralsFromJs(body));
    }
  }

  const withoutStyleAndScript = htmlCode
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ");

  const textBetweenTags = withoutStyleAndScript
    .replace(/<[^>]+>/g, "\n")
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length >= 3);

  strings.push(...textBetweenTags);
  return strings;
}

export function validateAndSanitizeHtmlGame(
  definition: GameDefinition
): GameDefinition {
  const clean: GameDefinition = {
    ...definition,
    mode: "html5",
    title: stripEmojis(definition.title) || "Новая игра",
    summary: stripEmojis(definition.summary) || "Увлекательная мини-игра",
    genre: stripEmojis(definition.genre) || "Аркада",
    themeId: definition.themeId.trim() || "custom",
    controlsHint:
      stripEmojis(definition.controlsHint) ||
      "Управляй пальцем, мышкой или стрелками",
    htmlCode: stripEmojisCode(definition.htmlCode).trim(),
  };

  const securityViolations = validateHtmlCodeSecurity(clean.htmlCode);
  if (securityViolations.length > 0) {
    throw new LlmError(
      "LLM_SECURITY_VALIDATION",
      `Сгенерированный код не прошёл проверку безопасности: ${securityViolations
        .map((v) => v.reason)
        .join("; ")}`,
      true,
      502
    );
  }

  const syntaxError = validateHtmlCodeSyntax(clean.htmlCode);
  if (syntaxError) {
    throw new LlmError("LLM_HTML_SYNTAX_ERROR", syntaxError, true, 502);
  }

  return clean;
}
