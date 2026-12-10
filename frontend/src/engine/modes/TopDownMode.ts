import type { AbilityType, TopDownGame, TopDownLevel } from "@kids-game/shared";
import { OUTLINE_COLOR, drawSprite, shadeHex } from "../SpriteRenderer.ts";
import type {
  AbilityHudState,
  ControlState,
  EngineStatus,
  HudSnapshot,
  ModeController,
  ModeUpdateResult,
} from "../types.ts";

interface RuntimeKeyOrBonus {
  id: string;
  col: number;
  row: number;
  sprite: string;
  collected: boolean;
}

interface RuntimeTopDownEnemy {
  x: number;
  y: number;
  vx: number;
  vy: number;
  sprite: string;
  behavior: "patrol" | "chase";
  speed: number;
}

const ABILITY_META: Record<
  AbilityType,
  { label: string; duration: number; cooldown: number }
> = {
  dash: { label: "Рывок", duration: 0.22, cooldown: 2.5 },
  shield: { label: "Щит", duration: 3.0, cooldown: 6.0 },
  freeze: { label: "Заморозка", duration: 3.5, cooldown: 6.5 },
};

export class TopDownMode implements ModeController {
  public readonly canvasWidth = 640;
  public readonly canvasHeight = 480;

  private readonly game: TopDownGame;
  private levelIndex = 0;
  private hp = 3;
  private score = 0;
  private status: EngineStatus = "playing";

  private tileSize = 40;
  private offsetX = 0;
  private offsetY = 0;

  private hero = {
    x: 60,
    y: 60,
    safeX: 60,
    safeY: 60,
    facingDx: 1,
    facingDy: 0,
    invulnTimer: 0,
  };

  private abilityActiveTimer = 0;
  private abilityCooldownTimer = 0;
  private prevActionHeld = false;
  private levelElapsed = 0;

  private keys: RuntimeKeyOrBonus[] = [];
  private bonuses: RuntimeKeyOrBonus[] = [];
  private enemies: RuntimeTopDownEnemy[] = [];

  constructor(game: TopDownGame) {
    this.game = game;
    this.hp = game.initialHp;
    this.loadLevel(0);
  }

  private get level(): TopDownLevel {
    return this.game.levels[this.levelIndex];
  }

  private tileCenter(col: number, row: number): { x: number; y: number } {
    return {
      x: (col + 0.5) * this.tileSize,
      y: (row + 0.5) * this.tileSize,
    };
  }

  private getTile(col: number, row: number): string {
    const lvl = this.level;
    if (row < 0 || row >= lvl.rows || col < 0 || col >= lvl.cols) {
      return "#";
    }
    return lvl.grid[row]?.[col] ?? "#";
  }

  private loadLevel(index: number): void {
    this.levelIndex = Math.max(0, Math.min(index, this.game.levels.length - 1));
    const lvl = this.level;
    const diffMult =
      this.game.difficulty === "easy" ? 0.8 : this.game.difficulty === "hard" ? 1.2 : 1;

    this.tileSize = Math.floor(
      Math.min((this.canvasWidth - 40) / lvl.cols, (this.canvasHeight - 36) / lvl.rows)
    );
    this.offsetX = Math.floor((this.canvasWidth - lvl.cols * this.tileSize) / 2);
    this.offsetY = Math.floor((this.canvasHeight - lvl.rows * this.tileSize) / 2);

    const start = this.tileCenter(lvl.spawn.col, lvl.spawn.row);
    this.hero = {
      x: start.x,
      y: start.y,
      safeX: start.x,
      safeY: start.y,
      facingDx: 1,
      facingDy: 0,
      invulnTimer: 0.4,
    };

    this.abilityActiveTimer = 0;
    this.abilityCooldownTimer = 0;
    this.prevActionHeld = false;
    this.levelElapsed = 0;

    this.keys = lvl.keys.map((k) => ({
      id: k.id,
      col: k.col,
      row: k.row,
      sprite: k.sprite,
      collected: false,
    }));

    this.bonuses = (lvl.bonuses ?? []).map((b) => ({
      id: b.id,
      col: b.col,
      row: b.row,
      sprite: b.sprite,
      collected: false,
    }));

    this.enemies = (lvl.enemies ?? []).map((e, idx) => {
      const pos = this.tileCenter(e.col, e.row);
      const dirs: Array<[number, number]> = [
        [1, 0],
        [0, 1],
        [-1, 0],
        [0, -1],
      ];
      const [vx, vy] = dirs[idx % dirs.length];
      return {
        x: pos.x,
        y: pos.y,
        vx,
        vy,
        sprite: e.sprite,
        behavior: e.behavior ?? "patrol",
        speed: (e.speed ?? 1.5) * diffMult,
      };
    });
  }

  public resetLevel(levelIndex: number, hp: number, score: number): void {
    this.hp = Math.max(1, Math.min(hp, this.game.initialHp));
    this.score = score;
    this.status = "playing";
    this.loadLevel(levelIndex);
  }

  private getAbilityHud(): AbilityHudState {
    const meta = ABILITY_META[this.level.ability];
    return {
      kind: this.level.ability,
      label: meta.label,
      ready: this.abilityCooldownTimer <= 0 && this.abilityActiveTimer <= 0,
      cooldownRatio: Math.max(0, Math.min(1, this.abilityCooldownTimer / meta.cooldown)),
      activeRatio: Math.max(0, Math.min(1, this.abilityActiveTimer / meta.duration)),
    };
  }

  private getActiveHintText(): string | null {
    const npc = this.level.npc;
    if (!npc) return null;
    const npcPos = this.tileCenter(npc.col, npc.row);
    const dist = Math.hypot(this.hero.x - npcPos.x, this.hero.y - npcPos.y);
    if (this.levelElapsed < 4.5 || dist <= this.tileSize * 2.2) {
      return `${npc.name}: ${npc.hintText}`;
    }
    return null;
  }

  public getHudSnapshot(): HudSnapshot {
    const keysCollected = this.keys.filter((k) => k.collected).length;
    return {
      hp: this.hp,
      maxHp: this.game.initialHp,
      score: this.score,
      targetLabel: `Ключи: ${keysCollected}/${this.keys.length} · Очки: ${this.score}`,
      levelIndex: this.levelIndex,
      levelCount: this.game.levels.length,
      levelTitle: this.level.title,
      status: this.status,
      ability: this.getAbilityHud(),
      activePowerUp: null,
      timeLeftSec: null,
      hintText: this.getActiveHintText(),
      bossHp: null,
    };
  }

  private canOccupy(x: number, y: number, radius: number, blockHazard = false): boolean {
    const corners = [
      [x - radius, y - radius],
      [x + radius, y - radius],
      [x - radius, y + radius],
      [x + radius, y + radius],
    ];
    for (const [cx, cy] of corners) {
      const col = Math.floor(cx / this.tileSize);
      const row = Math.floor(cy / this.tileSize);
      const tile = this.getTile(col, row);
      if (tile === "#") return false;
      if (blockHazard && tile === "~") return false;
    }
    return true;
  }

  private tryMoveWithSlide(
    x: number,
    y: number,
    dx: number,
    dy: number,
    radius: number,
    blockHazard = false
  ): { x: number; y: number } {
    let nx = x;
    let ny = y;

    if (dx !== 0) {
      if (this.canOccupy(nx + dx, ny, radius, blockHazard)) {
        nx += dx;
      } else {
        // Gentle corner slide assist
        const rowCenter = (Math.floor(ny / this.tileSize) + 0.5) * this.tileSize;
        const delta = rowCenter - ny;
        if (Math.abs(delta) > 1 && Math.abs(delta) < this.tileSize * 0.48) {
          const nudge = Math.sign(delta) * Math.min(Math.abs(dx), Math.abs(delta));
          if (this.canOccupy(nx, ny + nudge, radius, blockHazard)) {
            ny += nudge;
          }
        }
      }
    }

    if (dy !== 0) {
      if (this.canOccupy(nx, ny + dy, radius, blockHazard)) {
        ny += dy;
      } else {
        const colCenter = (Math.floor(nx / this.tileSize) + 0.5) * this.tileSize;
        const delta = colCenter - nx;
        if (Math.abs(delta) > 1 && Math.abs(delta) < this.tileSize * 0.48) {
          const nudge = Math.sign(delta) * Math.min(Math.abs(dy), Math.abs(delta));
          if (this.canOccupy(nx + nudge, ny, radius, blockHazard)) {
            nx += nudge;
          }
        }
      }
    }

    return { x: nx, y: ny };
  }

  private hurtHero(pushBackToSafe = false): "lost" | undefined {
    if (this.hero.invulnTimer > 0) return undefined;
    this.hp = Math.max(0, this.hp - 1);
    this.hero.invulnTimer = 1.1;

    if (this.hp <= 0) {
      this.status = "lost";
      return "lost";
    }

    if (pushBackToSafe) {
      this.hero.x = this.hero.safeX;
      this.hero.y = this.hero.safeY;
    }
    return undefined;
  }

  public update(dt: number, controls: ControlState): ModeUpdateResult {
    if (this.status !== "playing") {
      return { hud: this.getHudSnapshot() };
    }

    const clampedDt = Math.min(Math.max(dt, 0.001), 0.05);
    this.levelElapsed += clampedDt;

    if (this.hero.invulnTimer > 0) {
      this.hero.invulnTimer = Math.max(0, this.hero.invulnTimer - clampedDt);
    }
    if (this.abilityActiveTimer > 0) {
      this.abilityActiveTimer = Math.max(0, this.abilityActiveTimer - clampedDt);
    }
    if (this.abilityCooldownTimer > 0) {
      this.abilityCooldownTimer = Math.max(0, this.abilityCooldownTimer - clampedDt);
    }

    // Trigger ability
    const actionHeld = controls.action || controls.jump;
    const actionJustPressed = actionHeld && !this.prevActionHeld;
    this.prevActionHeld = actionHeld;

    const abilityKind = this.level.ability;
    const meta = ABILITY_META[abilityKind];
    if (actionJustPressed && this.abilityCooldownTimer <= 0 && this.abilityActiveTimer <= 0) {
      this.abilityActiveTimer = meta.duration;
      this.abilityCooldownTimer = meta.cooldown;
    }

    const isDashing = abilityKind === "dash" && this.abilityActiveTimer > 0;
    const isShielded = abilityKind === "shield" && this.abilityActiveTimer > 0;
    const enemiesFrozen = abilityKind === "freeze" && this.abilityActiveTimer > 0;

    // Hero movement
    let moveX = (controls.right ? 1 : 0) - (controls.left ? 1 : 0);
    let moveY = (controls.down ? 1 : 0) - (controls.up ? 1 : 0);

    if (moveX !== 0 || moveY !== 0) {
      const len = Math.hypot(moveX, moveY);
      moveX /= len;
      moveY /= len;
      this.hero.facingDx = moveX;
      this.hero.facingDy = moveY;
    } else if (isDashing) {
      moveX = this.hero.facingDx;
      moveY = this.hero.facingDy;
    }

    const baseSpeed = this.tileSize * 3.4 * (this.game.hero.speed ?? 1);
    const speed = isDashing ? baseSpeed * 2.6 : baseSpeed;
    const radius = this.tileSize * 0.28;

    const moved = this.tryMoveWithSlide(
      this.hero.x,
      this.hero.y,
      moveX * speed * clampedDt,
      moveY * speed * clampedDt,
      radius,
      false
    );
    this.hero.x = moved.x;
    this.hero.y = moved.y;

    const heroCol = Math.floor(this.hero.x / this.tileSize);
    const heroRow = Math.floor(this.hero.y / this.tileSize);
    const currentTile = this.getTile(heroCol, heroRow);
    if (currentTile === ".") {
      this.hero.safeX = this.hero.x;
      this.hero.safeY = this.hero.y;
    } else if (currentTile === "~" && !isShielded && !isDashing) {
      const lost = this.hurtHero(true);
      if (lost) {
        return { hud: this.getHudSnapshot(), event: "lost" };
      }
    }

    // Collect keys
    for (const k of this.keys) {
      if (k.collected) continue;
      const kp = this.tileCenter(k.col, k.row);
      if (Math.hypot(this.hero.x - kp.x, this.hero.y - kp.y) < this.tileSize * 0.56) {
        k.collected = true;
        this.score += 15;
      }
    }

    // Collect bonuses
    for (const b of this.bonuses) {
      if (b.collected) continue;
      const bp = this.tileCenter(b.col, b.row);
      if (Math.hypot(this.hero.x - bp.x, this.hero.y - bp.y) < this.tileSize * 0.56) {
        b.collected = true;
        this.score += 10;
      }
    }

    // Update enemies
    const enemyRadius = this.tileSize * 0.28;
    for (const enemy of this.enemies) {
      if (!enemiesFrozen) {
        const eSpeed = this.tileSize * 1.45 * enemy.speed;
        if (enemy.behavior === "chase") {
          const dx = this.hero.x - enemy.x;
          const dy = this.hero.y - enemy.y;
          const tryDirs: Array<[number, number]> =
            Math.abs(dx) >= Math.abs(dy)
              ? [
                  [Math.sign(dx), 0],
                  [0, Math.sign(dy)],
                ]
              : [
                  [0, Math.sign(dy)],
                  [Math.sign(dx), 0],
                ];

          for (const [tx, ty] of tryDirs) {
            if (tx === 0 && ty === 0) continue;
            const stepX = tx * eSpeed * clampedDt;
            const stepY = ty * eSpeed * clampedDt;
            if (this.canOccupy(enemy.x + stepX, enemy.y + stepY, enemyRadius, true)) {
              enemy.x += stepX;
              enemy.y += stepY;
              enemy.vx = tx;
              enemy.vy = ty;
              break;
            }
          }
        } else {
          const stepX = enemy.vx * eSpeed * clampedDt;
          const stepY = enemy.vy * eSpeed * clampedDt;
          if (this.canOccupy(enemy.x + stepX, enemy.y + stepY, enemyRadius, true)) {
            enemy.x += stepX;
            enemy.y += stepY;
          } else {
            const candidates: Array<[number, number]> = [
              [-enemy.vx, -enemy.vy],
              [enemy.vy, -enemy.vx],
              [-enemy.vy, enemy.vx],
            ];
            let turned = false;
            for (const [cx, cy] of candidates) {
              if (
                this.canOccupy(
                  enemy.x + cx * eSpeed * clampedDt,
                  enemy.y + cy * eSpeed * clampedDt,
                  enemyRadius,
                  true
                )
              ) {
                enemy.vx = cx;
                enemy.vy = cy;
                turned = true;
                break;
              }
            }
            if (!turned) {
              enemy.vx = -enemy.vx;
              enemy.vy = -enemy.vy;
            }
          }
        }
      }

      // Enemy contact
      if (
        !enemiesFrozen &&
        !isShielded &&
        Math.hypot(this.hero.x - enemy.x, this.hero.y - enemy.y) < this.tileSize * 0.52
      ) {
        const lost = this.hurtHero(false);
        if (lost) {
          return { hud: this.getHudSnapshot(), event: "lost" };
        }
      }
    }

    // Check exit
    const allKeysCollected = this.keys.every((k) => k.collected);
    if (allKeysCollected) {
      const exitPos = this.tileCenter(this.level.exit.col, this.level.exit.row);
      if (Math.hypot(this.hero.x - exitPos.x, this.hero.y - exitPos.y) < this.tileSize * 0.55) {
        if (this.levelIndex + 1 < this.game.levels.length) {
          this.status = "level_complete";
          return { hud: this.getHudSnapshot(), event: "level_complete" };
        }
        this.status = "won";
        return { hud: this.getHudSnapshot(), event: "won" };
      }
    }

    return { hud: this.getHudSnapshot() };
  }

  public render(ctx: CanvasRenderingContext2D, nowSec: number): void {
    const lvl = this.level;
    const pal = this.game.palette;
    const ts = this.tileSize;

    ctx.fillStyle = pal.sky;
    ctx.fillRect(0, 0, this.canvasWidth, this.canvasHeight);

    ctx.save();
    ctx.translate(this.offsetX, this.offsetY);

    // Draw grid
    for (let r = 0; r < lvl.rows; r += 1) {
      const rowStr = lvl.grid[r] ?? "";
      for (let c = 0; c < lvl.cols; c += 1) {
        const ch = rowStr[c] ?? "#";
        const px = c * ts;
        const py = r * ts;

        if (ch === "#") {
          ctx.fillStyle = pal.platform;
          ctx.fillRect(px, py, ts, ts);
          ctx.fillStyle = shadeHex(pal.platform, 24);
          ctx.fillRect(px + 2, py + 2, ts - 4, 6);
          ctx.lineWidth = 2;
          ctx.strokeStyle = OUTLINE_COLOR;
          ctx.strokeRect(px, py, ts, ts);
        } else if (ch === "~") {
          ctx.fillStyle = pal.hazard;
          ctx.fillRect(px, py, ts, ts);
          ctx.fillStyle = shadeHex(pal.hazard, 36);
          const waveShift = Math.sin(nowSec * 3 + c) * 3;
          ctx.fillRect(px + 4 + waveShift * 0.3, py + ts * 0.3, ts - 8, 4);
          ctx.fillRect(px + 6 - waveShift * 0.3, py + ts * 0.65, ts - 12, 4);
        } else {
          ctx.fillStyle = pal.ground;
          ctx.fillRect(px, py, ts, ts);
          ctx.strokeStyle = shadeHex(pal.ground, -14);
          ctx.lineWidth = 1;
          ctx.strokeRect(px, py, ts, ts);
        }
      }
    }

    // Exit
    const exitPos = this.tileCenter(lvl.exit.col, lvl.exit.row);
    const unlocked = this.keys.every((k) => k.collected);
    if (!unlocked) {
      ctx.globalAlpha = 0.45;
    }
    drawSprite(ctx, lvl.exit.sprite, {
      x: exitPos.x,
      y: exitPos.y,
      size: ts * 0.85,
      time: nowSec,
      category: "goal",
    });
    ctx.globalAlpha = 1;

    // NPC
    if (lvl.npc) {
      const np = this.tileCenter(lvl.npc.col, lvl.npc.row);
      drawSprite(ctx, "scroll", {
        x: np.x,
        y: np.y,
        size: ts * 0.72,
        time: nowSec,
        category: "item",
      });
      // Small crisp speech badge
      ctx.fillStyle = "#FFFFFF";
      ctx.strokeStyle = OUTLINE_COLOR;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(np.x + ts * 0.24, np.y - ts * 0.26, ts * 0.16, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = OUTLINE_COLOR;
      ctx.font = `bold ${Math.max(10, Math.floor(ts * 0.22))}px sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("?", np.x + ts * 0.24, np.y - ts * 0.25);
    }

    // Keys & bonuses
    for (const k of this.keys) {
      if (k.collected) continue;
      const kp = this.tileCenter(k.col, k.row);
      drawSprite(ctx, k.sprite, {
        x: kp.x,
        y: kp.y + Math.sin(nowSec * 3.5 + k.col) * 2.5,
        size: ts * 0.68,
        time: nowSec,
        category: "item",
      });
    }

    for (const b of this.bonuses) {
      if (b.collected) continue;
      const bp = this.tileCenter(b.col, b.row);
      drawSprite(ctx, b.sprite, {
        x: bp.x,
        y: bp.y + Math.sin(nowSec * 3 + b.row) * 2,
        size: ts * 0.62,
        time: nowSec,
        category: "item",
      });
    }

    // Enemies
    const frozen = lvl.ability === "freeze" && this.abilityActiveTimer > 0;
    for (const enemy of this.enemies) {
      drawSprite(ctx, enemy.sprite, {
        x: enemy.x,
        y: enemy.y,
        size: ts * 0.78,
        facing: { dx: enemy.vx, dy: enemy.vy },
        time: nowSec,
        frozen,
        category: "enemy",
      });
    }

    // Hero
    const isShielded = lvl.ability === "shield" && this.abilityActiveTimer > 0;
    const blinkHide = this.hero.invulnTimer > 0 && Math.floor(nowSec * 14) % 2 === 0;
    if (!blinkHide) {
      drawSprite(ctx, this.game.hero.sprite, {
        x: this.hero.x,
        y: this.hero.y,
        size: ts * 0.82,
        color: this.game.hero.color,
        facing: { dx: this.hero.facingDx, dy: this.hero.facingDy },
        time: nowSec,
        shielded: isShielded,
        category: "hero",
      });
    }

    ctx.restore();
  }
}
