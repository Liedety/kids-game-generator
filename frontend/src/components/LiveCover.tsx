import { useEffect, useMemo, useRef } from "react";
import {
  ENEMY_SPRITES,
  getGameLevels,
  ITEM_SPRITES,
  type CatalogCover,
  type GameDefinition,
  type HeroSpriteId,
} from "@kids-game/shared";

const VALID_ENEMY_SPRITES = new Set<string>(ENEMY_SPRITES);
const VALID_ITEM_SPRITES = new Set<string>(ITEM_SPRITES);
import { shadeHex } from "../engine/paletteShade.ts";
import { svgMarkupToDataUrl } from "../engine/stickerEngine/svgCache.ts";
import {
  drawPixelSprite,
  drawPixelSprite16Bit,
  ENEMY_MATRICES,
  GOAL_MATRICES,
  HERO_MATRICES,
  ITEM_MATRICES,
} from "../engine/pixelSprites.ts";

/* ------------------------------------------------------------------ */
/* Shared low-cost ticker: one requestAnimationFrame for all covers    */
/* ------------------------------------------------------------------ */

type TickFn = (t: number) => void;
const subscribers = new Set<TickFn>();
let rafId = 0;

function tickLoop(t: number) {
  subscribers.forEach((fn) => fn(t));
  rafId = subscribers.size > 0 ? window.requestAnimationFrame(tickLoop) : 0;
}

function subscribeTick(fn: TickFn): () => void {
  subscribers.add(fn);
  if (!rafId) rafId = window.requestAnimationFrame(tickLoop);
  return () => {
    subscribers.delete(fn);
  };
}

function reducedMotion(): boolean {
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}

/* ------------------------------------------------------------------ */
/* Scene painter                                                       */
/* ------------------------------------------------------------------ */

function tile(ctx: CanvasRenderingContext2D, x: number, y: number, count: number, color: string) {
  const line = shadeHex(color, -0.32);
  const light = shadeHex(color, 0.28);
  for (let i = 0; i < count; i += 1) {
    const tx = x + i * 6;
    ctx.fillStyle = color;
    ctx.fillRect(tx, y, 6, 4);
    ctx.fillStyle = light;
    ctx.fillRect(tx, y, 5, 1);
    ctx.fillStyle = line;
    ctx.fillRect(tx + 5, y, 1, 4);
    ctx.fillRect(tx, y + 3, 6, 1);
  }
}

function paintBackdrop(
  ctx: CanvasRenderingContext2D,
  cover: CatalogCover,
  W: number,
  H: number,
  gy: number,
  t: number
) {
  const sky = cover.palette.sky;
  const far = shadeHex(sky, -0.16);
  const near = shadeHex(sky, -0.3);
  const glow = shadeHex(sky, 0.5);
  const accent = cover.palette.accent;

  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);

  const cloud = (x: number, y: number, w: number) => {
    ctx.fillStyle = glow;
    ctx.fillRect(Math.round(x), y, w, 3);
    ctx.fillRect(Math.round(x) + 3, y - 2, Math.max(4, w - 8), 2);
  };
  const wrap = (v: number, span: number) => ((v % span) + span) % span;

  switch (cover.biome) {
    case "space": {
      for (let i = 0; i < 16; i += 1) {
        const sx = (i * 37 + 11) % W;
        const sy = (i * 23 + 5) % (gy - 6);
        const on = Math.floor(t / 400 + i) % 5 !== 0;
        ctx.fillStyle = on ? "#F2EFE6" : far;
        ctx.fillRect(sx, sy, 1, 1);
      }
      const r = Math.max(5, Math.round(H * 0.12));
      const cx = Math.round(W * 0.78);
      const cy = Math.round(H * 0.24);
      ctx.fillStyle = shadeHex(accent, -0.2);
      for (let dy = -r; dy <= r; dy += 1) {
        const half = Math.round(Math.sqrt(r * r - dy * dy));
        ctx.fillRect(cx - half, cy + dy, half * 2, 1);
      }
      ctx.fillStyle = shadeHex(accent, 0.25);
      ctx.fillRect(cx - r + 2, cy - 1, r * 2 - 4, 1);
      break;
    }
    case "lava": {
      const vx = Math.round(W * 0.66);
      ctx.fillStyle = far;
      for (let k = 0; k < 18; k += 1) ctx.fillRect(vx - k * 2, gy - 18 + k, 4 + k * 4, 1);
      ctx.fillStyle = cover.palette.hazard;
      ctx.fillRect(vx - 1, gy - 19, 6, 2);
      ctx.fillStyle = accent;
      for (let i = 0; i < 8; i += 1) {
        const ex = (i * 19 + 7) % W;
        const ey = gy - 4 - wrap(t * 0.012 * (4 + i) + i * 13, gy - 6);
        ctx.fillRect(Math.round(ex), Math.round(ey), 1, 1);
      }
      break;
    }
    case "snow": {
      ctx.fillStyle = far;
      for (let x = 0; x < W; x += 9) {
        const h = 6 + ((x * 7) % 10);
        ctx.fillRect(x, gy - h, 9, h);
        ctx.fillStyle = "#F2F6F7";
        ctx.fillRect(x, gy - h, 9, 2);
        ctx.fillStyle = far;
      }
      ctx.fillStyle = "#F2F6F7";
      for (let i = 0; i < 12; i += 1) {
        const fx = wrap((i * 29 + 3) + Math.sin(t / 900 + i) * 3, W);
        const fy = wrap(t * 0.01 * (3 + (i % 3)) + i * 17, gy);
        ctx.fillRect(Math.round(fx), Math.round(fy), 1, 1);
      }
      break;
    }
    case "castle": {
      ctx.fillStyle = far;
      for (let x = 2; x < W; x += 26) {
        const h = 16 + ((x * 3) % 8);
        ctx.fillRect(x, gy - h, 12, h);
        for (let b = 0; b < 3; b += 1) ctx.fillRect(x + b * 5, gy - h - 2, 2, 2);
        ctx.fillStyle = accent;
        if (Math.floor(t / 600 + x) % 4 !== 0) ctx.fillRect(x + 5, gy - h + 5, 2, 3);
        ctx.fillStyle = far;
      }
      break;
    }
    case "desert": {
      ctx.fillStyle = shadeHex(accent, 0.2);
      ctx.fillRect(Math.round(W * 0.76), Math.round(H * 0.12), 7, 7);
      ctx.fillStyle = far;
      for (let x = 0; x < W; x += 4) {
        const h = Math.round(6 + Math.sin(x / 11) * 4);
        ctx.fillRect(x, gy - h, 4, h);
      }
      ctx.fillStyle = shadeHex(cover.palette.ground, -0.25);
      for (let x = 8; x < W; x += 34) {
        ctx.fillRect(x + 2, gy - 12, 2, 12);
        ctx.fillRect(x, gy - 9, 2, 4);
        ctx.fillRect(x + 4, gy - 10, 2, 4);
      }
      break;
    }
    case "underwater": {
      ctx.fillStyle = far;
      for (let x = 0; x < W; x += 10) {
        const h = 5 + ((x * 5) % 9);
        ctx.fillRect(x, gy - h, 10, h);
      }
      ctx.fillStyle = near;
      for (let x = 6; x < W; x += 17) {
        for (let k = 0; k < 4; k += 1) {
          const sway = Math.round(Math.sin(t / 500 + x + k) * 1);
          ctx.fillRect(x + sway + (k % 2), gy - 4 - k * 4, 2, 4);
        }
      }
      ctx.fillStyle = glow;
      for (let i = 0; i < 7; i += 1) {
        const bx = (i * 23 + 9) % W;
        const by = gy - 4 - wrap(t * 0.014 * (3 + (i % 4)) + i * 11, gy - 4);
        ctx.fillRect(Math.round(bx), Math.round(by), 2, 2);
      }
      break;
    }
    case "sky": {
      cloud(wrap(W - t * 0.006, W + 30) - 20, Math.round(H * 0.18), 18);
      cloud(wrap(W * 0.4 - t * 0.004, W + 30) - 20, Math.round(H * 0.36), 24);
      ctx.fillStyle = near;
      ctx.fillRect(Math.round(W * 0.7), gy - 14, 16, 3);
      ctx.fillRect(Math.round(W * 0.72), gy - 11, 12, 2);
      break;
    }
    default: {
      cloud(wrap(W * 0.15 - t * 0.004, W + 30) - 20, Math.round(H * 0.14), 16);
      cloud(wrap(W * 0.65 - t * 0.003, W + 30) - 20, Math.round(H * 0.1), 20);
      ctx.fillStyle = far;
      for (let x = 0; x < W; x += 8) {
        const h = 7 + ((x * 7) % 10);
        ctx.fillRect(x, gy - h, 8, h);
      }
      ctx.fillStyle = near;
      for (let x = 4; x < W; x += 21) {
        ctx.fillRect(x, gy - 13, 6, 8);
        ctx.fillRect(x + 2, gy - 5, 2, 5);
      }
    }
  }
}

function paintScene(
  ctx: CanvasRenderingContext2D,
  cover: CatalogCover,
  heroSprite: HeroSpriteId,
  W: number,
  H: number,
  t: number
) {
  ctx.imageSmoothingEnabled = false;
  const p = cover.palette;
  const gy = H - Math.round(H * 0.2);

  paintBackdrop(ctx, cover, W, H, gy, t);

  // Ground
  ctx.fillStyle = p.ground;
  ctx.fillRect(0, gy, W, H - gy);
  ctx.fillStyle = shadeHex(p.ground, 0.25);
  ctx.fillRect(0, gy, W, 2);
  ctx.fillStyle = shadeHex(p.ground, -0.2);
  for (let x = 2; x < W; x += 5) {
    for (let y = gy + 4; y < H; y += 4) {
      if (((x + y) / 3) % 3 < 1) ctx.fillRect(x, y, 1, 1);
    }
  }
  if (cover.biome === "lava") {
    const lx = Math.round(W * 0.44);
    const lw = Math.round(W * 0.14);
    ctx.fillStyle = p.hazard;
    ctx.fillRect(lx, gy, lw, H - gy);
    ctx.fillStyle = shadeHex(p.hazard, 0.35);
    for (let i = 0; i < lw; i += 3) {
      if (Math.floor(t / 200 + i) % 3 === 0) ctx.fillRect(lx + i, gy, 2, 1);
    }
  }

  // Platforms
  const leftX = Math.round(W * 0.1);
  const leftY = gy - Math.round(H * 0.24);
  const leftTiles = Math.max(3, Math.round(W / 26));
  tile(ctx, leftX, leftY, leftTiles, p.platform);
  const rightX = Math.round(W * 0.56);
  const rightY = gy - Math.round(H * 0.44);
  tile(ctx, rightX, rightY, 3, p.platform);

  // Collectibles bobbing above the high platform
  const itemMatrix = ITEM_MATRICES[cover.itemSprite] ?? ITEM_MATRICES.coin;
  for (let i = 0; i < 2; i += 1) {
    const bob = Math.round(Math.sin(t / 260 + i * 1.7) * 1.5);
    drawPixelSprite(ctx, itemMatrix, rightX + 1 + i * 9, rightY - 10 + bob, p.accent, "#FFF4C2", false, 1);
  }

  // Goal on the ground at the right
  const goalMatrix = GOAL_MATRICES[cover.goalSprite] ?? GOAL_MATRICES.flag;
  drawPixelSprite(ctx, goalMatrix, W - 11, gy - goalMatrix.length + 1, p.accent, "#FFFFFF", false, 1);

  const walkFrame: 0 | 1 = Math.floor(t / 160) % 2 === 0 ? 0 : 1;

  // Enemy patrol / flight
  if (cover.enemySprite) {
    const em = ENEMY_MATRICES[cover.enemySprite] ?? ENEMY_MATRICES.slime;
    const span = Math.round(W * 0.16);
    const phase = Math.sin(t / 900);
    const ex = Math.round(W * 0.62 + phase * span) - 6;
    const ey = cover.enemyFlies
      ? Math.round(H * 0.18 + Math.sin(t / 240) * 2)
      : gy - 12;
    drawPixelSprite16Bit(ctx, em, ex, ey, {
      primary: p.hazard,
      primaryLight: shadeHex(p.hazard, 0.25),
      primaryDark: shadeHex(p.hazard, -0.3),
      accent: p.accent,
      flipX: Math.cos(t / 900) < 0,
      scale: 1,
      walkFrame,
    });
  }

  // Hero: walks along the left platform with a hop in the middle of each lap
  const heroMatrix = HERO_MATRICES[heroSprite] ?? HERO_MATRICES.cat;
  const lap = 4200;
  const phase = (t % lap) / lap;
  const travel = Math.max(6, leftTiles * 6 - 14);
  let hx = 0;
  let facingLeft = false;
  if (phase < 0.45) {
    hx = (phase / 0.45) * travel;
  } else if (phase < 0.5) {
    hx = travel;
  } else if (phase < 0.95) {
    hx = travel - ((phase - 0.5) / 0.45) * travel;
    facingLeft = true;
  } else {
    hx = 0;
  }
  const hopPhase = (t % 1400) / 1400;
  const hop = hopPhase > 0.7 ? Math.round(Math.sin(((hopPhase - 0.7) / 0.3) * Math.PI) * 7) : 0;
  drawPixelSprite16Bit(ctx, heroMatrix, leftX + 1 + Math.round(hx), leftY - 12 - hop, {
    primary: cover.heroColor,
    primaryLight: shadeHex(cover.heroColor, 0.25),
    primaryDark: shadeHex(cover.heroColor, -0.3),
    accent: p.accent,
    flipX: facingLeft,
    scale: 1,
    walkFrame: hop > 0 ? 0 : walkFrame,
    airborne: hop > 0 ? "jump" : "none",
  });
}

/* ------------------------------------------------------------------ */
/* Component                                                           */
/* ------------------------------------------------------------------ */

export interface LiveCoverProps {
  cover: CatalogCover;
  heroSprite: HeroSpriteId;
  width: number;
  height: number;
  title: string;
  className?: string;
}

/** Builds a CatalogCover snapshot from a full GameDefinition for LiveCover rendering. */
export function definitionToCatalogCover(definition: GameDefinition): CatalogCover {
  if (definition.stickerPlatformer && definition.mode === "platformer") {
    const sp = definition.stickerPlatformer;
    const act0 = sp.acts[0];
    return {
      biome: (act0?.biome as CatalogCover["biome"]) ?? "sky",
      heroColor: definition.hero.color,
      palette: definition.palette,
      enemySprite: "slime",
      enemyFlies: false,
      itemSprite: "star",
      goalSprite: "portal",
      levelsCount: sp.acts.length,
      stickerCover: {
        heroSvg: sp.sprites.heroSvg,
        enemySvg: sp.sprites.enemySvg,
        itemSvg: sp.sprites.itemSvg,
        goalSvg: sp.sprites.goalSvg,
        skyTop: act0?.skyTop ?? "#7DD3FC",
        skyBottom: act0?.skyBottom ?? "#E0F2FE",
        groundTop: act0?.groundTop ?? "#22C55E",
        platColor: act0?.platColor ?? "#F59E0B",
      },
    };
  }
  if (definition.mode === "shooter") {
    return {
      biome: definition.shooter?.biome ?? "space",
      heroColor: definition.hero.color,
      palette: definition.palette,
      enemySprite:
        definition.shooter?.waves[0]?.enemySprite ??
        definition.shooter?.boss.sprite ??
        "ufo",
      enemyFlies: true,
      itemSprite: "star",
      goalSprite: "rocket",
      levelsCount: definition.shooter?.waves.length ?? 5,
    };
  }
  if (definition.mode === "puzzle") {
    const firstRoom = definition.puzzle?.rooms[0];
    return {
      biome: firstRoom?.biome ?? "castle",
      heroColor: definition.hero.color,
      palette: firstRoom?.palette ?? definition.palette,
      enemySprite: null,
      enemyFlies: false,
      itemSprite: "key",
      goalSprite: "portal",
      levelsCount: definition.puzzle?.rooms.length ?? 4,
    };
  }
  if (definition.mode === "free") {
    const firstStage = definition.free?.stages[0];
    const firstEnemy = firstStage?.instances.find(
      (i) => i.role === "enemy" && VALID_ENEMY_SPRITES.has(i.sprite)
    );
    const firstItem = firstStage?.instances.find(
      (i) => i.role === "item" && VALID_ITEM_SPRITES.has(i.sprite)
    );
    return {
      biome: firstStage?.biome ?? "forest",
      heroColor: definition.hero.color,
      palette: firstStage?.palette ?? definition.palette,
      enemySprite: (firstEnemy?.sprite as CatalogCover["enemySprite"]) ?? null,
      enemyFlies: false,
      itemSprite: (firstItem?.sprite as CatalogCover["itemSprite"]) ?? "star",
      goalSprite: "portal",
      levelsCount: definition.free?.stages.length ?? 3,
    };
  }
  const levels = getGameLevels(definition);
  const first = levels[0] ?? definition.level;
  const firstEnemy = first?.enemies?.[0];
  return {
    biome: first?.biome ?? "forest",
    heroColor: definition.hero.color,
    palette: first?.palette ?? definition.palette,
    enemySprite: firstEnemy?.sprite ?? first?.boss?.sprite ?? null,
    enemyFlies: firstEnemy?.behavior === "flyer",
    itemSprite: first?.itemSprite ?? "coin",
    goalSprite: first?.goal?.sprite ?? "flag",
    levelsCount: levels.length || 1,
  };
}

type StickerCoverScene = "leap" | "tower" | "duel" | "sprint" | "island" | "night";

const STICKER_COVER_SCENES: readonly StickerCoverScene[] = [
  "leap",
  "tower",
  "duel",
  "sprint",
  "island",
  "night",
];

function hashCoverSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function BiomeCoverScenery({
  biome,
  accent,
  groundTop,
  scene,
}: {
  biome: string;
  accent: string;
  groundTop: string;
  scene: StickerCoverScene;
}) {
  const b = biome.toLowerCase();
  const isSpace = b.includes("space") || b.includes("cosmo") || b.includes("galaxy");
  const isLava = b.includes("lava") || b.includes("volcano") || b.includes("fire");
  const isSnow = b.includes("snow") || b.includes("ice") || b.includes("winter");
  const isForest = b.includes("forest") || b.includes("jungle") || b.includes("wood");
  const isCandy = b.includes("candy") || b.includes("sweet") || b.includes("donut");
  const isDesert = b.includes("desert") || b.includes("pirate") || b.includes("ocean") || b.includes("beach");
  const isUrban = b.includes("castle") || b.includes("city") || b.includes("neon") || b.includes("cyber");

  return (
    <svg
      className="studio-cover-scenery"
      viewBox="0 0 320 180"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      {isSpace && (
        <>
          <circle cx="34" cy="26" r="1.8" fill="#F8FAFC" opacity="0.8" />
          <circle cx="88" cy="18" r="1.4" fill="#F8FAFC" opacity="0.65" />
          <circle cx="146" cy="34" r="2" fill="#FDE68A" opacity="0.85" />
          <circle cx="206" cy="22" r="1.5" fill="#F8FAFC" opacity="0.7" />
          <circle cx="286" cy="48" r="1.7" fill="#F8FAFC" opacity="0.75" />
          <circle cx="256" cy="38" r="17" fill={accent} opacity="0.32" />
          <ellipse
            cx="256"
            cy="38"
            rx="27"
            ry="6"
            fill="none"
            stroke="#F8FAFC"
            strokeWidth="2.5"
            opacity="0.45"
            transform="rotate(-14 256 38)"
          />
        </>
      )}

      {isLava && (
        <>
          <polygon points="150,145 215,62 285,145" fill="#3B1D2A" opacity="0.55" />
          <polygon points="203,77 215,62 228,77 219,83 211,81" fill="#F97316" opacity="0.85" />
          <polygon points="10,145 62,88 118,145" fill="#2A1622" opacity="0.45" />
          <circle cx="204" cy="48" r="2.2" fill="#FACC15" opacity="0.85" />
          <circle cx="222" cy="38" r="1.8" fill="#FB923C" opacity="0.8" />
          <circle cx="212" cy="26" r="1.5" fill="#FDE047" opacity="0.75" />
        </>
      )}

      {isSnow && (
        <>
          <polygon points="-10,145 55,66 125,145" fill="#94A3B8" opacity="0.32" />
          <polygon points="38,87 55,66 72,87 63,92 48,90" fill="#FFFFFF" opacity="0.75" />
          <polygon points="168,145 242,58 320,145" fill="#64748B" opacity="0.28" />
          <polygon points="220,84 242,58 265,84 253,90 233,88" fill="#FFFFFF" opacity="0.8" />
          <circle cx="72" cy="34" r="2.2" fill="#FFFFFF" opacity="0.75" />
          <circle cx="145" cy="24" r="1.8" fill="#FFFFFF" opacity="0.65" />
          <circle cx="282" cy="30" r="2" fill="#FFFFFF" opacity="0.7" />
        </>
      )}

      {isForest && (
        <>
          <ellipse cx="75" cy="144" rx="95" ry="30" fill={groundTop} opacity="0.34" />
          <ellipse cx="255" cy="146" rx="100" ry="34" fill={groundTop} opacity="0.28" />
          <polygon points="38,140 54,88 70,140" fill="#14532D" opacity="0.45" />
          <polygon points="258,140 278,78 298,140" fill="#14532D" opacity="0.48" />
          <polygon points="282,140 298,94 314,140" fill="#166534" opacity="0.42" />
        </>
      )}

      {isCandy && (
        <>
          <ellipse cx="64" cy="146" rx="88" ry="28" fill="#F472B6" opacity="0.26" />
          <ellipse cx="244" cy="146" rx="96" ry="32" fill="#F9A8D4" opacity="0.34" />
          <line x1="274" y1="88" x2="274" y2="142" stroke="#FFFFFF" strokeWidth="4" opacity="0.75" />
          <circle cx="274" cy="80" r="14" fill="#FB7185" opacity="0.68" />
          <circle cx="274" cy="80" r="7" fill="#FEF08A" opacity="0.8" />
          <circle cx="52" cy="38" r="12" fill="#FFFFFF" opacity="0.35" />
        </>
      )}

      {isDesert && (
        <>
          <circle cx="252" cy="40" r="20" fill="#FDE047" opacity="0.58" />
          <path d="M0 132 Q80 108 165 130 T320 124 L320 155 L0 155 Z" fill={accent} opacity="0.25" />
          <path d="M0 140 Q95 122 200 138 T320 134 L320 158 L0 158 Z" fill={groundTop} opacity="0.32" />
        </>
      )}

      {isUrban && (
        <>
          <rect x="18" y="84" width="30" height="62" rx="3" fill="#0F172A" opacity="0.34" />
          <rect x="54" y="68" width="36" height="78" rx="3" fill="#0F172A" opacity="0.3" />
          <rect x="234" y="72" width="34" height="74" rx="3" fill="#0F172A" opacity="0.34" />
          <rect x="272" y="92" width="28" height="54" rx="3" fill="#0F172A" opacity="0.28" />
          <rect x="64" y="80" width="6" height="8" rx="1" fill={accent} opacity="0.55" />
          <rect x="76" y="80" width="6" height="8" rx="1" fill={accent} opacity="0.55" />
          <rect x="244" y="86" width="6" height="8" rx="1" fill={accent} opacity="0.55" />
        </>
      )}

      {!isSpace && !isLava && !isSnow && !isForest && !isCandy && !isDesert && !isUrban && (
        <>
          <circle cx="258" cy="38" r="18" fill="#FDE68A" opacity="0.52" />
          <ellipse cx="78" cy="146" rx="98" ry="26" fill={groundTop} opacity="0.28" />
          <ellipse cx="248" cy="146" rx="94" ry="30" fill={groundTop} opacity="0.24" />
        </>
      )}

      {scene === "duel" && (
        <polygon points="88,0 232,0 282,145 38,145" fill="#FFFFFF" opacity="0.09" />
      )}

      {scene === "sprint" && (
        <>
          <line x1="20" y1="62" x2="78" y2="62" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" opacity="0.38" />
          <line x1="12" y1="74" x2="54" y2="74" stroke="#FFFFFF" strokeWidth="2.5" strokeLinecap="round" opacity="0.3" />
          <line x1="205" y1="54" x2="262" y2="54" stroke="#FFFFFF" strokeWidth="2.5" strokeLinecap="round" opacity="0.3" />
        </>
      )}

      {scene === "night" && (
        <>
          <circle cx="72" cy="96" r="46" fill="#FDE68A" opacity="0.16" />
          <circle cx="72" cy="96" r="28" fill="#FEF3C7" opacity="0.2" />
        </>
      )}
    </svg>
  );
}

/** Animated cover drawn from the game's first level (vector sticker scene or legacy pixel cover). */
export function LiveCover({ cover, heroSprite, width, height, title, className }: LiveCoverProps) {
  const sc = cover.stickerCover;
  const sceneVariant = useMemo<StickerCoverScene>(() => {
    const h = hashCoverSeed(`${title}|${heroSprite}|${cover.biome}|${sc?.skyTop ?? ""}`);
    return STICKER_COVER_SCENES[h % STICKER_COVER_SCENES.length];
  }, [title, heroSprite, cover.biome, sc?.skyTop]);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const memoCover = useMemo<CatalogCover>(
    () => ({
      biome: cover.biome,
      heroColor: cover.heroColor,
      palette: {
        sky: cover.palette.sky,
        ground: cover.palette.ground,
        platform: cover.palette.platform,
        accent: cover.palette.accent,
        hazard: cover.palette.hazard,
      },
      enemySprite: cover.enemySprite,
      enemyFlies: cover.enemyFlies,
      itemSprite: cover.itemSprite,
      goalSprite: cover.goalSprite,
      levelsCount: cover.levelsCount,
    }),
    [
      cover.biome,
      cover.heroColor,
      cover.palette.sky,
      cover.palette.ground,
      cover.palette.platform,
      cover.palette.accent,
      cover.palette.hazard,
      cover.enemySprite,
      cover.enemyFlies,
      cover.itemSprite,
      cover.goalSprite,
      cover.levelsCount,
    ]
  );

  useEffect(() => {
    if (sc) return undefined;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return undefined;

    const seed = (title.length * 977) % 3000;
    const draw = (t: number) => paintScene(ctx, memoCover, heroSprite, width, height, t + seed);
    draw(0);

    if (reducedMotion() || typeof IntersectionObserver === "undefined") return undefined;

    let unsubscribe: (() => void) | null = null;
    let lastDraw = 0;
    const onTick = (t: number) => {
      if (t - lastDraw < 33) return;
      lastDraw = t;
      draw(t);
    };

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.some((e) => e.isIntersecting);
        if (visible && !unsubscribe) unsubscribe = subscribeTick(onTick);
        if (!visible && unsubscribe) {
          unsubscribe();
          unsubscribe = null;
        }
      },
      { threshold: 0.05 }
    );
    observer.observe(canvas);

    return () => {
      observer.disconnect();
      if (unsubscribe) unsubscribe();
    };
  }, [sc, memoCover, heroSprite, width, height, title]);

  if (sc) {
    const baseCls = `studio-sticker-cover is-scene-${sceneVariant}`;
    return (
      <div
        className={className ? `${baseCls} ${className}` : baseCls}
        style={{
          background: `linear-gradient(180deg, ${sc.skyTop} 0%, ${sc.skyBottom} 100%)`,
        }}
        role="img"
        aria-label={title}
      >
        <BiomeCoverScenery
          biome={cover.biome}
          accent={cover.palette.accent}
          groundTop={sc.groundTop}
          scene={sceneVariant}
        />
        <span className="studio-cover-cloud is-left" />
        <span className="studio-cover-cloud is-right" />
        <span className="studio-cover-plat is-plat-a" style={{ background: sc.platColor }} />
        <span className="studio-cover-plat is-plat-b" style={{ background: sc.platColor }} />
        <span className="studio-cover-plat is-plat-c" style={{ background: sc.platColor }} />
        <span className="studio-cover-ground is-main" style={{ background: sc.groundTop }} />
        <span className="studio-cover-ground is-right" style={{ background: sc.groundTop }} />
        <img
          src={svgMarkupToDataUrl(sc.heroSvg)}
          alt=""
          className="studio-cover-sprite is-hero"
          draggable={false}
        />
        <img
          src={svgMarkupToDataUrl(sc.itemSvg)}
          alt=""
          className="studio-cover-sprite is-item"
          draggable={false}
        />
        <img
          src={svgMarkupToDataUrl(sc.enemySvg)}
          alt=""
          className="studio-cover-sprite is-enemy"
          draggable={false}
        />
        <img
          src={svgMarkupToDataUrl(sc.goalSvg)}
          alt=""
          className="studio-cover-sprite is-goal"
          draggable={false}
        />
      </div>
    );
  }

  return (
    <canvas
      ref={canvasRef}
      width={width}
      height={height}
      className={className ? `gbc-live-cover ${className}` : "gbc-live-cover"}
      role="img"
      aria-label={title}
    />
  );
}
