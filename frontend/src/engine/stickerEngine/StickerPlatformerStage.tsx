import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import {
  formatCoinMultiplier,
  type GameDefinition,
  type StickerAbility,
} from "@kids-game/shared";
import { Capacitor } from "@capacitor/core";
import {
  ArrowLeft,
  ArrowUp,
  Award,
  Coins,
  FastForward,
  Flag,
  Heart,
  Home,
  KeyRound,
  Menu,
  Play,
  RotateCcw,
  Shield,
  Sliders,
  Smartphone,
  Sparkles,
  Star,
  Trophy,
  Volume2,
  VolumeX,
  Zap,
} from "lucide-react";
import { playRetroSfx } from "../retroAudio.ts";
import { setAmbientMuted, startAmbient, stopAmbient } from "../ambientAudio.ts";
import {
  computeVictoryStars,
  continueFromCheckpoint,
  createStickerWorld,
  stepStickerWorld,
  type StickerWorldState,
} from "./physics.ts";
import { renderStickerWorld } from "./vectorRenderer.ts";

export interface StickerStageMenuAction {
  id: string;
  label: string;
  icon: ReactNode;
  variant?: "coral" | "teal" | "white" | "danger";
  onClick: () => void;
  disabled?: boolean;
}

export interface StickerPlatformerStageProps {
  game: GameDefinition;
  title?: string;
  bootKey?: string | number;
  fullscreen?: boolean;
  menuActions?: StickerStageMenuAction[];
  onBack?: () => void;
  onEdit?: () => void;
  onVictory?: (summary: { collected: number; stars: 1 | 2 | 3 }) => void;
  awardedCoins?: number | null;
  awardedMultiplier?: number | null;
  awardedXp?: number | null;
  onRestartRun?: () => void;
}

const STICK_RADIUS = 54;
const STICK_DEADZONE = 0.14;

function AbilityIcon({ ability }: { ability: StickerAbility }) {
  if (ability === "dash") return <FastForward size={30} strokeWidth={2.6} />;
  if (ability === "shoot") return <Zap size={30} strokeWidth={2.6} />;
  return <Sparkles size={30} strokeWidth={2.6} />;
}

/**
 * Landscape 16:9 Sticker-Vector Platformer Stage with:
 * - Slim top HUD
 * - Left translucent Roblox-style virtual joystick
 * - Right R1 translucent double-ring Jump (teal) + Ability (coral) buttons (ZERO backdrop-filter)
 */
export function StickerPlatformerStage({
  game,
  title,
  bootKey,
  fullscreen,
  menuActions: _menuActions,
  onBack,
  onEdit,
  onVictory,
  awardedCoins,
  awardedMultiplier,
  awardedXp,
  onRestartRun,
}: StickerPlatformerStageProps) {
  const stickerDef = game.stickerPlatformer;
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const worldRef = useRef<StickerWorldState | null>(null);

  const stickMoveXRef = useRef(0);
  const stickMoveYRef = useRef(0);
  const keyMoveLeftRef = useRef(false);
  const keyMoveRightRef = useRef(false);
  const keyMoveDownRef = useRef(false);
  const jumpHeldRef = useRef(false);
  const jumpPressedRef = useRef(false);
  const abilityPressedRef = useRef(false);

  const [muted, setMuted] = useState(false);
  const mutedRef = useRef(false);
  mutedRef.current = muted;

  const [hud, setHud] = useState({
    actIndex: 0,
    totalActs: stickerDef?.acts.length ?? 3,
    lives: stickerDef?.lives ?? 3,
    maxLives: stickerDef?.lives ?? 3,
    collected: 0,
    keysCollected: 0,
    keysTotal: stickerDef?.acts[0]?.keys?.length ?? 0,
    hasShield: false,
    checkpointActivated: false,
    victoryStars: 1 as 1 | 2 | 3,
    status: "playing" as StickerWorldState["status"],
    cooldownPct: 0,
  });

  const [stickThumb, setStickThumb] = useState({ x: 0, y: 0, active: false });
  const stickPointerIdRef = useRef<number | null>(null);
  const stickBaseRef = useRef<HTMLDivElement | null>(null);

  const [isPortrait, setIsPortrait] = useState(
    () => typeof window !== "undefined" && window.innerHeight > window.innerWidth + 40
  );
  const [allowPortraitPlay, setAllowPortraitPlay] = useState(false);
  const [paused, setPaused] = useState(false);
  const [closingPause, setClosingPause] = useState(false);
  const [closingEndModal, setClosingEndModal] = useState(false);
  const closingEndModalRef = useRef(false);
  const closeTimerRef = useRef<number | null>(null);
  const portraitBlocked = !Capacitor.isNativePlatform() && isPortrait && !allowPortraitPlay;
  const effectivelyPaused = (paused && !closingPause) || portraitBlocked;
  const pausedRef = useRef(false);
  pausedRef.current = effectivelyPaused;
  const victorySignaledRef = useRef(false);
  const onVictoryRef = useRef(onVictory);
  onVictoryRef.current = onVictory;
  const onRestartRunRef = useRef(onRestartRun);
  onRestartRunRef.current = onRestartRun;

  useEffect(() => {
    return () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const checkOrientation = () => {
      setIsPortrait(window.innerHeight > window.innerWidth + 40);
    };
    window.addEventListener("resize", checkOrientation);

    const orientationApi = (
      screen as unknown as { orientation?: { lock?: (mode: string) => Promise<void> } }
    ).orientation;
    orientationApi?.lock?.("landscape").catch(() => {
      // Ignore desktop / iOS Safari lock rejection cleanly
    });

    return () => {
      window.removeEventListener("resize", checkOrientation);
    };
  }, []);

  const initWorld = useCallback(() => {
    if (!stickerDef) return;
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    setPaused(false);
    setClosingPause(false);
    setClosingEndModal(false);
    closingEndModalRef.current = false;
    victorySignaledRef.current = false;
    onRestartRunRef.current?.();
    const w = createStickerWorld(stickerDef);
    worldRef.current = w;
    setHud({
      actIndex: 0,
      totalActs: stickerDef.acts.length,
      lives: w.lives,
      maxLives: w.maxLives,
      collected: 0,
      keysCollected: 0,
      keysTotal: w.keys.length,
      hasShield: w.player.hasShield,
      checkpointActivated: false,
      victoryStars: 1,
      status: "playing",
      cooldownPct: 0,
    });
  }, [stickerDef]);

  const handleClosePause = useCallback(() => {
    if (!paused || closingPause) return;
    setClosingPause(true);
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
    }
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      setPaused(false);
      setClosingPause(false);
    }, 220);
  }, [paused, closingPause]);

  const handleRestartSmooth = useCallback(() => {
    if (closingEndModalRef.current || closingPause) return;
    if (hud.status === "victory" || hud.status === "gameover") {
      closingEndModalRef.current = true;
      setClosingEndModal(true);
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
      closeTimerRef.current = window.setTimeout(() => {
        closeTimerRef.current = null;
        initWorld();
      }, 220);
    } else if (paused) {
      setClosingPause(true);
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
      closeTimerRef.current = window.setTimeout(() => {
        closeTimerRef.current = null;
        initWorld();
      }, 220);
    } else {
      initWorld();
    }
  }, [hud.status, paused, closingPause, initWorld]);

  const handleContinueFromCheckpoint = useCallback(() => {
    const w = worldRef.current;
    if (!w || closingEndModalRef.current) return;
    continueFromCheckpoint(w);
    setPaused(false);
    setClosingPause(false);
    closingEndModalRef.current = true;
    setClosingEndModal(true);
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
    }
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      closingEndModalRef.current = false;
      setClosingEndModal(false);
      setHud({
        actIndex: w.actIndex,
        totalActs: w.game.acts.length,
        lives: w.lives,
        maxLives: w.maxLives,
        collected: w.collectedTotal,
        keysCollected: w.keys.filter((k) => k.collected).length,
        keysTotal: w.keys.length,
        hasShield: w.player.hasShield,
        checkpointActivated: w.checkpoints.some((cp) => cp.activated),
        victoryStars: 1,
        status: "playing",
        cooldownPct: 0,
      });
    }, 240);
  }, []);

  useEffect(() => {
    setAmbientMuted(muted);
    if (!stickerDef || muted || effectivelyPaused || hud.status !== "playing") {
      stopAmbient();
      return;
    }
    const actHasBoss =
      Boolean(worldRef.current?.boss?.alive) ||
      Boolean(stickerDef.acts[hud.actIndex]?.boss);
    const kind = actHasBoss ? "boss" : (stickerDef.ambient ?? "adventure");
    startAmbient(kind, muted);
  }, [stickerDef, hud.actIndex, hud.status, effectivelyPaused, muted]);

  useEffect(() => {
    return () => {
      stopAmbient();
    };
  }, []);

  useEffect(() => {
    initWorld();
  }, [initWorld, bootKey]);

  // Keyboard support
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) {
        return;
      }
      if (e.code === "ArrowLeft" || e.code === "KeyA") keyMoveLeftRef.current = true;
      if (e.code === "ArrowRight" || e.code === "KeyD") keyMoveRightRef.current = true;
      if (e.code === "ArrowDown" || e.code === "KeyS") keyMoveDownRef.current = true;
      if (e.code === "Space" || e.code === "ArrowUp" || e.code === "KeyW") {
        e.preventDefault();
        if (!jumpHeldRef.current) jumpPressedRef.current = true;
        jumpHeldRef.current = true;
      }
      if (e.code === "ShiftLeft" || e.code === "ShiftRight" || e.code === "KeyE" || e.code === "KeyK") {
        if (!e.repeat) {
          abilityPressedRef.current = true;
        }
      }
      if (e.code === "Escape" || e.code === "KeyP") {
        if (paused) {
          handleClosePause();
        } else {
          setPaused(true);
        }
      }
      if (e.code === "KeyR") {
        initWorld();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === "ArrowLeft" || e.code === "KeyA") keyMoveLeftRef.current = false;
      if (e.code === "ArrowRight" || e.code === "KeyD") keyMoveRightRef.current = false;
      if (e.code === "ArrowDown" || e.code === "KeyS") keyMoveDownRef.current = false;
      if (e.code === "Space" || e.code === "ArrowUp" || e.code === "KeyW") {
        jumpHeldRef.current = false;
      }
    };

    const clearHeldInputs = () => {
      keyMoveLeftRef.current = false;
      keyMoveRightRef.current = false;
      keyMoveDownRef.current = false;
      jumpHeldRef.current = false;
      jumpPressedRef.current = false;
      abilityPressedRef.current = false;
    };

    const onVisibilityChange = () => {
      if (document.hidden) clearHeldInputs();
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", clearHeldInputs);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", clearHeldInputs);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [initWorld, paused, handleClosePause]);

  useEffect(() => {
    if (!effectivelyPaused) return;
    keyMoveLeftRef.current = false;
    keyMoveRightRef.current = false;
    keyMoveDownRef.current = false;
    jumpHeldRef.current = false;
    jumpPressedRef.current = false;
    abilityPressedRef.current = false;
  }, [effectivelyPaused]);

  // Main animation loop
  useEffect(() => {
    let rafId = 0;
    let lastTs = performance.now();
    let hudAccumulator = 0;

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;

      const world = worldRef.current;
      const canvas = canvasRef.current;

      if (world && canvas) {
        const keyAxis = (keyMoveRightRef.current ? 1 : 0) - (keyMoveLeftRef.current ? 1 : 0);
        const moveX = keyAxis !== 0 ? keyAxis : stickMoveXRef.current;
        const moveY = keyMoveDownRef.current ? 1 : stickMoveYRef.current;
        const diveHeld = keyMoveDownRef.current;

        if (!pausedRef.current) {
          stepStickerWorld(
            world,
            {
              moveX,
              moveY,
              diveHeld,
              jumpHeld: jumpHeldRef.current,
              jumpPressed: jumpPressedRef.current,
              abilityPressed: abilityPressedRef.current,
            },
            dt
          );
          jumpPressedRef.current = false;
          abilityPressedRef.current = false;

          for (const sfx of world.sfxEvents) {
            playRetroSfx(sfx, mutedRef.current);
          }

          if (world.status === "victory" && !victorySignaledRef.current) {
            victorySignaledRef.current = true;
            onVictoryRef.current?.({
              collected: world.collectedTotal,
              stars: computeVictoryStars(world),
            });
          }
        } else {
          jumpPressedRef.current = false;
          abilityPressedRef.current = false;
        }

        hudAccumulator += dt;
        if (hudAccumulator >= 0.08 || world.status !== "playing") {
          hudAccumulator = 0;
          setHud((prev) => {
            const nextCd = Math.min(1, world.player.abilityCooldown / 0.85);
            const keysCollected = world.keys.filter((k) => k.collected).length;
            const keysTotal = world.keys.length;
            const checkpointActivated = world.checkpoints.some((cp) => cp.activated);
            const nextStatus = closingEndModalRef.current ? prev.status : world.status;
            const victoryStars =
              nextStatus === "victory" ? computeVictoryStars(world) : prev.victoryStars;
            if (
              prev.actIndex === world.actIndex &&
              prev.lives === world.lives &&
              prev.collected === world.collectedTotal &&
              prev.keysCollected === keysCollected &&
              prev.keysTotal === keysTotal &&
              prev.hasShield === world.player.hasShield &&
              prev.checkpointActivated === checkpointActivated &&
              prev.victoryStars === victoryStars &&
              prev.status === nextStatus &&
              Math.abs(prev.cooldownPct - nextCd) < 0.05
            ) {
              return prev;
            }
            return {
              actIndex: world.actIndex,
              totalActs: world.game.acts.length,
              lives: world.lives,
              maxLives: world.maxLives,
              collected: world.collectedTotal,
              keysCollected,
              keysTotal,
              hasShield: world.player.hasShield,
              checkpointActivated,
              victoryStars,
              status: nextStatus,
              cooldownPct: nextCd,
            };
          });
        }

        const rect = canvas.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          const dpr = Math.min(2, window.devicePixelRatio || 1);
          const targetW = Math.round(rect.width * dpr);
          const targetH = Math.round(rect.height * dpr);
          if (canvas.width !== targetW || canvas.height !== targetH) {
            canvas.width = targetW;
            canvas.height = targetH;
          }
          const ctx = canvas.getContext("2d");
          if (ctx) {
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            renderStickerWorld(ctx, world, rect.width, rect.height);
          }
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, []);

  // Left Roblox virtual joystick pointer handlers
  const updateStickFromPointer = (clientX: number, clientY: number) => {
    const base = stickBaseRef.current;
    if (!base) return;
    const rect = base.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > STICK_RADIUS) {
      dx = (dx / dist) * STICK_RADIUS;
      dy = (dy / dist) * STICK_RADIUS;
    }
    const normX = dx / STICK_RADIUS;
    const normY = dy / STICK_RADIUS;
    stickMoveXRef.current = Math.abs(normX) < STICK_DEADZONE ? 0 : normX;
    stickMoveYRef.current = Math.abs(normY) < STICK_DEADZONE ? 0 : normY;
    setStickThumb({ x: dx, y: dy * 0.45, active: true });
  };

  const handleStickDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    stickPointerIdRef.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    updateStickFromPointer(e.clientX, e.clientY);
  };

  const handleStickMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (stickPointerIdRef.current !== e.pointerId) return;
    e.preventDefault();
    updateStickFromPointer(e.clientX, e.clientY);
  };

  const handleStickUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (stickPointerIdRef.current !== e.pointerId) return;
    stickPointerIdRef.current = null;
    stickMoveXRef.current = 0;
    stickMoveYRef.current = 0;
    setStickThumb({ x: 0, y: 0, active: false });
  };

  if (!stickerDef) {
    return (
      <div className="studio-empty-stage">
        <p>Эта игра в устаревшем формате. Создай новую игру голосом.</p>
        {onBack && (
          <button type="button" className="studio-btn-primary" onClick={onBack}>
            Назад
          </button>
        )}
      </div>
    );
  }

  return (
    <div className={`sticker-stage-wrap ${fullscreen ? "is-fullscreen" : ""}`}>
      <div className="sticker-viewport">
        <canvas ref={canvasRef} className="sticker-canvas" aria-label={title || game.title} />

        {/* Minimal Translucent Top HUD tucked into corners */}
        <div className="sticker-hud">
          <div className="sticker-hud-left">
            {onBack && (
              <button
                type="button"
                className="sticker-hud-icon-btn"
                onClick={onBack}
                aria-label="Назад"
                title="Назад"
              >
                <ArrowLeft size={18} strokeWidth={2.5} />
              </button>
            )}
            <div className="sticker-hud-pill" aria-label={`Акт ${hud.actIndex + 1} из ${hud.totalActs}`}>
              <span className="sticker-hud-act">
                {hud.actIndex + 1}/{hud.totalActs}
              </span>
            </div>
          </div>

          <div className="sticker-hud-right">
            <div className="sticker-hud-cluster">
              <div className="sticker-hud-hearts" aria-label={`Жизни: ${hud.lives}`}>
                {Array.from({ length: hud.maxLives }).map((_, idx) => (
                  <Heart
                    key={idx}
                    size={15}
                    strokeWidth={2.4}
                    className={idx < hud.lives ? "is-full" : "is-empty"}
                    fill={idx < hud.lives ? "#FF5A36" : "transparent"}
                  />
                ))}
              </div>
              <span className="sticker-hud-stat" aria-label={`Собрано: ${hud.collected}`}>
                <Sparkles size={13} strokeWidth={2.4} />
                <span>{hud.collected}</span>
              </span>
              {hud.keysTotal > 0 && (
                <span className="sticker-hud-stat is-key" aria-label={`Ключи: ${hud.keysCollected}/${hud.keysTotal}`}>
                  <KeyRound size={13} strokeWidth={2.4} />
                  <span>
                    {hud.keysCollected}/{hud.keysTotal}
                  </span>
                </span>
              )}
              {hud.hasShield && (
                <span className="sticker-hud-stat is-shield" aria-label="Щит активен">
                  <Shield size={13} strokeWidth={2.4} />
                </span>
              )}
            </div>

            <button
              type="button"
              className="sticker-hud-icon-btn"
              onClick={() => setPaused(true)}
              aria-label="Меню"
              title="Меню"
            >
              <Menu size={18} strokeWidth={2.4} />
            </button>
          </div>
        </div>

        {/* Left Control: Roblox Translucent Virtual Joystick */}
        <div
          ref={stickBaseRef}
          className={`sticker-stick-base ${stickThumb.active ? "is-active" : ""}`}
          onPointerDown={handleStickDown}
          onPointerMove={handleStickMove}
          onPointerUp={handleStickUp}
          onPointerCancel={handleStickUp}
          aria-label="Джойстик движения"
        >
          <div
            className="sticker-stick-thumb"
            style={{
              transform: `translate(${stickThumb.x}px, ${stickThumb.y}px)`,
            }}
          />
        </div>

        {/* Right Control: R1 Translucent Double-Ring Jump + Ability */}
        <div className="sticker-r1-pad">
          <button
            type="button"
            className="sticker-r1-ability"
            style={{ opacity: hud.cooldownPct > 0.05 ? 0.52 : 1 }}
            onPointerDown={(e) => {
              e.preventDefault();
              abilityPressedRef.current = true;
            }}
            aria-label={
              stickerDef.ability === "dash"
                ? "Рывок"
                : stickerDef.ability === "shoot"
                  ? "Выстрел"
                  : "Звёздный рывок"
            }
            title={
              stickerDef.ability === "dash"
                ? "Рывок"
                : stickerDef.ability === "shoot"
                  ? "Выстрел"
                  : "Звёздный рывок"
            }
          >
            <AbilityIcon ability={stickerDef.ability} />
          </button>

          <button
            type="button"
            className="sticker-r1-jump"
            onPointerDown={(e) => {
              e.preventDefault();
              try {
                e.currentTarget.setPointerCapture(e.pointerId);
              } catch {
                // Ignore synthetic pointer capture error
              }
              jumpPressedRef.current = true;
              jumpHeldRef.current = true;
            }}
            onPointerUp={() => {
              jumpHeldRef.current = false;
            }}
            onPointerCancel={() => {
              jumpHeldRef.current = false;
            }}
            onPointerLeave={() => {
              jumpHeldRef.current = false;
            }}
            aria-label="Прыжок"
          >
            <ArrowUp size={42} strokeWidth={2.8} />
          </button>
        </div>

        {/* Clean Compact Pause Card (4 core buttons only; all management lives on the Game Page) */}
        {paused && hud.status === "playing" && (
          <div className={`sticker-v3-overlay ${closingPause ? "is-closing" : ""}`}>
            <div className="sticker-v3-card">
              <div className="sticker-v3-icon is-teal">
                <Play size={22} fill="currentColor" />
              </div>
              <div className="sticker-v3-title">Пауза</div>
              <div className="sticker-v3-btns">
                <button
                  type="button"
                  className="studio-v3-btn is-teal"
                  onClick={handleClosePause}
                >
                  <Play size={16} fill="currentColor" />
                  <span>Играть</span>
                </button>
                <button
                  type="button"
                  className="studio-v3-btn is-white"
                  onClick={handleRestartSmooth}
                >
                  <RotateCcw size={16} />
                  <span>Заново</span>
                </button>
                <button
                  type="button"
                  className="studio-v3-btn is-white"
                  onClick={() => setMuted((m) => !m)}
                >
                  {muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
                  <span>{muted ? "Тихо" : "Звук"}</span>
                </button>
                {onBack && (
                  <button
                    type="button"
                    className="studio-v3-btn is-coral"
                    onClick={() => {
                      setPaused(false);
                      onBack();
                    }}
                  >
                    <Home size={16} />
                    <span>Выйти</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Portrait phone hint (Variant 3 Frameless) */}
        {!Capacitor.isNativePlatform() && isPortrait && !allowPortraitPlay && (
          <div className="sticker-v3-overlay">
            <div className="sticker-v3-card">
              <div className="sticker-v3-icon is-teal">
                <Smartphone size={26} strokeWidth={2.3} />
              </div>
              <div className="sticker-v3-title">Поверни телефон</div>
              <button
                type="button"
                className="studio-v3-btn is-white"
                onClick={() => setAllowPortraitPlay(true)}
              >
                <Play size={16} fill="currentColor" />
                <span>Играть так</span>
              </button>
            </div>
          </div>
        )}

        {/* Victory / Game Over Card */}
        {(hud.status === "victory" || hud.status === "gameover" || closingEndModal) && (
          <div className={`sticker-v3-overlay ${closingEndModal ? "is-closing" : ""}`}>
            <div className="sticker-v3-card">
              <div className={`sticker-v3-icon ${hud.status === "victory" ? "is-teal" : "is-coral"}`}>
                {hud.status === "victory" ? (
                  <Trophy size={24} strokeWidth={2.4} />
                ) : (
                  <Heart size={24} strokeWidth={2.4} />
                )}
              </div>
              <div className="sticker-v3-title">
                {hud.status === "victory" ? "Победа!" : "Попробуй ещё"}
              </div>
              {hud.status === "victory" && (
                <>
                  <div className="sticker-victory-stars" aria-label={`Звёзды: ${hud.victoryStars} из 3`}>
                    {[0, 1, 2].map((idx) => {
                      const earned = idx < hud.victoryStars;
                      return (
                        <Star
                          key={idx}
                          size={28}
                          strokeWidth={2.4}
                          className={`sticker-victory-star ${earned ? "is-earned" : "is-empty"}`}
                          style={{ animationDelay: `${idx * 110}ms` }}
                          fill={earned ? "#FACC15" : "transparent"}
                        />
                      );
                    })}
                  </div>
                  <div className="sticker-victory-stats">
                    <Sparkles size={14} strokeWidth={2.4} />
                    <span>Собрано: {hud.collected}</span>
                  </div>
                  {((awardedCoins != null && awardedCoins > 0) ||
                    (awardedXp != null && awardedXp > 0)) && (
                    <div className="sticker-victory-rewards">
                      {awardedCoins != null && awardedCoins > 0 && (
                        <div className="sticker-victory-reward">
                          <Coins size={15} strokeWidth={2.5} />
                          <span>+{awardedCoins} монет</span>
                          {awardedMultiplier != null && awardedMultiplier > 1 && (
                            <span className="sticker-victory-mult gbc-mono">
                              {formatCoinMultiplier(awardedMultiplier)}
                            </span>
                          )}
                        </div>
                      )}
                      {awardedXp != null && awardedXp > 0 && (
                        <div className="sticker-victory-xp gbc-mono">
                          <Award size={14} strokeWidth={2.5} />
                          <span>+{awardedXp} XP</span>
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}
              <div className="sticker-v3-btns">
                {hud.status === "gameover" && (hud.checkpointActivated || hud.actIndex > 0) ? (
                  <>
                    <button
                      type="button"
                      className="studio-v3-btn is-teal"
                      onClick={handleContinueFromCheckpoint}
                    >
                      <Flag size={16} strokeWidth={2.5} />
                      <span>{hud.checkpointActivated ? "С чекпоинта" : "С начала акта"}</span>
                    </button>
                    <button
                      type="button"
                      className="studio-v3-btn is-white"
                      onClick={handleRestartSmooth}
                    >
                      <RotateCcw size={16} strokeWidth={2.5} />
                      <span>Заново</span>
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    className={`studio-v3-btn ${hud.status === "victory" ? "is-teal" : "is-coral"}`}
                    onClick={handleRestartSmooth}
                  >
                    <RotateCcw size={16} strokeWidth={2.5} />
                    <span>Заново</span>
                  </button>
                )}
                {hud.status === "gameover" && onEdit ? (
                  <button type="button" className="studio-v3-btn is-white" onClick={onEdit}>
                    <Sliders size={16} strokeWidth={2.4} />
                    <span>Изменить</span>
                  </button>
                ) : onBack ? (
                  <button type="button" className="studio-v3-btn is-white" onClick={onBack}>
                    <Home size={16} strokeWidth={2.4} />
                    <span>К игре</span>
                  </button>
                ) : null}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
