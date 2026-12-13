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

/** Animated cover drawn from the game's first level (vector sticker scene or legacy pixel cover). */
export function LiveCover({ cover, heroSprite, width, height, title, className }: LiveCoverProps) {
  const sc = cover.stickerCover;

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
    return (
      <div
        className={className ? `studio-sticker-cover ${className}` : "studio-sticker-cover"}
        style={{
          background: `linear-gradient(180deg, ${sc.skyTop} 0%, ${sc.skyBottom} 100%)`,
        }}
        role="img"
        aria-label={title}
      >
        <span className="studio-cover-cloud is-left" />
        <span className="studio-cover-cloud is-right" />
        <span className="studio-cover-plat" style={{ background: sc.platColor }} />
        <span className="studio-cover-ground" style={{ background: sc.groundTop }} />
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
