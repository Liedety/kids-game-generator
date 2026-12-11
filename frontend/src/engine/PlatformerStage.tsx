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
}

/** Teal Pebble Game Boy Color handheld console rendering a crisp 4:3 pixel-art canvas + hardware controls. */
export function PlatformerStage({ game, bootKey }: PlatformerStageProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const simRef = useRef<PlatformerSimState>(createPlatformerState(game));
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
  const totalLevels = getGameLevels(game).length;
  const [currentLevelIdx, setCurrentLevelIdx] = useState(0);
  const levelIdxRef = useRef(0);

  const isShootAction = game.hero.action === "shoot";
  const bLabel = isShootAction ? "ВЫСТРЕЛ" : "РЫВОК";

  const restartGame = useCallback(() => {
    simRef.current = createPlatformerState(game);
    inputRef.current.jumpPressed = false;
    inputRef.current.dashPressed = false;
    levelIdxRef.current = 0;
    setCurrentLevelIdx(0);
  }, [game]);

  // Reset simulation and play LCD shutter boot wipe whenever game or bootKey changes
  useEffect(() => {
    restartGame();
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

  // Keyboard support alongside multi-touch hardware buttons
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) {
        return;
      }

      if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") {
        inputRef.current.left = true;
      } else if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") {
        inputRef.current.right = true;
      } else if (e.key === " " || e.key === "ArrowUp" || e.key === "w" || e.key === "W") {
        e.preventDefault();
        if (!e.repeat) {
          inputRef.current.jumpPressed = true;
        }
        inputRef.current.jumpHeld = true;
      } else if (e.key === "Shift" || e.key === "z" || e.key === "Z" || e.key === "x" || e.key === "X") {
        if (!e.repeat) {
          inputRef.current.dashPressed = true;
        }
      } else if (e.key === "r" || e.key === "R") {
        restartGame();
      } else if (e.key === "m" || e.key === "M") {
        setMuted((prev) => !prev);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") {
        inputRef.current.left = false;
      } else if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") {
        inputRef.current.right = false;
      } else if (e.key === " " || e.key === "ArrowUp" || e.key === "w" || e.key === "W") {
        inputRef.current.jumpHeld = false;
      }
    };

    const releaseAll = () => {
      inputRef.current.left = false;
      inputRef.current.right = false;
      inputRef.current.jumpHeld = false;
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", releaseAll);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", releaseAll);
    };
  }, [restartGame]);

  const speakerDots = Array.from({ length: 20 });

  return (
    <section className="gbc-play-unit" aria-label={game.title}>
      {/* Asymmetric dark GBC screen bezel */}
      <div className="gbc-lens">
        <div className="gbc-lens-row">
          <div className="gbc-power-col">
            <span className="gbc-power-led" />
            <span className="gbc-power-label">POWER</span>
          </div>

          <div className="gbc-lcd-col">
            <div className="gbc-lcd-meta">
              <span className="gbc-lcd-title">{game.title}</span>
              <span className="gbc-lcd-sound">
                {totalLevels > 1 ? `УР. ${currentLevelIdx + 1}/${totalLevels} · ` : ""}
                {muted ? "ЗВУК ВЫКЛ" : "ЗВУК ВКЛ"}
              </span>
            </div>

            <div
              className="gbc-lcd-frame"
              onClick={() => {
                if (simRef.current.won) restartGame();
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
          </div>
        </div>

        <div className="gbc-wordmark">
          <span className="gbc-wordmark-gb">GAME BOY</span>
          <span className="gbc-wordmark-color">
            <span style={{ color: "#C93256" }}>C</span>
            <span style={{ color: "#634894" }}>O</span>
            <span style={{ color: "#6AA332" }}>L</span>
            <span style={{ color: "#D9A414" }}>O</span>
            <span style={{ color: "#1C7C94" }}>R</span>
          </span>
        </div>
      </div>

      {/* Tactile Teal Pebble control deck */}
      <div className="gbc-deck">
        <div className="gbc-main-controls">
          {/* Molded Cross D-Pad */}
          <div className="dpad-cross">
            <div className="dpad-dish" />
            <div className="dpad-arm dpad-h">
              <button
                type="button"
                aria-label="Влево"
                className="dpad-hit dpad-hit-left"
                onPointerDown={(e) => {
                  e.preventDefault();
                  inputRef.current.left = true;
                }}
                onPointerUp={() => {
                  inputRef.current.left = false;
                }}
                onPointerLeave={() => {
                  inputRef.current.left = false;
                }}
                onPointerCancel={() => {
                  inputRef.current.left = false;
                }}
              >
                <ArrowLeft size={14} />
              </button>
              <span className="dpad-spacer" />
              <button
                type="button"
                aria-label="Вправо"
                className="dpad-hit dpad-hit-right"
                onPointerDown={(e) => {
                  e.preventDefault();
                  inputRef.current.right = true;
                }}
                onPointerUp={() => {
                  inputRef.current.right = false;
                }}
                onPointerLeave={() => {
                  inputRef.current.right = false;
                }}
                onPointerCancel={() => {
                  inputRef.current.right = false;
                }}
              >
                <ArrowRight size={14} />
              </button>
            </div>

            <div className="dpad-arm dpad-v">
              <button
                type="button"
                aria-label="Прыжок вверх"
                className="dpad-hit dpad-hit-up"
                onPointerDown={(e) => {
                  e.preventDefault();
                  inputRef.current.jumpPressed = true;
                  inputRef.current.jumpHeld = true;
                }}
                onPointerUp={() => {
                  inputRef.current.jumpHeld = false;
                }}
                onPointerCancel={() => {
                  inputRef.current.jumpHeld = false;
                }}
              >
                <ArrowUp size={14} />
              </button>
              <span className="dpad-spacer-v" />
              <button
                type="button"
                aria-label="Рывок вниз"
                className="dpad-hit dpad-hit-down"
                onPointerDown={(e) => {
                  e.preventDefault();
                  inputRef.current.dashPressed = true;
                }}
              >
                <ArrowDown size={14} />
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
                className="gbc-round-btn"
                aria-label={`${bLabel} B`}
                onPointerDown={(e) => {
                  e.preventDefault();
                  inputRef.current.dashPressed = true;
                }}
              >
                B
              </button>
              <span className="ab-sublabel">{bLabel}</span>
            </div>

            <div className="ab-slot ab-slot-a">
              <button
                type="button"
                className="gbc-round-btn"
                aria-label="Прыжок A"
                onPointerDown={(e) => {
                  e.preventDefault();
                  inputRef.current.jumpPressed = true;
                  inputRef.current.jumpHeld = true;
                }}
                onPointerUp={() => {
                  inputRef.current.jumpHeld = false;
                }}
                onPointerCancel={() => {
                  inputRef.current.jumpHeld = false;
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
                aria-label="Переключить звук SELECT"
                className="gbc-pill-btn"
                style={{ opacity: muted ? 0.6 : 1 }}
                onClick={() => setMuted((prev) => !prev)}
              />
              <span className="gbc-pill-label">SELECT · ЗВУК</span>
            </div>

            <div className="gbc-pill-wrap">
              <button
                type="button"
                aria-label="Начать заново START"
                className="gbc-pill-btn"
                onClick={restartGame}
              />
              <span className="gbc-pill-label">START · ЗАНОВО</span>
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
