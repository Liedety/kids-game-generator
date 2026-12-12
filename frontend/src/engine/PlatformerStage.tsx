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
import {
  createShooterState,
  renderShooterFrame,
  stepShooter,
  type ShooterSimState,
} from "./shooterCore.ts";
import {
  createPuzzleState,
  renderPuzzleFrame,
  stepPuzzle,
  type PuzzleInput,
  type PuzzleSimState,
} from "./puzzleCore.ts";
import { playRetroSfx } from "./retroAudio.ts";

export interface PlatformerStageProps {
  game: GameDefinition;
  bootKey?: string | number;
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

/** Teal Pebble Game Boy Color handheld console (Play Variant 1: full-width bezel + lit pressed controls). */
export function PlatformerStage({ game, bootKey }: PlatformerStageProps) {
  const isShooter = game.mode === "shooter";
  const isPuzzle = game.mode === "puzzle";
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const simRef = useRef<PlatformerSimState | null>(null);
  const shooterSimRef = useRef<ShooterSimState | null>(null);
  const puzzleSimRef = useRef<PuzzleSimState | null>(null);
  const inputRef = useRef<PlatformerInput>({
    left: false,
    right: false,
    jumpPressed: false,
    jumpHeld: false,
    dashPressed: false,
  });
  const puzzleInputRef = useRef<PuzzleInput>({
    upPressed: false,
    downPressed: false,
    leftPressed: false,
    rightPressed: false,
    hintPressed: false,
    undoPressed: false,
    resetPressed: false,
  });

  const [muted, setMuted] = useState(false);
  const mutedRef = useRef(muted);
  mutedRef.current = muted;

  const [booting, setBooting] = useState(true);
  const [pressed, setPressed] = useState<Record<ButtonKey, boolean>>(INITIAL_PRESSED);
  const totalLevels = isShooter
    ? game.shooter?.waves.length ?? 5
    : isPuzzle
      ? game.puzzle?.rooms.length ?? 4
      : getGameLevels(game).length;
  const [currentLevelIdx, setCurrentLevelIdx] = useState(0);
  const [inBossWave, setInBossWave] = useState(false);
  const levelIdxRef = useRef(0);
  const inBossRef = useRef(false);

  const isShootAction = game.hero.action === "shoot";
  const aLabel = isShooter ? "ОГОНЬ" : isPuzzle ? "ПОДСКАЗКА" : "ПРЫЖОК";
  const bLabel = isShooter
    ? "УВОРОТ"
    : isPuzzle
      ? "ОТМЕНА"
      : isShootAction
        ? "ВЫСТРЕЛ"
        : "РЫВОК";

  const setBtnPressed = useCallback((key: ButtonKey, isDown: boolean) => {
    setPressed((prev) => (prev[key] === isDown ? prev : { ...prev, [key]: isDown }));
  }, []);

  const restartGame = useCallback(
    (showIntro = false) => {
      if (isShooter) {
        shooterSimRef.current = createShooterState(game, {
          showIntroCard: showIntro && Boolean(game.introLine),
        });
      } else if (isPuzzle) {
        puzzleSimRef.current = createPuzzleState(game, 0, {
          showIntroCard: showIntro && Boolean(game.introLine),
        });
      } else {
        simRef.current = createPlatformerState(game, 0, {
          showIntroCard: showIntro && Boolean(game.introLine),
        });
      }
      inputRef.current.jumpPressed = false;
      inputRef.current.dashPressed = false;
      puzzleInputRef.current.upPressed = false;
      puzzleInputRef.current.downPressed = false;
      puzzleInputRef.current.leftPressed = false;
      puzzleInputRef.current.rightPressed = false;
      puzzleInputRef.current.hintPressed = false;
      puzzleInputRef.current.undoPressed = false;
      puzzleInputRef.current.resetPressed = false;
      levelIdxRef.current = 0;
      inBossRef.current = false;
      setCurrentLevelIdx(0);
      setInBossWave(false);
    },
    [game, isShooter, isPuzzle]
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

      let sfxList: ReturnType<typeof stepPlatformer>;
      if (isShooter) {
        const st =
          shooterSimRef.current ??
          (shooterSimRef.current = createShooterState(game, {
            showIntroCard: Boolean(game.introLine),
          }));
        sfxList = stepShooter(
          st,
          game,
          {
            left: inputRef.current.left,
            right: inputRef.current.right,
            fireHeld: inputRef.current.jumpHeld,
            firePressed: inputRef.current.jumpPressed,
            dashPressed: inputRef.current.dashPressed,
          },
          dt
        );
        if (st.waveIndex !== levelIdxRef.current) {
          levelIdxRef.current = st.waveIndex;
          setCurrentLevelIdx(st.waveIndex);
        }
        if (st.inBoss !== inBossRef.current) {
          inBossRef.current = st.inBoss;
          setInBossWave(st.inBoss);
        }
      } else if (isPuzzle) {
        const st =
          puzzleSimRef.current ??
          (puzzleSimRef.current = createPuzzleState(game, 0, {
            showIntroCard: Boolean(game.introLine),
          }));
        sfxList = stepPuzzle(st, game, puzzleInputRef.current, dt);
        puzzleInputRef.current.upPressed = false;
        puzzleInputRef.current.downPressed = false;
        puzzleInputRef.current.leftPressed = false;
        puzzleInputRef.current.rightPressed = false;
        puzzleInputRef.current.hintPressed = false;
        puzzleInputRef.current.undoPressed = false;
        puzzleInputRef.current.resetPressed = false;
        if (st.roomIndex !== levelIdxRef.current) {
          levelIdxRef.current = st.roomIndex;
          setCurrentLevelIdx(st.roomIndex);
        }
      } else {
        const st =
          simRef.current ??
          (simRef.current = createPlatformerState(game, 0, {
            showIntroCard: Boolean(game.introLine),
          }));
        sfxList = stepPlatformer(st, game, inputRef.current, dt);
        if (st.levelIndex !== levelIdxRef.current) {
          levelIdxRef.current = st.levelIndex;
          setCurrentLevelIdx(st.levelIndex);
        }
      }
      inputRef.current.jumpPressed = false;
      inputRef.current.dashPressed = false;

      if (!mutedRef.current) {
        for (const sfx of sfxList) {
          playRetroSfx(sfx, false);
        }
      }

      const canvas = canvasRef.current;
      const ctx = canvas?.getContext("2d");
      if (ctx) {
        ctx.imageSmoothingEnabled = false;
        if (isShooter && shooterSimRef.current) {
          renderShooterFrame(ctx, shooterSimRef.current, game, ts);
        } else if (isPuzzle && puzzleSimRef.current) {
          renderPuzzleFrame(ctx, puzzleSimRef.current, game, ts);
        } else if (simRef.current) {
          renderPlatformerFrame(ctx, simRef.current, game, ts);
        }
      }

      rafId = window.requestAnimationFrame(frame);
    };

    rafId = window.requestAnimationFrame(frame);
    return () => window.cancelAnimationFrame(rafId);
  }, [game, isShooter, isPuzzle]);

  // Keyboard support synced cleanly with live button highlights
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) {
        return;
      }

      if (e.code === "ArrowLeft" || e.code === "KeyA") {
        inputRef.current.left = true;
        if (!e.repeat) puzzleInputRef.current.leftPressed = true;
        setBtnPressed("left", true);
      } else if (e.code === "ArrowRight" || e.code === "KeyD") {
        inputRef.current.right = true;
        if (!e.repeat) puzzleInputRef.current.rightPressed = true;
        setBtnPressed("right", true);
      } else if (e.code === "ArrowDown" || e.code === "KeyS") {
        if (!e.repeat) puzzleInputRef.current.downPressed = true;
        setBtnPressed("down", true);
      } else if (e.code === "Space" || e.code === "ArrowUp" || e.code === "KeyW") {
        e.preventDefault();
        if (!e.repeat) {
          inputRef.current.jumpPressed = true;
          if (e.code === "ArrowUp" || e.code === "KeyW") {
            puzzleInputRef.current.upPressed = true;
          } else {
            puzzleInputRef.current.hintPressed = true;
          }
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
          puzzleInputRef.current.undoPressed = true;
        }
        setBtnPressed("b", true);
      } else if (!e.ctrlKey && !e.metaKey && !e.altKey && e.code === "KeyR") {
        if (isPuzzle) {
          puzzleInputRef.current.resetPressed = true;
        } else {
          restartGame(false);
        }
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
      } else if (e.code === "ArrowDown" || e.code === "KeyS") {
        setBtnPressed("down", false);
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
    <section className="gbc-play-unit" aria-label={game.title}>
      {/* Full-width asymmetric dark GBC lens (no left POWER LED, no duplicate title) */}
      <div className="gbc-lens">
        <div
          className="gbc-lcd-frame"
          onClick={() => {
            if (isShooter) {
              if (shooterSimRef.current?.introCardActive) {
                shooterSimRef.current.introCardActive = false;
              } else if (shooterSimRef.current?.won) {
                restartGame(false);
              }
            } else if (isPuzzle) {
              if (puzzleSimRef.current?.introCardActive) {
                puzzleSimRef.current.introCardActive = false;
              } else if (puzzleSimRef.current?.won) {
                restartGame(false);
              }
            } else if (simRef.current?.introCardActive) {
              simRef.current.introCardActive = false;
            } else if (simRef.current?.won) {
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
          <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
            <span className="gbc-wordmark-gb">GAME BOY</span>
            <span className="gbc-wordmark-color">
              <span style={{ color: "#C93256" }}>C</span>
              <span style={{ color: "#634894" }}>O</span>
              <span style={{ color: "#6AA332" }}>L</span>
              <span style={{ color: "#D9A414" }}>O</span>
              <span style={{ color: "#1C7C94" }}>R</span>
            </span>
          </div>
          <span style={{ fontSize: "9px", fontWeight: 800, opacity: 0.78 }}>
            {isShooter
              ? inBossWave
                ? "БОСС · "
                : `ВОЛНА ${currentLevelIdx + 1}/${totalLevels} · `
              : totalLevels > 1
                ? `УР. ${currentLevelIdx + 1}/${totalLevels} · `
                : ""}
            {muted ? "ЗВУК ВЫКЛ" : "ЗВУК ВКЛ"}
          </span>
        </div>
      </div>

      {/* Tactile Teal Pebble control deck with bright pressed feedback */}
      <div className="gbc-deck" onContextMenu={(e) => e.preventDefault()}>
        <div className="gbc-main-controls">
          {/* Molded Cross D-Pad */}
          <div className="dpad-cross">
            <div className="dpad-dish" />
            <div className="dpad-arm dpad-h">
              <button
                type="button"
                aria-label="Влево"
                className={`dpad-hit dpad-hit-left ${pressed.left ? "is-pressed" : ""}`}
                onPointerDown={(e) => {
                  e.preventDefault();
                  inputRef.current.left = true;
                  puzzleInputRef.current.leftPressed = true;
                  setBtnPressed("left", true);
                }}
                onPointerUp={() => {
                  inputRef.current.left = false;
                  setBtnPressed("left", false);
                }}
                onPointerLeave={() => {
                  inputRef.current.left = false;
                  setBtnPressed("left", false);
                }}
                onPointerCancel={() => {
                  inputRef.current.left = false;
                  setBtnPressed("left", false);
                }}
              >
                <ArrowLeft size={22} strokeWidth={2.8} />
              </button>
              <span className="dpad-spacer" />
              <button
                type="button"
                aria-label="Вправо"
                className={`dpad-hit dpad-hit-right ${pressed.right ? "is-pressed" : ""}`}
                onPointerDown={(e) => {
                  e.preventDefault();
                  inputRef.current.right = true;
                  puzzleInputRef.current.rightPressed = true;
                  setBtnPressed("right", true);
                }}
                onPointerUp={() => {
                  inputRef.current.right = false;
                  setBtnPressed("right", false);
                }}
                onPointerLeave={() => {
                  inputRef.current.right = false;
                  setBtnPressed("right", false);
                }}
                onPointerCancel={() => {
                  inputRef.current.right = false;
                  setBtnPressed("right", false);
                }}
              >
                <ArrowRight size={22} strokeWidth={2.8} />
              </button>
            </div>

            <div className="dpad-arm dpad-v">
              <button
                type="button"
                aria-label="Прыжок вверх"
                className={`dpad-hit dpad-hit-up ${pressed.up ? "is-pressed" : ""}`}
                onPointerDown={(e) => {
                  e.preventDefault();
                  inputRef.current.jumpPressed = true;
                  inputRef.current.jumpHeld = true;
                  puzzleInputRef.current.upPressed = true;
                  setBtnPressed("up", true);
                }}
                onPointerUp={() => {
                  inputRef.current.jumpHeld = false;
                  setBtnPressed("up", false);
                }}
                onPointerLeave={() => {
                  inputRef.current.jumpHeld = false;
                  setBtnPressed("up", false);
                }}
                onPointerCancel={() => {
                  inputRef.current.jumpHeld = false;
                  setBtnPressed("up", false);
                }}
              >
                <ArrowUp size={20} strokeWidth={2.8} />
              </button>
              <span className="dpad-spacer-v" />
              <button
                type="button"
                aria-label="Рывок вниз"
                className={`dpad-hit dpad-hit-down ${pressed.down ? "is-pressed" : ""}`}
                onPointerDown={(e) => {
                  e.preventDefault();
                  inputRef.current.dashPressed = true;
                  puzzleInputRef.current.downPressed = true;
                  setBtnPressed("down", true);
                }}
                onPointerUp={() => setBtnPressed("down", false)}
                onPointerLeave={() => setBtnPressed("down", false)}
                onPointerCancel={() => setBtnPressed("down", false)}
              >
                <ArrowDown size={20} strokeWidth={2.8} />
              </button>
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
                  puzzleInputRef.current.undoPressed = true;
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
                aria-label={`${aLabel} A`}
                onPointerDown={(e) => {
                  e.preventDefault();
                  inputRef.current.jumpPressed = true;
                  inputRef.current.jumpHeld = true;
                  puzzleInputRef.current.hintPressed = true;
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
              <span className="ab-sublabel">{aLabel}</span>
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
                onClick={() => {
                  if (isPuzzle) {
                    puzzleInputRef.current.resetPressed = true;
                  } else {
                    restartGame(false);
                  }
                }}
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
