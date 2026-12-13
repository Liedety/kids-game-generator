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
import {
  createFreeGameState,
  renderFreeFrame,
  resolveFreeControlsLabel,
  stepFreeGame,
  type FreeGameSimState,
} from "./freeStage.ts";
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

/** Teal Pebble Game Boy handheld console (sliding pointer-capture D-Pad + platformer/shooter/puzzle dispatch). */
export function PlatformerStage({ game, bootKey, compact = false }: PlatformerStageProps) {
  const isShooter = game.mode === "shooter";
  const isPuzzle = game.mode === "puzzle";
  const isFree = game.mode === "free";
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const simRef = useRef<PlatformerSimState | null>(null);
  const shooterSimRef = useRef<ShooterSimState | null>(null);
  const puzzleSimRef = useRef<PuzzleSimState | null>(null);
  const freeSimRef = useRef<FreeGameSimState | null>(null);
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
  const freeInputRef = useRef<{
    keys: { left: boolean; right: boolean; up: boolean; down: boolean };
    dpadDir: "left" | "right" | "up" | "down" | null;
    actionAHeld: boolean;
    actionAPressed: boolean;
    actionBHeld: boolean;
    actionBPressed: boolean;
    resetPressed: boolean;
  }>({
    keys: { left: false, right: false, up: false, down: false },
    dpadDir: null,
    actionAHeld: false,
    actionAPressed: false,
    actionBHeld: false,
    actionBPressed: false,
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
      : isFree
        ? game.free?.stages.length ?? 3
        : getGameLevels(game).length;
  const [currentLevelIdx, setCurrentLevelIdx] = useState(0);
  const [inBossWave, setInBossWave] = useState(false);
  const levelIdxRef = useRef(0);
  const inBossRef = useRef(false);

  const isShootAction = game.hero.action === "shoot";
  const freeLabels = isFree ? resolveFreeControlsLabel(game) : null;
  const aLabel = isShooter
    ? "ОГОНЬ"
    : isPuzzle
      ? "ПОДСКАЗКА"
      : freeLabels
        ? freeLabels.aLabel
        : "ПРЫЖОК";
  const bLabel = isShooter
    ? "УВОРОТ"
    : isPuzzle
      ? "ОТМЕНА"
      : freeLabels
        ? freeLabels.bLabel
        : isShootAction
          ? "ВЫСТРЕЛ"
          : "РЫВОК";

  const setBtnPressed = useCallback((key: ButtonKey, isDown: boolean) => {
    setPressed((prev) => (prev[key] === isDown ? prev : { ...prev, [key]: isDown }));
  }, []);

  const dpadPointerIdRef = useRef<number | null>(null);
  const dpadDirRef = useRef<"left" | "right" | "up" | "down" | null>(null);

  const setPuzzleDirPressed = useCallback(
    (dir: "up" | "down" | "left" | "right") => {
      puzzleInputRef.current.upPressed = dir === "up";
      puzzleInputRef.current.downPressed = dir === "down";
      puzzleInputRef.current.leftPressed = dir === "left";
      puzzleInputRef.current.rightPressed = dir === "right";
    },
    []
  );

  const applyDpadDirection = useCallback(
    (nextDir: "left" | "right" | "up" | "down" | null) => {
      const prevDir = dpadDirRef.current;
      if (prevDir === nextDir) return;
      dpadDirRef.current = nextDir;
      freeInputRef.current.dpadDir = nextDir;

      inputRef.current.left = nextDir === "left";
      inputRef.current.right = nextDir === "right";

      if (nextDir && nextDir !== prevDir) {
        setPuzzleDirPressed(nextDir);
      }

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
    [setPuzzleDirPressed]
  );

  const computeDpadDirection = (
    el: HTMLDivElement,
    clientX: number,
    clientY: number,
    prevDir: "left" | "right" | "up" | "down" | null
  ): "left" | "right" | "up" | "down" | null => {
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = clientX - cx;
    const dy = clientY - cy;
    const deadzone = Math.min(rect.width, rect.height) * (prevDir ? 0.08 : 0.12);
    if (Math.hypot(dx, dy) < deadzone) {
      return null;
    }
    const absX = Math.abs(dx);
    const absY = Math.abs(dy);
    if (prevDir === "left" || prevDir === "right") {
      if (absY > absX * 1.25) {
        return dy < 0 ? "up" : "down";
      }
      return dx < 0 ? "left" : "right";
    }
    if (prevDir === "up" || prevDir === "down") {
      if (absX > absY * 1.25) {
        return dx < 0 ? "left" : "right";
      }
      return dy < 0 ? "up" : "down";
    }
    if (absX >= absY) {
      return dx < 0 ? "left" : "right";
    }
    return dy < 0 ? "up" : "down";
  };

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
      } else if (isFree) {
        freeSimRef.current = createFreeGameState(game, 0, {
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
      freeInputRef.current.actionAPressed = false;
      freeInputRef.current.actionBPressed = false;
      freeInputRef.current.resetPressed = false;
      levelIdxRef.current = 0;
      inBossRef.current = false;
      setCurrentLevelIdx(0);
      setInBossWave(false);
    },
    [game, isShooter, isPuzzle, isFree]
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
      } else if (isFree) {
        const st =
          freeSimRef.current ??
          (freeSimRef.current = createFreeGameState(game, 0, {
            showIntroCard: Boolean(game.introLine),
          }));
        const keys = freeInputRef.current.keys;
        const kbDx = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
        const kbDy = (keys.down ? 1 : 0) - (keys.up ? 1 : 0);
        let dx = kbDx;
        let dy = kbDy;
        if (dx === 0 && dy === 0) {
          const dpad = freeInputRef.current.dpadDir;
          if (dpad === "left") dx = -1;
          else if (dpad === "right") dx = 1;
          else if (dpad === "up") dy = -1;
          else if (dpad === "down") dy = 1;
        }
        const actionA =
          freeInputRef.current.actionAHeld || freeInputRef.current.actionAPressed;
        const actionB =
          freeInputRef.current.actionBHeld || freeInputRef.current.actionBPressed;
        const resetPressed = freeInputRef.current.resetPressed;

        sfxList = stepFreeGame(
          st,
          game,
          { dx, dy, actionA, actionB, resetPressed },
          dt
        );
        freeInputRef.current.actionAPressed = false;
        freeInputRef.current.actionBPressed = false;
        freeInputRef.current.resetPressed = false;
        if (st.stageIndex !== levelIdxRef.current) {
          levelIdxRef.current = st.stageIndex;
          setCurrentLevelIdx(st.stageIndex);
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
        } else if (isFree && freeSimRef.current) {
          renderFreeFrame(ctx, freeSimRef.current, game, ts);
        } else if (simRef.current) {
          renderPlatformerFrame(ctx, simRef.current, game, ts);
        }
      }

      rafId = window.requestAnimationFrame(frame);
    };

    rafId = window.requestAnimationFrame(frame);
    return () => window.cancelAnimationFrame(rafId);
  }, [game, isShooter, isPuzzle, isFree]);

  // Keyboard support synced cleanly with live button highlights
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) {
        return;
      }

      if (e.code === "ArrowLeft" || e.code === "KeyA") {
        inputRef.current.left = true;
        freeInputRef.current.keys.left = true;
        if (!e.repeat) setPuzzleDirPressed("left");
        setBtnPressed("left", true);
      } else if (e.code === "ArrowRight" || e.code === "KeyD") {
        inputRef.current.right = true;
        freeInputRef.current.keys.right = true;
        if (!e.repeat) setPuzzleDirPressed("right");
        setBtnPressed("right", true);
      } else if (e.code === "ArrowDown" || e.code === "KeyS") {
        freeInputRef.current.keys.down = true;
        if (!e.repeat) setPuzzleDirPressed("down");
        setBtnPressed("down", true);
      } else if (e.code === "ArrowUp" || e.code === "KeyW") {
        e.preventDefault();
        freeInputRef.current.keys.up = true;
        if (!e.repeat) {
          inputRef.current.jumpPressed = true;
          setPuzzleDirPressed("up");
        }
        inputRef.current.jumpHeld = true;
        setBtnPressed("up", true);
      } else if (
        e.code === "Space" ||
        (isFree && (e.code === "KeyJ" || e.code === "Enter"))
      ) {
        e.preventDefault();
        if (!e.repeat) {
          inputRef.current.jumpPressed = true;
          puzzleInputRef.current.hintPressed = true;
          freeInputRef.current.actionAPressed = true;
        }
        inputRef.current.jumpHeld = true;
        freeInputRef.current.actionAHeld = true;
        setBtnPressed("a", true);
      } else if (
        e.code === "ShiftLeft" ||
        e.code === "ShiftRight" ||
        e.code === "KeyZ" ||
        e.code === "KeyX"
      ) {
        if (!e.repeat) {
          inputRef.current.dashPressed = true;
          puzzleInputRef.current.undoPressed = true;
          freeInputRef.current.actionBPressed = true;
        }
        freeInputRef.current.actionBHeld = true;
        setBtnPressed("b", true);
      } else if (!e.ctrlKey && !e.metaKey && !e.altKey && e.code === "KeyR") {
        if (isPuzzle && !puzzleSimRef.current?.won) {
          puzzleInputRef.current.resetPressed = true;
        } else if (isFree) {
          if (freeSimRef.current?.won) {
            restartGame(false);
          } else {
            freeInputRef.current.resetPressed = true;
          }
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
        freeInputRef.current.keys.left = false;
        setBtnPressed("left", false);
      } else if (e.code === "ArrowRight" || e.code === "KeyD") {
        inputRef.current.right = false;
        freeInputRef.current.keys.right = false;
        setBtnPressed("right", false);
      } else if (e.code === "ArrowDown" || e.code === "KeyS") {
        freeInputRef.current.keys.down = false;
        setBtnPressed("down", false);
      } else if (e.code === "ArrowUp" || e.code === "KeyW") {
        inputRef.current.jumpHeld = false;
        freeInputRef.current.keys.up = false;
        setBtnPressed("up", false);
      } else if (
        e.code === "Space" ||
        (isFree && (e.code === "KeyJ" || e.code === "Enter"))
      ) {
        inputRef.current.jumpHeld = false;
        freeInputRef.current.actionAHeld = false;
        setBtnPressed("a", false);
      } else if (
        e.code === "ShiftLeft" ||
        e.code === "ShiftRight" ||
        e.code === "KeyZ" ||
        e.code === "KeyX"
      ) {
        freeInputRef.current.actionBHeld = false;
        setBtnPressed("b", false);
      }
    };

    const releaseAll = () => {
      inputRef.current.left = false;
      inputRef.current.right = false;
      inputRef.current.jumpHeld = false;
      freeInputRef.current.keys.left = false;
      freeInputRef.current.keys.right = false;
      freeInputRef.current.keys.up = false;
      freeInputRef.current.keys.down = false;
      freeInputRef.current.dpadDir = null;
      freeInputRef.current.actionAHeld = false;
      freeInputRef.current.actionBHeld = false;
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
  }, [isPuzzle, isFree, restartGame, setBtnPressed, setPuzzleDirPressed]);

  const speakerDots = Array.from({ length: 20 });
  const dpadPressedClass = pressed.left
    ? "is-dir-left"
    : pressed.right
      ? "is-dir-right"
      : pressed.up
        ? "is-dir-up"
        : pressed.down
          ? "is-dir-down"
          : "";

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
            } else if (isFree) {
              if (freeSimRef.current?.introCardActive) {
                freeSimRef.current.introCardActive = false;
              } else if (freeSimRef.current?.won) {
                restartGame(false);
              } else if (freeSimRef.current?.stageLost) {
                freeInputRef.current.resetPressed = true;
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
          <span style={{ fontSize: "9px", fontWeight: 800, opacity: 0.72 }}>
            {isShooter
              ? inBossWave
                ? "БОСС"
                : `ВОЛНА ${currentLevelIdx + 1}/${totalLevels}`
              : isFree
                ? `ЭТАП ${currentLevelIdx + 1}/${totalLevels}`
                : totalLevels > 1
                  ? `УР. ${currentLevelIdx + 1}/${totalLevels}`
                  : "АРКАДА"}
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
            className={`dpad-cross ${dpadPressedClass}`.trim()}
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
                computeDpadDirection(
                  e.currentTarget,
                  e.clientX,
                  e.clientY,
                  dpadDirRef.current
                )
              );
            }}
            onPointerMove={(e) => {
              if (dpadPointerIdRef.current !== e.pointerId) return;
              applyDpadDirection(
                computeDpadDirection(
                  e.currentTarget,
                  e.clientX,
                  e.clientY,
                  dpadDirRef.current
                )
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
                <ArrowLeft size={28} strokeWidth={2.8} />
              </div>
              <span className="dpad-spacer" />
              <div
                aria-label="Вправо"
                className={`dpad-hit dpad-hit-right ${pressed.right ? "is-pressed" : ""}`}
              >
                <ArrowRight size={28} strokeWidth={2.8} />
              </div>
            </div>

            <div className="dpad-arm dpad-v">
              <div
                aria-label="Прыжок вверх"
                className={`dpad-hit dpad-hit-up ${pressed.up ? "is-pressed" : ""}`}
              >
                <ArrowUp size={26} strokeWidth={2.8} />
              </div>
              <span className="dpad-spacer-v" />
              <div
                aria-label="Рывок вниз"
                className={`dpad-hit dpad-hit-down ${pressed.down ? "is-pressed" : ""}`}
              >
                <ArrowDown size={26} strokeWidth={2.8} />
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
                  puzzleInputRef.current.undoPressed = true;
                  freeInputRef.current.actionBPressed = true;
                  freeInputRef.current.actionBHeld = true;
                  setBtnPressed("b", true);
                }}
                onPointerUp={() => {
                  freeInputRef.current.actionBHeld = false;
                  setBtnPressed("b", false);
                }}
                onPointerLeave={() => {
                  freeInputRef.current.actionBHeld = false;
                  setBtnPressed("b", false);
                }}
                onPointerCancel={() => {
                  freeInputRef.current.actionBHeld = false;
                  setBtnPressed("b", false);
                }}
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
                  freeInputRef.current.actionAPressed = true;
                  freeInputRef.current.actionAHeld = true;
                  setBtnPressed("a", true);
                }}
                onPointerUp={() => {
                  inputRef.current.jumpHeld = false;
                  freeInputRef.current.actionAHeld = false;
                  setBtnPressed("a", false);
                }}
                onPointerLeave={() => {
                  inputRef.current.jumpHeld = false;
                  freeInputRef.current.actionAHeld = false;
                  setBtnPressed("a", false);
                }}
                onPointerCancel={() => {
                  inputRef.current.jumpHeld = false;
                  freeInputRef.current.actionAHeld = false;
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
                  if (isPuzzle && !puzzleSimRef.current?.won) {
                    puzzleInputRef.current.resetPressed = true;
                  } else if (isFree) {
                    if (freeSimRef.current?.won) {
                      restartGame(false);
                    } else {
                      freeInputRef.current.resetPressed = true;
                    }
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
