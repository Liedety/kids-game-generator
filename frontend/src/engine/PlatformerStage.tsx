import { useCallback, useEffect, useRef, useState } from "react";
import { getGameLevels, type GameDefinition } from "@kids-game/shared";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp } from "lucide-react";
import {
  createPlatformerState,
  RENDER_SCALE,
  renderPlatformerFrame,
  stepPlatformer,
  VIEW_H,
  VIEW_W,
  type PlatformerInput,
  type PlatformerSimState,
} from "./platformerCore.ts";
import { playRetroSfx } from "./retroAudio.ts";

export interface PlatformerStageProps {
  game: GameDefinition;
  bootKey?: string | number;
  compact?: boolean;
}

type ButtonKey = "left" | "right" | "up" | "down" | "a" | "b";

const INITIAL_PRESSED: Record<ButtonKey, boolean> = {
  left: false,
  right: false,
  up: false,
  down: false,
  a: false,
  b: false,
};

/** Teal Pebble Game Boy handheld console (sliding pointer-capture D-Pad + adaptive controls). */
export function PlatformerStage({ game, bootKey, compact = false }: PlatformerStageProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const simRef = useRef<PlatformerSimState>(
    createPlatformerState(game, 0, { showIntroCard: Boolean(game.introLine) })
  );
  const inputRef = useRef<PlatformerInput>({
    left: false,
    right: false,
    jumpPressed: false,
    jumpHeld: false,
    dashPressed: false,
  });

  const [muted, setMuted] = useState(false);
  const mutedRef = useRef(muted);
  mutedRef.current = muted;

  const [booting, setBooting] = useState(true);
  const [pressed, setPressed] = useState<Record<ButtonKey, boolean>>(INITIAL_PRESSED);
  const totalLevels = getGameLevels(game).length;
  const [currentLevelIdx, setCurrentLevelIdx] = useState(0);
  const levelIdxRef = useRef(0);

  const isShootAction = game.hero.action === "shoot";
  const bLabel = isShootAction ? "ВЫСТРЕЛ" : "РЫВОК";

  const setBtnPressed = useCallback((key: ButtonKey, isDown: boolean) => {
    setPressed((prev) => (prev[key] === isDown ? prev : { ...prev, [key]: isDown }));
  }, []);

  const dpadPointerIdRef = useRef<number | null>(null);
  const dpadDirRef = useRef<"left" | "right" | "up" | "down" | null>(null);

  const applyDpadDirection = useCallback(
    (nextDir: "left" | "right" | "up" | "down" | null) => {
      const prevDir = dpadDirRef.current;
      if (prevDir === nextDir) return;
      dpadDirRef.current = nextDir;

      inputRef.current.left = nextDir === "left";
      inputRef.current.right = nextDir === "right";

      if (nextDir === "up" && prevDir !== "up") {
        inputRef.current.jumpPressed = true;
        inputRef.current.jumpHeld = true;
      } else if (prevDir === "up" && nextDir !== "up") {
        inputRef.current.jumpHeld = false;
      }

      if (nextDir === "down" && prevDir !== "down") {
        inputRef.current.dashPressed = true;
      }

      setPressed((prev) => ({
        ...prev,
        left: nextDir === "left",
        right: nextDir === "right",
        up: nextDir === "up",
        down: nextDir === "down",
      }));
    },
    []
  );

  const computeDpadDirection = (
    el: HTMLDivElement,
    clientX: number,
    clientY: number
  ): "left" | "right" | "up" | "down" | null => {
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = clientX - cx;
    const dy = clientY - cy;
    const deadzone = Math.min(rect.width, rect.height) * 0.11;
    if (Math.hypot(dx, dy) < deadzone) {
      return null;
    }
    if (Math.abs(dx) >= Math.abs(dy)) {
      return dx < 0 ? "left" : "right";
    }
    return dy < 0 ? "up" : "down";
  };

  const restartGame = useCallback(
    (showIntro = false) => {
      simRef.current = createPlatformerState(game, 0, {
        showIntroCard: showIntro && Boolean(game.introLine),
      });
      inputRef.current.jumpPressed = false;
      inputRef.current.dashPressed = false;
      levelIdxRef.current = 0;
      setCurrentLevelIdx(0);
    },
    [game]
  );

  // Reset simulation and play LCD shutter boot wipe whenever game or bootKey changes
  useEffect(() => {
    restartGame(true);
    setBooting(true);
    const timer = window.setTimeout(() => setBooting(false), 290);
    return () => window.clearTimeout(timer);
  }, [restartGame, bootKey]);

  // Main 60fps simulation & render loop
  useEffect(() => {
    let rafId = 0;
    let lastTs = 0;

    const frame = (ts: number) => {
      if (!lastTs) lastTs = ts;
      const dt = (ts - lastTs) / 1000;
      lastTs = ts;

      const sfxList = stepPlatformer(simRef.current, game, inputRef.current, dt);
      inputRef.current.jumpPressed = false;
      inputRef.current.dashPressed = false;

      if (simRef.current.levelIndex !== levelIdxRef.current) {
        levelIdxRef.current = simRef.current.levelIndex;
        setCurrentLevelIdx(simRef.current.levelIndex);
      }

      if (!mutedRef.current) {
        for (const sfx of sfxList) {
          playRetroSfx(sfx, false);
        }
      }

      const canvas = canvasRef.current;
      const ctx = canvas?.getContext("2d");
      if (ctx) {
        ctx.imageSmoothingEnabled = false;
        renderPlatformerFrame(ctx, simRef.current, game, ts);
      }

      rafId = window.requestAnimationFrame(frame);
    };

    rafId = window.requestAnimationFrame(frame);
    return () => window.cancelAnimationFrame(rafId);
  }, [game]);

  // Keyboard support synced cleanly with live button highlights
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) {
        return;
      }

      if (e.code === "ArrowLeft" || e.code === "KeyA") {
        inputRef.current.left = true;
        setBtnPressed("left", true);
      } else if (e.code === "ArrowRight" || e.code === "KeyD") {
        inputRef.current.right = true;
        setBtnPressed("right", true);
      } else if (e.code === "Space" || e.code === "ArrowUp" || e.code === "KeyW") {
        e.preventDefault();
        if (!e.repeat) {
          inputRef.current.jumpPressed = true;
        }
        inputRef.current.jumpHeld = true;
        setBtnPressed(e.code === "ArrowUp" || e.code === "KeyW" ? "up" : "a", true);
      } else if (
        e.code === "ShiftLeft" ||
        e.code === "ShiftRight" ||
        e.code === "KeyZ" ||
        e.code === "KeyX"
      ) {
        if (!e.repeat) {
          inputRef.current.dashPressed = true;
        }
        setBtnPressed("b", true);
      } else if (!e.ctrlKey && !e.metaKey && !e.altKey && e.code === "KeyR") {
        restartGame(false);
      } else if (!e.ctrlKey && !e.metaKey && !e.altKey && e.code === "KeyM") {
        setMuted((prev) => !prev);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === "ArrowLeft" || e.code === "KeyA") {
        inputRef.current.left = false;
        setBtnPressed("left", false);
      } else if (e.code === "ArrowRight" || e.code === "KeyD") {
        inputRef.current.right = false;
        setBtnPressed("right", false);
      } else if (e.code === "Space" || e.code === "ArrowUp" || e.code === "KeyW") {
        inputRef.current.jumpHeld = false;
        setBtnPressed(e.code === "ArrowUp" || e.code === "KeyW" ? "up" : "a", false);
      } else if (
        e.code === "ShiftLeft" ||
        e.code === "ShiftRight" ||
        e.code === "KeyZ" ||
        e.code === "KeyX"
      ) {
        setBtnPressed("b", false);
      }
    };

    const releaseAll = () => {
      inputRef.current.left = false;
      inputRef.current.right = false;
      inputRef.current.jumpHeld = false;
      setPressed(INITIAL_PRESSED);
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", releaseAll);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", releaseAll);
    };
  }, [restartGame, setBtnPressed]);

  const speakerDots = Array.from({ length: 20 });

  return (
    <section
      className={compact ? "gbc-play-unit gbc-play-unit--compact" : "gbc-play-unit"}
      aria-label={game.title}
    >
      {/* Clean asymmetric dark bezel (zero third-party brand logo) */}
      <div className="gbc-lens">
        <div
          className="gbc-lcd-frame"
          onClick={() => {
            if (simRef.current.introCardActive) {
              simRef.current.introCardActive = false;
            } else if (simRef.current.won) {
              restartGame(false);
            }
          }}
        >
          <canvas
            ref={canvasRef}
            width={VIEW_W * RENDER_SCALE}
            height={VIEW_H * RENDER_SCALE}
            className="gbc-pixel-canvas"
          />
          {booting && <div className="lcd-boot-shutter" />}
        </div>

        <div
          className="gbc-wordmark"
          style={{ justifyContent: "space-between", padding: "0 4px" }}
        >
          <span style={{ fontSize: "9px", fontWeight: 800, opacity: 0.72 }}>
            {totalLevels > 1 ? `УР. ${currentLevelIdx + 1}/${totalLevels}` : "АРКАДА"}
          </span>
          <span style={{ fontSize: "9px", fontWeight: 800, opacity: 0.78 }}>
            {muted ? "ЗВУК ВЫКЛ" : "ЗВУК ВКЛ"}
          </span>
        </div>
      </div>

      {/* Tactile Teal Pebble control deck with sliding pointer-capture D-Pad */}
      <div className="gbc-deck" onContextMenu={(e) => e.preventDefault()}>
        <div className="gbc-main-controls">
          {/* Molded Sliding Cross D-Pad */}
          <div
            className="dpad-cross"
            role="group"
            aria-label="Крестовина управления"
            onPointerDown={(e) => {
              e.preventDefault();
              dpadPointerIdRef.current = e.pointerId;
              try {
                e.currentTarget.setPointerCapture(e.pointerId);
              } catch {
                // Ignore in non-DOM test environments
              }
              applyDpadDirection(
                computeDpadDirection(e.currentTarget, e.clientX, e.clientY)
              );
            }}
            onPointerMove={(e) => {
              if (dpadPointerIdRef.current !== e.pointerId) return;
              applyDpadDirection(
                computeDpadDirection(e.currentTarget, e.clientX, e.clientY)
              );
            }}
            onPointerUp={(e) => {
              if (dpadPointerIdRef.current !== e.pointerId) return;
              dpadPointerIdRef.current = null;
              try {
                e.currentTarget.releasePointerCapture(e.pointerId);
              } catch {
                // Ignore capture release errors
              }
              applyDpadDirection(null);
            }}
            onPointerCancel={(e) => {
              if (dpadPointerIdRef.current !== e.pointerId) return;
              dpadPointerIdRef.current = null;
              applyDpadDirection(null);
            }}
          >
            <div className="dpad-dish" />
            <div className="dpad-arm dpad-h">
              <div
                aria-label="Влево"
                className={`dpad-hit dpad-hit-left ${pressed.left ? "is-pressed" : ""}`}
              >
                <ArrowLeft size={22} strokeWidth={2.8} />
              </div>
              <span className="dpad-spacer" />
              <div
                aria-label="Вправо"
                className={`dpad-hit dpad-hit-right ${pressed.right ? "is-pressed" : ""}`}
              >
                <ArrowRight size={22} strokeWidth={2.8} />
              </div>
            </div>

            <div className="dpad-arm dpad-v">
              <div
                aria-label="Прыжок вверх"
                className={`dpad-hit dpad-hit-up ${pressed.up ? "is-pressed" : ""}`}
              >
                <ArrowUp size={20} strokeWidth={2.8} />
              </div>
              <span className="dpad-spacer-v" />
              <div
                aria-label="Рывок вниз"
                className={`dpad-hit dpad-hit-down ${pressed.down ? "is-pressed" : ""}`}
              >
                <ArrowDown size={20} strokeWidth={2.8} />
              </div>
            </div>

            <div className="dpad-core">
              <div className="dpad-dimple" />
            </div>
          </div>

          {/* Diagonal convex round B & A buttons */}
          <div className="ab-well">
            <div className="ab-oval-recess" />

            <div className="ab-slot ab-slot-b">
              <button
                type="button"
                className={`gbc-round-btn ${pressed.b ? "is-pressed" : ""}`}
                aria-label={`${bLabel} B`}
                onPointerDown={(e) => {
                  e.preventDefault();
                  inputRef.current.dashPressed = true;
                  setBtnPressed("b", true);
                }}
                onPointerUp={() => setBtnPressed("b", false)}
                onPointerLeave={() => setBtnPressed("b", false)}
                onPointerCancel={() => setBtnPressed("b", false)}
              >
                B
              </button>
              <span className="ab-sublabel">{bLabel}</span>
            </div>

            <div className="ab-slot ab-slot-a">
              <button
                type="button"
                className={`gbc-round-btn ${pressed.a ? "is-pressed" : ""}`}
                aria-label="Прыжок A"
                onPointerDown={(e) => {
                  e.preventDefault();
                  inputRef.current.jumpPressed = true;
                  inputRef.current.jumpHeld = true;
                  setBtnPressed("a", true);
                }}
                onPointerUp={() => {
                  inputRef.current.jumpHeld = false;
                  setBtnPressed("a", false);
                }}
                onPointerLeave={() => {
                  inputRef.current.jumpHeld = false;
                  setBtnPressed("a", false);
                }}
                onPointerCancel={() => {
                  inputRef.current.jumpHeld = false;
                  setBtnPressed("a", false);
                }}
              >
                A
              </button>
              <span className="ab-sublabel">ПРЫЖОК</span>
            </div>
          </div>
        </div>

        {/* Bottom angled SELECT / START pills + dotted speaker grille */}
        <div className="gbc-bottom-hardware">
          <div className="gbc-start-select">
            <div className="gbc-pill-wrap">
              <button
                type="button"
                aria-label="Переключить звук"
                className="gbc-pill-btn"
                style={{ opacity: muted ? 0.55 : 1 }}
                onClick={() => setMuted((prev) => !prev)}
              />
              <span className="gbc-pill-label">ЗВУК</span>
            </div>

            <div className="gbc-pill-wrap">
              <button
                type="button"
                aria-label="Начать заново"
                className="gbc-pill-btn"
                onClick={() => restartGame(false)}
              />
              <span className="gbc-pill-label">ЗАНОВО</span>
            </div>
          </div>

          <div className="speaker-grille" aria-hidden="true">
            {speakerDots.map((_, idx) => (
              <span key={idx} className="speaker-dot" />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
