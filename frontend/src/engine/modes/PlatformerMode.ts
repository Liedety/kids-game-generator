import type { PlatformerGame, PlatformerLevel } from "@kids-game/shared";
import { OUTLINE_COLOR, drawSprite, shadeHex } from "../SpriteRenderer.ts";
import type {
  ControlState,
  EngineStatus,
  HudSnapshot,
  ModeController,
  ModeUpdateResult,
} from "../types.ts";

interface RuntimePlatform {
  baseX: number;
  x: number;
  y: number;
  w: number;
  h: number;
  kind: "solid" | "moving" | "bounce";
  moveDx: number;
  moveSpeed: number;
  dx: number;
}

interface RuntimeEnemy {
  x: number;
  y: number;
  w: number;
  h: number;
  minX: number;
  maxX: number;
  speed: number;
  dir: 1 | -1;
  sprite: string;
  alive: boolean;
}

interface RuntimeCollectible {
  id: string;
  x: number;
  y: number;
  sprite: string;
  required: boolean;
  collected: boolean;
}

export class PlatformerMode implements ModeController {
  public readonly canvasWidth = 640;
  public readonly canvasHeight = 480;

  private readonly game: PlatformerGame;
  private levelIndex = 0;
  private hp = 3;
  private score = 0;
  private status: EngineStatus = "playing";

  private hero = {
    x: 60,
    y: 360,
    w: 34,
    h: 36,
    vx: 0,
    vy: 0,
    grounded: false,
    jumpsLeft: 2,
    coyoteTimer: 0,
    jumpBufferTimer: 0,
    facingDx: 1,
    invulnTimer: 0,
  };

  private prevJumpHeld = false;
  private platforms: RuntimePlatform[] = [];
  private enemies: RuntimeEnemy[] = [];
  private collectibles: RuntimeCollectible[] = [];
  private camera = { x: 0, y: 0 };
  private bounceFlashIndex = -1;
  private bounceFlashTimer = 0;

  constructor(game: PlatformerGame) {
    this.game = game;
    this.hp = game.initialHp;
    this.loadLevel(0);
  }

  private get level(): PlatformerLevel {
    return this.game.levels[this.levelIndex];
  }

  private loadLevel(index: number): void {
    this.levelIndex = Math.max(0, Math.min(index, this.game.levels.length - 1));
    const lvl = this.level;
    const diffMult =
      this.game.difficulty === "easy" ? 0.8 : this.game.difficulty === "hard" ? 1.2 : 1;

    this.hero = {
      x: lvl.spawn.x,
      y: lvl.spawn.y,
      w: 34,
      h: 36,
      vx: 0,
      vy: 0,
      grounded: false,
      jumpsLeft: 2,
      coyoteTimer: 0,
      jumpBufferTimer: 0,
      facingDx: 1,
      invulnTimer: 0.4,
    };
    this.prevJumpHeld = false;

    this.platforms = lvl.platforms.map((p) => ({
      baseX: p.x,
      x: p.x,
      y: p.y,
      w: p.w,
      h: p.h ?? 24,
      kind: p.kind ?? "solid",
      moveDx: p.moveDx ?? 60,
      moveSpeed: p.moveSpeed ?? 1.2,
      dx: 0,
    }));

    this.enemies = (lvl.enemies ?? []).map((e) => ({
      x: e.x,
      y: e.y,
      w: 36,
      h: 36,
      minX: e.minX,
      maxX: e.maxX,
      speed: (e.speed ?? 1.8) * diffMult,
      dir: 1,
      sprite: e.sprite,
      alive: true,
    }));

    this.collectibles = (lvl.collectibles ?? []).map((c) => ({
      id: c.id,
      x: c.x,
      y: c.y,
      sprite: c.sprite,
      required: Boolean(c.required),
      collected: false,
    }));

    this.bounceFlashIndex = -1;
    this.bounceFlashTimer = 0;
    this.updateCamera();
  }

  public resetLevel(levelIndex: number, hp: number, score: number): void {
    this.hp = Math.max(1, Math.min(hp, this.game.initialHp));
    this.score = score;
    this.status = "playing";
    this.loadLevel(levelIndex);
  }

  public getHudSnapshot(): HudSnapshot {
    const reqTotal = this.collectibles.filter((c) => c.required).length;
    const reqCollected = this.collectibles.filter((c) => c.required && c.collected).length;
    const targetLabel =
      reqTotal > 0
        ? `Предметы: ${reqCollected}/${reqTotal} · Очки: ${this.score}`
        : `Очки: ${this.score}`;

    return {
      hp: this.hp,
      maxHp: this.game.initialHp,
      score: this.score,
      targetLabel,
      levelIndex: this.levelIndex,
      levelCount: this.game.levels.length,
      levelTitle: this.level.title,
      status: this.status,
      hintText: null,
      ability: null,
      activePowerUp: null,
      timeLeftSec: null,
      bossHp: null,
    };
  }

  private areRequiredCollected(): boolean {
    return this.collectibles.every((c) => !c.required || c.collected);
  }

  private updateCamera(): void {
    const lvl = this.level;
    const targetX = this.hero.x + this.hero.w / 2 - this.canvasWidth * 0.38;
    const targetY = this.hero.y + this.hero.h / 2 - this.canvasHeight * 0.52;
    this.camera.x = Math.max(0, Math.min(targetX, Math.max(0, lvl.worldWidth - this.canvasWidth)));
    this.camera.y = Math.max(0, Math.min(targetY, Math.max(0, lvl.worldHeight - this.canvasHeight)));
  }

  private rectsOverlap(
    ax: number,
    ay: number,
    aw: number,
    ah: number,
    bx: number,
    by: number,
    bw: number,
    bh: number
  ): boolean {
    return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
  }

  private hurtHero(respawnOnWorld = false): "lost" | undefined {
    if (this.hero.invulnTimer > 0 && !respawnOnWorld) {
      return undefined;
    }
    this.hp = Math.max(0, this.hp - 1);
    this.hero.invulnTimer = 1.2;

    if (this.hp <= 0) {
      this.status = "lost";
      return "lost";
    }

    if (respawnOnWorld) {
      this.hero.x = this.level.spawn.x;
      this.hero.y = this.level.spawn.y;
      this.hero.vx = 0;
      this.hero.vy = 0;
      this.hero.jumpsLeft = 2;
    } else {
      this.hero.vy = -Math.sqrt(2 * this.level.gravity * 42);
    }
    return undefined;
  }

  public update(dt: number, controls: ControlState, nowSec: number): ModeUpdateResult {
    if (this.status !== "playing") {
      return { hud: this.getHudSnapshot() };
    }

    const clampedDt = Math.min(Math.max(dt, 0.001), 0.05);
    const step = clampedDt * 60;
    const lvl = this.level;

    if (this.hero.invulnTimer > 0) {
      this.hero.invulnTimer = Math.max(0, this.hero.invulnTimer - clampedDt);
    }
    if (this.bounceFlashTimer > 0) {
      this.bounceFlashTimer = Math.max(0, this.bounceFlashTimer - clampedDt);
    }

    // 1. Update moving platforms
    for (const plat of this.platforms) {
      if (plat.kind === "moving") {
        const nextX = Math.max(
          0,
          Math.min(
            lvl.worldWidth - plat.w,
            plat.baseX + Math.sin(nowSec * plat.moveSpeed) * plat.moveDx
          )
        );
        plat.dx = nextX - plat.x;
        plat.x = nextX;
      } else {
        plat.dx = 0;
      }
    }

    // 2. Horizontal movement
    const speedFactor = this.game.hero.speed ?? 1;
    const maxSpeed = 4.6 * speedFactor;
    const moveDir = (controls.right ? 1 : 0) - (controls.left ? 1 : 0);
    const accel = lvl.iceFriction ? 0.35 : 0.95;
    const friction = lvl.iceFriction ? 0.95 : 0.78;

    if (moveDir !== 0) {
      this.hero.vx = Math.max(-maxSpeed, Math.min(maxSpeed, this.hero.vx + moveDir * accel * step));
      this.hero.facingDx = moveDir;
    } else {
      this.hero.vx *= Math.pow(friction, step);
      if (Math.abs(this.hero.vx) < 0.08) this.hero.vx = 0;
    }

    // 3. Jump input (coyote time + buffer + double jump)
    const jumpHeld = controls.jump || controls.up;
    const jumpJustPressed = jumpHeld && !this.prevJumpHeld;
    this.prevJumpHeld = jumpHeld;

    if (jumpJustPressed) {
      this.hero.jumpBufferTimer = 0.12;
    } else if (this.hero.jumpBufferTimer > 0) {
      this.hero.jumpBufferTimer = Math.max(0, this.hero.jumpBufferTimer - clampedDt);
    }

    if (this.hero.grounded) {
      this.hero.coyoteTimer = 0.1;
      this.hero.jumpsLeft = 2;
    } else if (this.hero.coyoteTimer > 0) {
      this.hero.coyoteTimer = Math.max(0, this.hero.coyoteTimer - clampedDt);
    }

    if (this.hero.jumpBufferTimer > 0) {
      const canGroundJump = this.hero.coyoteTimer > 0;
      if (canGroundJump || this.hero.jumpsLeft > 0) {
        const jumpHeight = canGroundJump ? 122 : 104;
        this.hero.vy = -Math.sqrt(2 * lvl.gravity * jumpHeight);
        this.hero.grounded = false;
        this.hero.coyoteTimer = 0;
        this.hero.jumpBufferTimer = 0;
        this.hero.jumpsLeft = canGroundJump ? 1 : Math.max(0, this.hero.jumpsLeft - 1);
      }
    }

    // 4. Gravity & integration
    this.hero.vy = Math.min(16, this.hero.vy + lvl.gravity * step);
    this.hero.x += this.hero.vx * step;
    this.hero.x = Math.max(0, Math.min(lvl.worldWidth - this.hero.w, this.hero.x));

    // Resolve horizontal overlap against solid/moving platforms
    for (const plat of this.platforms) {
      if (this.rectsOverlap(this.hero.x, this.hero.y, this.hero.w, this.hero.h, plat.x, plat.y, plat.w, plat.h)) {
        if (this.hero.vx > 0 && this.hero.x + this.hero.w - this.hero.vx * step <= plat.x + 6) {
          this.hero.x = plat.x - this.hero.w;
          this.hero.vx = 0;
        } else if (this.hero.vx < 0 && this.hero.x - this.hero.vx * step >= plat.x + plat.w - 6) {
          this.hero.x = plat.x + plat.w;
          this.hero.vx = 0;
        }
      }
    }

    const prevBottom = this.hero.y + this.hero.h;
    this.hero.y += this.hero.vy * step;
    this.hero.grounded = false;

    // Resolve vertical landing/ceiling
    for (let i = 0; i < this.platforms.length; i += 1) {
      const plat = this.platforms[i];
      if (!this.rectsOverlap(this.hero.x, this.hero.y, this.hero.w, this.hero.h, plat.x, plat.y, plat.w, plat.h)) {
        continue;
      }

      if (this.hero.vy >= 0 && prevBottom <= plat.y + 14) {
        this.hero.y = plat.y - this.hero.h;
        if (plat.kind === "bounce") {
          this.hero.vy = -Math.sqrt(2 * lvl.gravity * 215);
          this.hero.grounded = false;
          this.hero.jumpsLeft = 1;
          this.bounceFlashIndex = i;
          this.bounceFlashTimer = 0.2;
        } else {
          this.hero.vy = 0;
          this.hero.grounded = true;
          this.hero.x = Math.max(0, Math.min(lvl.worldWidth - this.hero.w, this.hero.x + plat.dx));
        }
      } else if (this.hero.vy < 0 && this.hero.y - this.hero.vy * step >= plat.y + plat.h - 10) {
        this.hero.y = plat.y + plat.h;
        this.hero.vy = 0;
      }
    }

    // 5. Fall out of world
    if (this.hero.y > lvl.worldHeight + 48) {
      const lost = this.hurtHero(true);
      if (lost) {
        this.updateCamera();
        return { hud: this.getHudSnapshot(), event: "lost" };
      }
    }

    // 6. Hazards
    for (const haz of lvl.hazards ?? []) {
      if (
        this.rectsOverlap(
          this.hero.x + 4,
          this.hero.y + 4,
          this.hero.w - 8,
          this.hero.h - 4,
          haz.x,
          haz.y,
          haz.w,
          haz.h
        )
      ) {
        const lost = this.hurtHero(false);
        if (lost) {
          this.updateCamera();
          return { hud: this.getHudSnapshot(), event: "lost" };
        }
      }
    }

    // 7. Collectibles
    const heroCx = this.hero.x + this.hero.w / 2;
    const heroCy = this.hero.y + this.hero.h / 2;
    for (const item of this.collectibles) {
      if (item.collected) continue;
      if (Math.hypot(heroCx - item.x, heroCy - item.y) <= 28) {
        item.collected = true;
        this.score += item.required ? 15 : 10;
      }
    }

    // 8. Enemies (patrol + stomp or damage)
    for (const enemy of this.enemies) {
      if (!enemy.alive) continue;
      enemy.x += enemy.speed * enemy.dir * step;
      if (enemy.x <= enemy.minX) {
        enemy.x = enemy.minX;
        enemy.dir = 1;
      } else if (enemy.x >= enemy.maxX) {
        enemy.x = enemy.maxX;
        enemy.dir = -1;
      }

      if (
        this.rectsOverlap(
          this.hero.x + 2,
          this.hero.y + 2,
          this.hero.w - 4,
          this.hero.h - 4,
          enemy.x + 2,
          enemy.y + 2,
          enemy.w - 4,
          enemy.h - 4
        )
      ) {
        const isStomp = this.hero.vy > 0 && prevBottom <= enemy.y + enemy.h * 0.55;
        if (isStomp) {
          enemy.alive = false;
          this.score += 15;
          this.hero.vy = -Math.sqrt(2 * lvl.gravity * 90);
          this.hero.jumpsLeft = 1;
        } else {
          const lost = this.hurtHero(false);
          if (lost) {
            this.updateCamera();
            return { hud: this.getHudSnapshot(), event: "lost" };
          }
        }
      }
    }

    // 9. Goal check
    if (
      this.areRequiredCollected() &&
      this.rectsOverlap(
        this.hero.x,
        this.hero.y,
        this.hero.w,
        this.hero.h,
        lvl.goal.x - 26,
        lvl.goal.y - 26,
        52,
        74
      )
    ) {
      if (this.levelIndex + 1 < this.game.levels.length) {
        this.status = "level_complete";
        this.updateCamera();
        return { hud: this.getHudSnapshot(), event: "level_complete" };
      }
      this.status = "won";
      this.updateCamera();
      return { hud: this.getHudSnapshot(), event: "won" };
    }

    this.updateCamera();
    return { hud: this.getHudSnapshot() };
  }

  public render(ctx: CanvasRenderingContext2D, nowSec: number): void {
    const lvl = this.level;
    const pal = this.game.palette;

    // Flat crisp sky
    ctx.fillStyle = pal.sky;
    ctx.fillRect(0, 0, this.canvasWidth, this.canvasHeight);

    // Subtle geometric parallax hills/clouds (no gradients, no glow)
    ctx.fillStyle = shadeHex(pal.sky, -14);
    for (let i = 0; i < 6; i += 1) {
      const hillX = ((i * 260 - this.camera.x * 0.25) % (this.canvasWidth + 260)) - 120;
      ctx.beginPath();
      ctx.arc(hillX, this.canvasHeight + 20, 130, Math.PI, 0);
      ctx.fill();
    }

    ctx.save();
    ctx.translate(-this.camera.x, -this.camera.y);

    // Track lines for moving platforms
    for (const plat of this.platforms) {
      if (plat.kind === "moving") {
        ctx.beginPath();
        ctx.moveTo(Math.max(0, plat.baseX - plat.moveDx) + plat.w / 2, plat.y + plat.h / 2);
        ctx.lineTo(
          Math.min(lvl.worldWidth, plat.baseX + plat.moveDx + plat.w / 2),
          plat.y + plat.h / 2
        );
        ctx.lineWidth = 3;
        ctx.setLineDash([6, 6]);
        ctx.strokeStyle = "#94A3B8";
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }

    // Platforms
    for (let i = 0; i < this.platforms.length; i += 1) {
      const plat = this.platforms[i];
      const baseColor =
        plat.kind === "bounce"
          ? pal.accent
          : lvl.iceFriction
            ? "#BAE6FD"
            : plat.kind === "moving"
              ? shadeHex(pal.platform, 18)
              : pal.platform;

      ctx.fillStyle = baseColor;
      ctx.strokeStyle = OUTLINE_COLOR;
      ctx.lineWidth = 2;
      ctx.fillRect(plat.x, plat.y, plat.w, plat.h);
      ctx.strokeRect(plat.x, plat.y, plat.w, plat.h);

      // Top highlight strip
      ctx.fillStyle = lvl.iceFriction ? "#E0F2FE" : shadeHex(baseColor, 26);
      ctx.fillRect(plat.x + 2, plat.y + 2, plat.w - 4, 5);

      if (plat.kind === "bounce") {
        const cx = plat.x + plat.w / 2;
        const offset = this.bounceFlashIndex === i && this.bounceFlashTimer > 0 ? -4 : 0;
        ctx.beginPath();
        ctx.moveTo(cx - 14, plat.y + 14 + offset);
        ctx.lineTo(cx, plat.y + 5 + offset);
        ctx.lineTo(cx + 14, plat.y + 14 + offset);
        ctx.lineWidth = 3;
        ctx.strokeStyle = OUTLINE_COLOR;
        ctx.stroke();
      }
    }

    // Hazards
    for (const haz of lvl.hazards ?? []) {
      if (haz.kind === "lava") {
        ctx.fillStyle = pal.hazard;
        ctx.fillRect(haz.x, haz.y, haz.w, haz.h);
        ctx.lineWidth = 2;
        ctx.strokeStyle = OUTLINE_COLOR;
        ctx.strokeRect(haz.x, haz.y, haz.w, haz.h);

        ctx.fillStyle = "#FFAB19";
        const waveCount = Math.max(2, Math.floor(haz.w / 14));
        const segW = haz.w / waveCount;
        for (let i = 0; i < waveCount; i += 1) {
          ctx.fillRect(haz.x + i * segW + 2, haz.y + 2, segW - 4, 4);
        }
      } else {
        const spikeCount = Math.max(2, Math.floor(haz.w / 16));
        const sw = haz.w / spikeCount;
        ctx.fillStyle = pal.hazard;
        ctx.strokeStyle = OUTLINE_COLOR;
        ctx.lineWidth = 2;
        for (let i = 0; i < spikeCount; i += 1) {
          const sx = haz.x + i * sw;
          ctx.beginPath();
          ctx.moveTo(sx, haz.y + haz.h);
          ctx.lineTo(sx + sw / 2, haz.y);
          ctx.lineTo(sx + sw, haz.y + haz.h);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
      }
    }

    // Collectibles
    for (const item of this.collectibles) {
      if (item.collected) continue;
      const bob = Math.sin(nowSec * 3.5 + item.x * 0.05) * 4;
      drawSprite(ctx, item.sprite, {
        x: item.x,
        y: item.y + bob,
        size: 28,
        time: nowSec,
        category: "item",
      });
      if (item.required) {
        ctx.beginPath();
        ctx.arc(item.x, item.y + bob, 18, 0, Math.PI * 2);
        ctx.lineWidth = 1.5;
        ctx.setLineDash([4, 4]);
        ctx.strokeStyle = pal.accent;
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }

    // Goal
    const unlocked = this.areRequiredCollected();
    if (!unlocked) {
      ctx.globalAlpha = 0.45;
    }
    drawSprite(ctx, lvl.goal.sprite, {
      x: lvl.goal.x,
      y: lvl.goal.y + 20,
      size: 50,
      time: nowSec,
      category: "goal",
    });
    ctx.globalAlpha = 1;

    if (!unlocked) {
      ctx.fillStyle = "#FFFFFF";
      ctx.strokeStyle = OUTLINE_COLOR;
      ctx.lineWidth = 2;
      ctx.fillRect(lvl.goal.x - 10, lvl.goal.y - 18, 20, 16);
      ctx.strokeRect(lvl.goal.x - 10, lvl.goal.y - 18, 20, 16);
      ctx.beginPath();
      ctx.arc(lvl.goal.x, lvl.goal.y - 18, 6, Math.PI, 0);
      ctx.stroke();
    }

    // Enemies
    for (const enemy of this.enemies) {
      if (!enemy.alive) continue;
      drawSprite(ctx, enemy.sprite, {
        x: enemy.x + enemy.w / 2,
        y: enemy.y + enemy.h / 2,
        size: 36,
        facing: { dx: enemy.dir, dy: 0 },
        time: nowSec,
        category: "enemy",
      });
    }

    // Hero
    const blinkHide = this.hero.invulnTimer > 0 && Math.floor(nowSec * 14) % 2 === 0;
    if (!blinkHide) {
      drawSprite(ctx, this.game.hero.sprite, {
        x: this.hero.x + this.hero.w / 2,
        y: this.hero.y + this.hero.h / 2,
        size: 38,
        color: this.game.hero.color,
        facing: { dx: this.hero.facingDx, dy: this.hero.vy < -1 ? -0.4 : 0 },
        time: nowSec,
        category: "hero",
      });
    }

    ctx.restore();
  }
}
