const SVG_XMLNS = "http://www.w3.org/2000/svg";

interface CachedSvgEntry {
  img: HTMLImageElement;
  loaded: boolean;
  failed: boolean;
}

const svgImageCache = new Map<string, CachedSvgEntry>();

/**
 * Ensures an `<svg ...>` markup string includes `xmlns="http://www.w3.org/2000/svg"`,
 * which sanitizeStickerSvg strips on the backend so moderation never flags it as a URL.
 */
export function ensureSvgXmlns(rawSvg: string): string {
  const trimmed = rawSvg.trim();
  if (!trimmed.toLowerCase().startsWith("<svg")) {
    return trimmed;
  }
  if (/xmlns\s*=/i.test(trimmed)) {
    return trimmed;
  }
  return trimmed.replace(/^<svg\b/i, `<svg xmlns="${SVG_XMLNS}"`);
}

/**
 * Converts sanitized SVG markup into an encoded `data:image/svg+xml` URL safe for `<img>` and Canvas 2D.
 */
export function svgMarkupToDataUrl(rawSvg: string): string {
  const normalized = ensureSvgXmlns(rawSvg);
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(normalized)}`;
}

/**
 * Returns a cached `HTMLImageElement` ready to draw onto Canvas 2D, or `null` if still loading
 * or executing outside a browser DOM environment (e.g. Vitest Node runtime).
 */
const MAX_SVG_CACHE = 150;

export function getStickerImage(rawSvg: string): HTMLImageElement | null {
  if (!rawSvg || typeof Image === "undefined") {
    return null;
  }
  const existing = svgImageCache.get(rawSvg);
  if (existing) {
    // Refresh LRU order
    svgImageCache.delete(rawSvg);
    svgImageCache.set(rawSvg, existing);
    return existing.loaded && !existing.failed ? existing.img : null;
  }

  if (svgImageCache.size >= MAX_SVG_CACHE) {
    const oldestKey = svgImageCache.keys().next().value;
    if (oldestKey !== undefined) {
      svgImageCache.delete(oldestKey);
    }
  }

  const img = new Image();
  const entry: CachedSvgEntry = { img, loaded: false, failed: false };
  svgImageCache.set(rawSvg, entry);

  img.onload = () => {
    entry.loaded = true;
  };
  img.onerror = () => {
    entry.failed = true;
  };
  img.src = svgMarkupToDataUrl(rawSvg);

  return entry.loaded && !entry.failed ? entry.img : null;
}
