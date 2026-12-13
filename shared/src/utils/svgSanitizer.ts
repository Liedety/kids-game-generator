import { hasEmoji } from "./emoji.js";

const ALLOWED_TAGS = new Set([
  "svg",
  "g",
  "path",
  "rect",
  "circle",
  "ellipse",
  "polygon",
  "polyline",
  "line",
]);

const GRAPHIC_PRIMITIVE_TAGS = new Set([
  "path",
  "rect",
  "circle",
  "ellipse",
  "polygon",
  "polyline",
  "line",
]);

const ALLOWED_ATTRS = new Set([
  "viewbox",
  "width",
  "height",
  "d",
  "x",
  "y",
  "rx",
  "ry",
  "cx",
  "cy",
  "r",
  "points",
  "x1",
  "y1",
  "x2",
  "y2",
  "fill",
  "stroke",
  "stroke-width",
  "stroke-linecap",
  "stroke-linejoin",
  "opacity",
  "transform",
]);

const FORBIDDEN_PATTERNS: RegExp[] = [
  /<\s*script\b/i,
  /<\s*foreignobject\b/i,
  /<\s*image\b/i,
  /<\s*text\b/i,
  /<\s*tspan\b/i,
  /<\s*style\b/i,
  /<\s*iframe\b/i,
  /<\s*object\b/i,
  /<\s*embed\b/i,
  /<\s*a\b/i,
  /\bon[a-z]+\s*=/i,
  /\b(?:xlink:)?href\s*=/i,
  /javascript\s*:/i,
  /data\s*:/i,
  /https?:\/\//i,
  /url\s*\(/i,
];

const SAFE_TRANSFORM_REGEX =
  /^(?:\s*(?:translate|rotate|scale)\s*\(\s*[-+0-9.,\s]+\s*\)\s*)+$/i;

const SAFE_COLOR_REGEX =
  /^(?:none|currentcolor|transparent|#[0-9a-fA-F]{3,8}|rgb\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*\))$/i;

const SAFE_NUMBER_OR_PCT_REGEX = /^[-+]?\d+(?:\.\d+)?%?$/;
const SAFE_PATH_D_REGEX = /^[MmLlHhVvCcSsQqTtAaZz0-9.,\s+-]+$/;
const SAFE_POINTS_REGEX = /^[0-9.,\s+-]+$/;

export type SvgSanitizeResult =
  | { ok: true; svg: string }
  | { ok: false; reason: string };

function isSafeAttributeValue(attrName: string, value: string): boolean {
  const trimmed = value.trim();
  if (trimmed.length === 0 || trimmed.length > 1500) {
    return false;
  }
  if (/url\s*\(|javascript:|data:|https?:\/\//i.test(trimmed)) {
    return false;
  }
  switch (attrName) {
    case "viewbox":
      return /^0\s+0\s+\d+(?:\.\d+)?\s+\d+(?:\.\d+)?$/.test(trimmed);
    case "width":
    case "height":
      return SAFE_NUMBER_OR_PCT_REGEX.test(trimmed);
    case "d":
      return SAFE_PATH_D_REGEX.test(trimmed);
    case "points":
      return SAFE_POINTS_REGEX.test(trimmed);
    case "fill":
    case "stroke":
      return SAFE_COLOR_REGEX.test(trimmed);
    case "stroke-linecap":
      return /^(?:butt|round|square)$/i.test(trimmed);
    case "stroke-linejoin":
      return /^(?:miter|round|bevel)$/i.test(trimmed);
    case "transform":
      return SAFE_TRANSFORM_REGEX.test(trimmed);
    case "opacity": {
      const n = Number(trimmed);
      return Number.isFinite(n) && n >= 0 && n <= 1;
    }
    default:
      return /^[-+]?\d+(?:\.\d+)?$/.test(trimmed);
  }
}

function parseAttributes(
  attrChunk: string,
  tagName: string
): { ok: true; attrs: Array<[string, string]> } | { ok: false; reason: string } {
  const attrs: Array<[string, string]> = [];
  const attrRegex = /([a-zA-Z_:][a-zA-Z0-9_.:-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = attrRegex.exec(attrChunk)) !== null) {
    const gap = attrChunk.slice(lastIndex, match.index).trim();
    if (gap.length > 0) {
      return { ok: false, reason: `Некорректные атрибуты в теге <${tagName}>` };
    }
    lastIndex = attrRegex.lastIndex;

    const rawName = match[1].toLowerCase();
    const val = match[2] ?? match[3] ?? "";

    // Ignore harmless xmlns on root <svg> and normalize later
    if (tagName === "svg" && rawName === "xmlns") {
      continue;
    }
    if (!ALLOWED_ATTRS.has(rawName)) {
      return { ok: false, reason: `Запрещённый атрибут ${rawName}` };
    }
    if (rawName === "viewbox" && tagName !== "svg") {
      return { ok: false, reason: "viewBox допустим только на корневом <svg>" };
    }
    if (!isSafeAttributeValue(rawName, val)) {
      return { ok: false, reason: `Небезопасное значение атрибута ${rawName}` };
    }
    attrs.push([rawName === "viewbox" ? "viewBox" : rawName, val.trim()]);
  }

  const tail = attrChunk.slice(lastIndex).trim();
  if (tail.length > 0) {
    return { ok: false, reason: `Неразобранный атрибут в <${tagName}>` };
  }

  return { ok: true, attrs };
}

/**
 * Validates and normalizes a cartoon sticker SVG string using a strict tag/attribute whitelist.
 * Rejects scripts, external links, text nodes, styles, event handlers, and Unicode emojis.
 */
export function sanitizeStickerSvg(rawSvg: string): SvgSanitizeResult {
  if (typeof rawSvg !== "string") {
    return { ok: false, reason: "SVG должен быть строкой" };
  }
  const trimmed = rawSvg.trim();
  if (trimmed.length === 0 || trimmed.length > 8000) {
    return { ok: false, reason: "Некорректный размер SVG" };
  }
  if (hasEmoji(trimmed)) {
    return { ok: false, reason: "Эмодзи запрещены внутри SVG" };
  }

  // Strip optional XML declaration / comments check
  if (/<!--|<!\[CDATA\[|<\?xml/i.test(trimmed)) {
    return { ok: false, reason: "Комментарии и XML-заголовки в SVG запрещены" };
  }

  const normalizedInput = trimmed.replace(
    /^(<svg\b[^>]*?)\s+xmlns\s*=\s*(?:"https?:\/\/www\.w3\.org\/2000\/svg"|'https?:\/\/www\.w3\.org\/2000\/svg')/i,
    "$1"
  );

  for (const pattern of FORBIDDEN_PATTERNS) {
    if (pattern.test(normalizedInput)) {
      return { ok: false, reason: "Обнаружен запрещённый элемент или ссылка в SVG" };
    }
  }

  const openIdx = normalizedInput.indexOf("<svg");
  const closeIdx = normalizedInput.lastIndexOf("</svg>");
  if (openIdx !== 0 || closeIdx === -1 || closeIdx + 6 !== normalizedInput.length) {
    return { ok: false, reason: "SVG должен начинаться с <svg и заканчиваться </svg>" };
  }

  // Ensure there is no stray text outside tags
  const textBetweenTags = normalizedInput.replace(/<[^>]*>/g, "").trim();
  if (textBetweenTags.length > 0) {
    return { ok: false, reason: "Текстовые узлы внутри SVG запрещены" };
  }

  const tagRegex = /<\s*(\/?)\s*([a-zA-Z][a-zA-Z0-9-]*)\b([^>]*?)(\/?)\s*>/g;
  const stack: string[] = [];
  const rebuiltParts: string[] = [];
  let primitiveCount = 0;
  let seenRoot = false;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = tagRegex.exec(normalizedInput)) !== null) {
    const gap = normalizedInput.slice(lastIndex, match.index).trim();
    if (gap.length > 0) {
      return { ok: false, reason: "Запрещённый текст между тегами SVG" };
    }
    lastIndex = tagRegex.lastIndex;

    const isClosing = match[1] === "/";
    const tagName = match[2].toLowerCase();
    const attrChunk = match[3] ?? "";
    const selfClosing = match[4] === "/";

    if (!ALLOWED_TAGS.has(tagName)) {
      return { ok: false, reason: `Запрещённый тег <${tagName}>` };
    }

    if (isClosing) {
      if (attrChunk.trim().length > 0 || selfClosing) {
        return { ok: false, reason: `Некорректный закрывающий тег </${tagName}>` };
      }
      const popped = stack.pop();
      if (popped !== tagName) {
        return { ok: false, reason: "Нарушена вложенность тегов SVG" };
      }
      rebuiltParts.push(`</${tagName}>`);
      continue;
    }

    const parsedAttrs = parseAttributes(attrChunk, tagName);
    if (!parsedAttrs.ok) {
      return parsedAttrs;
    }

    if (tagName === "svg") {
      if (seenRoot || stack.length > 0 || selfClosing) {
        return { ok: false, reason: "Допускается ровно один корневой <svg>" };
      }
      seenRoot = true;
      stack.push("svg");
      rebuiltParts.push('<svg viewBox="0 0 64 64">');
      continue;
    }

    if (!seenRoot || stack.length === 0) {
      return { ok: false, reason: "Элементы должны находиться внутри <svg>" };
    }

    if (GRAPHIC_PRIMITIVE_TAGS.has(tagName)) {
      primitiveCount += 1;
    }

    const attrStr = parsedAttrs.attrs
      .map(([k, v]) => `${k}="${v}"`)
      .join(" ");
    const openTag = attrStr ? `<${tagName} ${attrStr}` : `<${tagName}`;
    if (selfClosing) {
      rebuiltParts.push(`${openTag}/>`);
    } else {
      stack.push(tagName);
      rebuiltParts.push(`${openTag}>`);
    }
  }

  if (lastIndex !== normalizedInput.length || stack.length !== 0 || !seenRoot) {
    return { ok: false, reason: "Незавершённая разметка SVG" };
  }

  if (primitiveCount < 2) {
    return { ok: false, reason: "Стикер SVG должен содержать минимум 2 графических примитива" };
  }

  return { ok: true, svg: rebuiltParts.join("") };
}
