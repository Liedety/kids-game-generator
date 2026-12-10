import type { ArcadeGame, ArcadeLevel } from "@kids-game/shared";
import { OUTLINE_COLOR, drawSprite, shadeHex } from "../SpriteRenderer.ts";
import type {
  ControlState,
  EngineStatus,
  HudSnapshot,
  ModeController,
  ModeUpdateResult,
  PowerUpHudState,
} from "../types.ts";

interface Projectile {
  x: number;
  y: number;
  vy: number;
  fromEnemy: boolean;
}

interface ArcadeEnemy {
  x: number;
  y: number;
  baseX: number;
  vx: number;
  vy: number;
  hp: number;
  maxHp: number;
  sprite: string;
  isBoss: boolean;
  hitFlashTimer: number;
  phase: number;
  shootTimer: number;
}

interface FallingItem {
  x: number;
  y: number;
  vy: number;
  sprite: string;
  kind: "good" | "powerup";
}

interface PendingSpawn {
  atElapsed: number;
  sprite: string;
  speed: number;
  hp: number;
  isBoss: boolean;
}

const POWERUP_LABELS: Record<"shield" | "rapid" | "heal", string> = {
  shield: "Щит",
  rapid: "Ускорение",
  heal: "Лечение",
};

export class ArcadeMode implements ModeController {
  public readonly canvasWidth = 640;
  public readonly canvasHeight = 480;

  private readonly game: ArcadeGame;
  private levelIndex = 0;
  private hp = 3;
  private totalScore = 0;
  private levelScore = 0;
  private status: EngineStatus = "playing";

  private hero = {
    x: 320,
    y: 402,
    facingDx: 1,
    invulnTimer: 0,
  };

  private timeElapsed = 0;
  private timeLeftSec = 25;
  private autoFireTimer = 0;
  private manualFireCooldown = 0;
  private prevActionHeld = false;
  private dashTimer = 0;
  private dashCooldown = 0;

  private goodSpawnTimer = 0.6;
  private powerUpSpawnTimer = 4.5;

  private activePowerUpKind: "shield" | "rapid" | null = null;
  private activePowerUpTimer = 0;
  private healBannerTimer = 0;

  private pendingSpawns: PendingSpawn[] = [];
  private enemies: ArcadeEnemy[] = [];
  private projectiles: Projectile[] = [];
  private items: FallingItem[] = [];

  constructor(game: ArcadeGame) {
    this.game = game;
    this.hp = game.initialHp;
    this.loadLevel(0);
  }

  private get level(): ArcadeLevel {
    return this.game.levels[this.levelIndex];
  }

  private loadLevel(index: number): void {
    this.levelIndex = Math.max(0, Math.min(index, this.game.levels.length - 1));
    const lvl = this.level;
    const diffMult =
      this.game.difficulty === "easy" ? 0.8 : this.game.difficulty === "hard" ? 1.2 : 1;

    this.hero = {
      x: this.canvasWidth / 2,
      y: 402,
      facingDx: 1,
      invulnTimer: 0.4,
    };

    this.levelScore = 0;
    this.timeElapsed = 0;
    this.timeLeftSec = lvl.durationSec;
    this.autoFireTimer = 0.35;
    this.manualFireCooldown = 0;
    this.prevActionHeld = false;
    this.dashTimer = 0;
    this.dashCooldown = 0;

    this.goodSpawnTimer = 0.7;
    this.powerUpSpawnTimer = 4.5;
    this.activePowerUpKind = null;
    this.activePowerUpTimer = 0;
    this.healBannerTimer = 0;

    this.enemies = [];
    this.projectiles = [];
    this.items = [];

    // Schedule waves evenly inside first 62% of durationSec so all waves & boss are playable
    const nonBossQueue: Omit<PendingSpawn, "atElapsed">[] = [];
    const bossQueue: Omit<PendingSpawn, "atElapsed">[] = [];
    for (const wave of lvl.enemyWaves) {
      for (let i = 0; i < wave.count; i += 1) {
        const entry = {
          sprite: wave.sprite,
          speed: (wave.speed ?? 2) * diffMult,
          hp: wave.hp ?? 1,
          isBoss: Boolean(wave.isBoss),
        };
        if (entry.isBoss) {
          bossQueue.push(entry);
        } else {
          nonBossQueue.push(entry);
        }
      }
    }

    const totalWindow = Math.max(8, lvl.durationSec * 0.58);
    const interval = nonBossQueue.length > 0 ? totalWindow / nonBossQueue.length : 1;
    this.pendingSpawns = nonBossQueue.map((item, idx) => ({
      ...item,
      atElapsed: 0.8 + idx * interval,
    }));

    bossQueue.forEach((boss, idx) => {
      this.pendingSpawns.push({
        ...boss,
        atElapsed: Math.min(lvl.durationSec * 0.62 + idx * 3, lvl.durationSec - 8),
      });
    });

    this.pendingSpawns.sort((a, b) => a.atElapsed - b.atElapsed);
  }

  public resetLevel(levelIndex: number, hp: number, score: number): void {
    this.hp = Math.max(1, Math.min(hp, this.game.initialHp));
    this.totalScore = score;
    this.status = "playing";
    this.loadLevel(levelIndex);
  }

  private getActivePowerUpHud(): PowerUpHudState | null {
    if (this.activePowerUpKind && this.activePowerUpTimer > 0) {
      return {
        kind: this.activePowerUpKind,
        label: POWERUP_LABELS[this.activePowerUpKind],
        remainingSec: Math.ceil(this.activePowerUpTimer),
      };
    }
    if (this.healBannerTimer > 0) {
      return {
        kind: "heal",
        label: POWERUP_LABELS.heal,
        remainingSec: Math.ceil(this.healBannerTimer),
      };
    }
    return null;
  }

  public getHudSnapshot(): HudSnapshot {
    const boss = this.enemies.find((e) => e.isBoss && e.hp > 0);
    return {
      hp: this.hp,
      maxHp: this.game.initialHp,
      score: this.totalScore,
      targetLabel: `Цель: ${this.levelScore}/${this.level.targetScore} · ${Math.ceil(this.timeLeftSec)}с`,
      levelIndex: this.levelIndex,
      levelCount: this.game.levels.length,
      levelTitle: this.level.title,
      status: this.status,
      ability: null,
      activePowerUp: this.getActivePowerUpHud(),
      timeLeftSec: Math.max(0, Math.ceil(this.timeLeftSec)),
      hintText: null,
      bossHp: boss ? { current: boss.hp, max: boss.maxHp } : null,
    };
  }

  private hurtHero(): "lost" | undefined {
    const shielded = this.activePowerUpKind === "shield" && this.activePowerUpTimer > 0;
    if (shielded || this.dashTimer > 0 || this.hero.invulnTimer > 0) {
      return undefined;
    }
    this.hp = Math.max(0, this.hp - 1);
    this.hero.invulnTimer = 1.1;
    if (this.hp <= 0) {
      this.status = "lost";
      return "lost";
    }
    return undefined;
  }

  private completeOrWin(): ModeUpdateResult {
    if (this.levelIndex + 1 < this.game.levels.length) {
      this.status = "level_complete";
      return { hud: this.getHudSnapshot(), event: "level_complete" };
    }
    this.status = "won";
    return { hud: this.getHudSnapshot(), event: "won" };
  }

  private hasPendingOrAliveBoss(): boolean {
    return (
      this.pendingSpawns.some((s) => s.isBoss) ||
      this.enemies.some((e) => e.isBoss && e.hp > 0)
    );
  }

  public update(dt: number, controls: ControlState, nowSec: number): ModeUpdateResult {
    if (this.status !== "playing") {
      return { hud: this.getHudSnapshot() };
    }

    const clampedDt = Math.min(Math.max(dt, 0.001), 0.05);
    const step = clampedDt * 60;
    const lvl = this.level;

    this.timeElapsed += clampedDt;
    this.timeLeftSec = Math.max(0, this.timeLeftSec - clampedDt);

    if (this.hero.invulnTimer > 0) this.hero.invulnTimer = Math.max(0, this.hero.invulnTimer - clampedDt);
    if (this.manualFireCooldown > 0) this.manualFireCooldown = Math.max(0, this.manualFireCooldown - clampedDt);
    if (this.dashTimer > 0) this.dashTimer = Math.max(0, this.dashTimer - clampedDt);
    if (this.dashCooldown > 0) this.dashCooldown = Math.max(0, this.dashCooldown - clampedDt);
    if (this.healBannerTimer > 0) this.healBannerTimer = Math.max(0, this.healBannerTimer - clampedDt);

    if (this.activePowerUpTimer > 0) {
      this.activePowerUpTimer = Math.max(0, this.activePowerUpTimer - clampedDt);
      if (this.activePowerUpTimer <= 0) {
        this.activePowerUpKind = null;
      }
    }

    const isRapid = this.activePowerUpKind === "rapid" && this.activePowerUpTimer > 0;
    const isShooter = lvl.substyle === "shooter";

    // Hero movement
    const moveDir = (controls.right ? 1 : 0) - (controls.left ? 1 : 0);
    if (moveDir !== 0) {
      this.hero.facingDx = moveDir;
    }

    const actionHeld = controls.action || controls.jump;
    const actionJustPressed = actionHeld && !this.prevActionHeld;
    this.prevActionHeld = actionHeld;

    if (!isShooter && actionJustPressed && this.dashCooldown <= 0) {
      this.dashTimer = 0.18;
      this.dashCooldown = 1.4;
    }

    const speedFactor = (this.game.hero.speed ?? 1) * (isRapid && !isShooter ? 1.3 : 1);
    const dashMult = this.dashTimer > 0 ? 2.4 : 1;
    this.hero.x = Math.max(
      28,
      Math.min(
        this.canvasWidth - 28,
        this.hero.x + moveDir * 5.3 * speedFactor * dashMult * step
      )
    );

    // Shooting (shooter substyle)
    if (isShooter) {
      this.autoFireTimer -= clampedDt;
      const fireInterval = isRapid ? 0.25 : 0.52;
      const manualCd = isRapid ? 0.11 : 0.22;

      if ((actionHeld && this.manualFireCooldown <= 0) || this.autoFireTimer <= 0) {
        this.projectiles.push({
          x: this.hero.x,
          y: this.hero.y - 22,
          vy: -9.5,
          fromEnemy: false,
        });
        if (actionHeld && this.manualFireCooldown <= 0) {
          this.manualFireCooldown = manualCd;
          this.autoFireTimer = fireInterval;
        } else {
          this.autoFireTimer = fireInterval;
        }
      }
    }

    // Spawn scheduled enemy waves
    while (this.pendingSpawns.length > 0 && this.pendingSpawns[0].atElapsed <= this.timeElapsed) {
      const next = this.pendingSpawns.shift()!;
      const spawnX = next.isBoss
        ? this.canvasWidth / 2
        : 48 + ((this.timeElapsed * 173 + this.enemies.length * 97) % (this.canvasWidth - 96));

      this.enemies.push({
        x: spawnX,
        y: next.isBoss ? 78 : -24,
        baseX: spawnX,
        vx: next.isBoss ? next.speed * 1.4 : 0,
        vy: next.isBoss ? 0 : Math.max(1.1, next.speed * 0.92),
        hp: next.hp,
        maxHp: next.hp,
        sprite: next.sprite,
        isBoss: next.isBoss,
        hitFlashTimer: 0,
        phase: this.timeElapsed * 2.1,
        shootTimer: 1.4,
      });
    }

    // Spawn good objects
    this.goodSpawnTimer -= clampedDt;
    if (this.goodSpawnTimer <= 0) {
      this.goodSpawnTimer = 1.35;
      const gx = 44 + ((Math.floor(nowSec * 197) + this.items.length * 131) % (this.canvasWidth - 88));
      this.items.push({
        x: gx,
        y: -18,
        vy: 2.4,
        sprite: lvl.goodObject.sprite,
        kind: "good",
      });
    }

    // Spawn power-up
    if (lvl.powerUp) {
      this.powerUpSpawnTimer -= clampedDt;
      if (this.powerUpSpawnTimer <= 0) {
        this.powerUpSpawnTimer = 8.5;
        const px = 56 + ((Math.floor(nowSec * 251) + 77) % (this.canvasWidth - 112));
        this.items.push({
          x: px,
          y: -18,
          vy: 2.1,
          sprite: lvl.powerUp.sprite,
          kind: "powerup",
        });
      }
    }

    // Update projectiles
    for (let i = this.projectiles.length - 1; i >= 0; i -= 1) {
      const p = this.projectiles[i];
      p.y += p.vy * step;
      if (p.y < -20 || p.y > this.canvasHeight + 20) {
        this.projectiles.splice(i, 1);
        continue;
      }

      if (p.fromEnemy) {
        if (Math.hypot(p.x - this.hero.x, p.y - this.hero.y) < 22) {
          this.projectiles.splice(i, 1);
          const lost = this.hurtHero();
          if (lost) return { hud: this.getHudSnapshot(), event: "lost" };
        }
      } else {
        let hit = false;
        for (let j = this.enemies.length - 1; j >= 0; j -= 1) {
          const e = this.enemies[j];
          const hitRadius = e.isBoss ? 36 : 22;
          if (Math.hypot(p.x - e.x, p.y - e.y) < hitRadius) {
            e.hp -= 1;
            e.hitFlashTimer = 0.12;
            hit = true;
            if (e.hp <= 0) {
              const pts = e.isBoss ? 5 : 1;
              this.levelScore += pts;
              this.totalScore += pts;
              this.enemies.splice(j, 1);
            }
            break;
          }
        }
        if (hit) {
          this.projectiles.splice(i, 1);
        }
      }
    }

    // Update enemies
    for (let i = this.enemies.length - 1; i >= 0; i -= 1) {
      const e = this.enemies[i];
      if (e.hitFlashTimer > 0) {
        e.hitFlashTimer = Math.max(0, e.hitFlashTimer - clampedDt);
      }

      if (e.isBoss) {
        e.x += e.vx * step;
        if (e.x < 56) {
          e.x = 56;
          e.vx = Math.abs(e.vx);
        } else if (e.x > this.canvasWidth - 56) {
          e.x = this.canvasWidth - 56;
          e.vx = -Math.abs(e.vx);
        }
        e.shootTimer -= clampedDt;
        if (e.shootTimer <= 0) {
          e.shootTimer = 1.65;
          this.projectiles.push({
            x: e.x,
            y: e.y + 30,
            vy: 3.3,
            fromEnemy: true,
          });
        }
      } else {
        e.y += e.vy * step;
        e.x = Math.max(
          28,
          Math.min(this.canvasWidth - 28, e.baseX + Math.sin(nowSec * 2.4 + e.phase) * 32)
        );
        if (e.y > this.canvasHeight + 28) {
          this.enemies.splice(i, 1);
          continue;
        }
      }

      if (Math.hypot(e.x - this.hero.x, e.y - this.hero.y) < (e.isBoss ? 42 : 28)) {
        if (!e.isBoss) {
          this.enemies.splice(i, 1);
        }
        const lost = this.hurtHero();
        if (lost) return { hud: this.getHudSnapshot(), event: "lost" };
      }
    }

    // Update falling items
    for (let i = this.items.length - 1; i >= 0; i -= 1) {
      const item = this.items[i];
      item.y += item.vy * step;
      if (item.y > this.canvasHeight + 24) {
        this.items.splice(i, 1);
        continue;
      }

      if (Math.hypot(item.x - this.hero.x, item.y - this.hero.y) < 32) {
        if (item.kind === "good") {
          const pts = lvl.goodObject.points ?? 1;
          this.levelScore += pts;
          this.totalScore += pts;
        } else if (lvl.powerUp) {
          if (lvl.powerUp.kind === "heal") {
            this.hp = Math.min(this.game.initialHp, this.hp + 1);
            this.healBannerTimer = 2.0;
          } else {
            this.activePowerUpKind = lvl.powerUp.kind;
            this.activePowerUpTimer = 6.0;
          }
        }
        this.items.splice(i, 1);
      }
    }

    // Win/Lose check
    if (this.levelScore >= lvl.targetScore && !this.hasPendingOrAliveBoss()) {
      return this.completeOrWin();
    }

    if (this.timeLeftSec <= 0) {
      if (this.levelScore >= lvl.targetScore && !this.enemies.some((e) => e.isBoss && e.hp > 0)) {
        return this.completeOrWin();
      }
      this.status = "lost";
      return { hud: this.getHudSnapshot(), event: "lost" };
    }

    return { hud: this.getHudSnapshot() };
  }

  public render(ctx: CanvasRenderingContext2D, nowSec: number): void {
    const pal = this.game.palette;

    // Sky
    ctx.fillStyle = pal.sky;
    ctx.fillRect(0, 0, this.canvasWidth, this.canvasHeight);

    // Subtle geometric clouds
    ctx.fillStyle = shadeHex(pal.sky, -12);
    for (let i = 0; i < 4; i += 1) {
      const cx = ((i * 190 + nowSec * 14) % (this.canvasWidth + 120)) - 60;
      const cy = 60 + (i % 2) * 55;
      ctx.beginPath();
      ctx.arc(cx, cy, 28, 0, Math.PI * 2);
      ctx.arc(cx + 24, cy + 4, 22, 0, Math.PI * 2);
      ctx.fill();
    }

    // Ground strip
    ctx.fillStyle = pal.ground;
    ctx.fillRect(0, 424, this.canvasWidth, this.canvasHeight - 424);
    ctx.fillStyle = shadeHex(pal.ground, -22);
    ctx.fillRect(0, 424, this.canvasWidth, 6);
    ctx.beginPath();
    ctx.moveTo(0, 424);
    ctx.lineTo(this.canvasWidth, 424);
    ctx.lineWidth = 2;
    ctx.strokeStyle = OUTLINE_COLOR;
    ctx.stroke();

    // Falling items
    for (const item of this.items) {
      drawSprite(ctx, item.sprite, {
        x: item.x,
        y: item.y,
        size: item.kind === "powerup" ? 32 : 28,
        time: nowSec,
        category: "item",
      });
    }

    // Projectiles
    for (const p of this.projectiles) {
      ctx.beginPath();
      if (p.fromEnemy) {
        ctx.arc(p.x, p.y, 7, 0, Math.PI * 2);
        ctx.fillStyle = pal.hazard;
      } else {
        ctx.arc(p.x, p.y, 5, 0, Math.PI * 2);
        ctx.fillStyle = pal.accent;
      }
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = OUTLINE_COLOR;
      ctx.stroke();
    }

    // Enemies
    for (const e of this.enemies) {
      const size = e.isBoss ? 66 : 38;
      drawSprite(ctx, e.sprite, {
        x: e.x,
        y: e.y,
        size,
        facing: { dx: e.isBoss ? Math.sign(e.vx) : 0, dy: 1 },
        time: nowSec,
        hitFlash: e.hitFlashTimer > 0,
        category: "enemy",
      });

      if (e.isBoss || e.maxHp > 1) {
        const barW = e.isBoss ? 72 : 34;
        const barH = 7;
        const bx = e.x - barW / 2;
        const by = e.y - size * 0.62 - 8;
        ctx.fillStyle = "#FFFFFF";
        ctx.fillRect(bx, by, barW, barH);
        ctx.fillStyle = pal.hazard;
        ctx.fillRect(bx + 1, by + 1, Math.max(0, (barW - 2) * (e.hp / e.maxHp)), barH - 2);
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = OUTLINE_COLOR;
        ctx.strokeRect(bx, by, barW, barH);
      }
    }

    // Hero
    const isShielded = this.activePowerUpKind === "shield" && this.activePowerUpTimer > 0;
    const blinkHide = this.hero.invulnTimer > 0 && Math.floor(nowSec * 14) % 2 === 0;
    if (!blinkHide) {
      drawSprite(ctx, this.game.hero.sprite, {
        x: this.hero.x,
        y: this.hero.y,
        size: 44,
        color: this.game.hero.color,
        facing: { dx: this.hero.facingDx, dy: -0.35 },
        time: nowSec,
        shielded: isShielded,
        category: "hero",
      });
    }
  }
}
