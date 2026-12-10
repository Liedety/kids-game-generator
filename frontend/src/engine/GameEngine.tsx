import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import type { GameDefinition } from "@kids-game/shared";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Crosshair,
  Heart,
  MessageCircle,
  Pause,
  Play,
  RotateCcw,
  Shield,
  Snowflake,
  Target,
  Trophy,
  Zap,
} from "lucide-react";
import { ArcadeMode } from "./modes/ArcadeMode.ts";
import { PlatformerMode } from "./modes/PlatformerMode.ts";
import { TopDownMode } from "./modes/TopDownMode.ts";
import {
  createEmptyControls,
  type ControlState,
  type GameEngineCallbacks,
  type HudSnapshot,
  type ModeController,
} from "./types.ts";

export interface GameEngineProps {
  game: GameDefinition;
  callbacks?: GameEngineCallbacks;
}

function createController(game: GameDefinition): ModeController {
  switch (game.mode) {
    case "platformer":
      return new PlatformerMode(game);
    case "topdown":
      return new TopDownMode(game);
    case "arcade":
      return new ArcadeMode(game);
  }
}

interface TactileButtonProps {
  label: string;
  active: boolean;
  bg: string;
  borderBottom: string;
  textColor?: string;
  onPressChange: (pressed: boolean) => void;
  children: React.ReactNode;
  style?: CSSProperties;
}

function TactilePadButton({
  label,
  active,
  bg,
  borderBottom,
  textColor = "#FFFFFF",
  onPressChange,
  children,
  style,
}: TactileButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      onPointerDown={(e) => {
        e.preventDefault();
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // Ignore if synthetic event lacks pointerId capture support
        }
        onPressChange(true);
      }}
      onPointerUp={(e) => {
        e.preventDefault();
        onPressChange(false);
      }}
      onPointerCancel={() => onPressChange(false)}
      onLostPointerCapture={() => onPressChange(false)}
      onContextMenu={(e) => e.preventDefault()}
      style={{
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        gap: "8px",
        backgroundColor: bg,
        color: textColor,
        border: "2px solid #1E293B",
        borderBottom: active ? "2px solid #1E293B" : `4px solid ${borderBottom}`,
        borderRadius: "16px",
        padding: "12px 16px",
        minHeight: "54px",
        minWidth: "58px",
        fontWeight: 700,
        fontSize: "15px",
        cursor: "pointer",
        touchAction: "none",
        userSelect: "none",
        transform: active ? "translateY(2px)" : "translateY(0)",
        transition: "transform 60ms ease",
        ...style,
      }}
    >
      {children}
    </button>
  );
}

export function GameEngine({ game, callbacks }: GameEngineProps) {
  const controller = useMemo(() => createController(game), [game]);
  const controllerRef = useRef<ModeController>(controller);
  controllerRef.current = controller;

  const callbacksRef = useRef<GameEngineCallbacks | undefined>(callbacks);
  callbacksRef.current = callbacks;

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const controlsRef = useRef<ControlState>(createEmptyControls());
  const pausedRef = useRef<boolean>(false);
  const outcomeFiredRef = useRef<string | null>(null);

  const [paused, setPaused] = useState(false);
  const [hud, setHud] = useState<HudSnapshot>(() => controller.getHudSnapshot());
  const [pressedUi, setPressedUi] = useState<ControlState>(() => createEmptyControls());

  // Sync on game switch
  useEffect(() => {
    controlsRef.current = createEmptyControls();
    pausedRef.current = false;
    outcomeFiredRef.current = null;
    setPaused(false);
    setPressedUi(createEmptyControls());
    const snap = controller.getHudSnapshot();
    setHud(snap);
    callbacksRef.current?.onLevelChange?.(snap.levelIndex, snap.levelTitle);
  }, [controller]);

  const setControl = useCallback((key: keyof ControlState, value: boolean) => {
    if (controlsRef.current[key] === value) return;
    controlsRef.current[key] = value;
    setPressedUi((prev) => ({ ...prev, [key]: value }));
  }, []);

  const handleRestartAll = useCallback(() => {
    controlsRef.current = createEmptyControls();
    pausedRef.current = false;
    outcomeFiredRef.current = null;
    setPaused(false);
    setPressedUi(createEmptyControls());
    controllerRef.current.resetLevel(0, game.initialHp, 0);
    const snap = controllerRef.current.getHudSnapshot();
    setHud(snap);
    callbacksRef.current?.onLevelChange?.(snap.levelIndex, snap.levelTitle);
  }, [game.initialHp]);

  const handleNextLevel = useCallback(() => {
    const current = controllerRef.current.getHudSnapshot();
    const nextIdx = Math.min(current.levelIndex + 1, current.levelCount - 1);
    controlsRef.current = createEmptyControls();
    pausedRef.current = false;
    outcomeFiredRef.current = null;
    setPaused(false);
    setPressedUi(createEmptyControls());
    controllerRef.current.resetLevel(nextIdx, current.hp, current.score);
    const snap = controllerRef.current.getHudSnapshot();
    setHud(snap);
    callbacksRef.current?.onLevelChange?.(snap.levelIndex, snap.levelTitle);
  }, []);

  const togglePause = useCallback(() => {
    const currentStatus = controllerRef.current.getHudSnapshot().status;
    if (currentStatus !== "playing") return;
    pausedRef.current = !pausedRef.current;
    setPaused(pausedRef.current);
  }, []);

  // Keyboard bindings
  useEffect(() => {
    const keyToControl = (code: string): keyof ControlState | null => {
      switch (code) {
        case "ArrowLeft":
        case "KeyA":
          return "left";
        case "ArrowRight":
        case "KeyD":
          return "right";
        case "ArrowUp":
        case "KeyW":
          return "up";
        case "ArrowDown":
        case "KeyS":
          return "down";
        case "Space":
          return "jump";
        case "ShiftLeft":
        case "ShiftRight":
        case "KeyE":
        case "KeyF":
          return "action";
        default:
          return null;
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === "KeyP" || e.code === "Escape") {
        e.preventDefault();
        togglePause();
        return;
      }
      const mapped = keyToControl(e.code);
      if (mapped) {
        e.preventDefault();
        setControl(mapped, true);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const mapped = keyToControl(e.code);
      if (mapped) {
        e.preventDefault();
        setControl(mapped, false);
      }
    };

    const onBlur = () => {
      controlsRef.current = createEmptyControls();
      setPressedUi(createEmptyControls());
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
    };
  }, [setControl, togglePause]);

  // 60 FPS Game Loop
  useEffect(() => {
    let rafId = 0;
    let lastTimeMs = performance.now();
    let lastHudSyncMs = 0;
    let lastSig = "";

    const tick = (nowMs: number) => {
      const dt = Math.min((nowMs - lastTimeMs) / 1000, 0.05);
      lastTimeMs = nowMs;
      const nowSec = nowMs / 1000;

      const ctrl = controllerRef.current;
      let latestHud = ctrl.getHudSnapshot();

      if (!pausedRef.current && latestHud.status === "playing") {
        const res = ctrl.update(dt, controlsRef.current, nowSec);
        latestHud = res.hud;

        if (res.event && outcomeFiredRef.current !== `${res.event}:${latestHud.levelIndex}`) {
          outcomeFiredRef.current = `${res.event}:${latestHud.levelIndex}`;
          if (res.event === "won") {
            callbacksRef.current?.onWin?.({ score: latestHud.score, hp: latestHud.hp });
          } else if (res.event === "lost") {
            callbacksRef.current?.onLose?.({
              score: latestHud.score,
              levelIndex: latestHud.levelIndex,
            });
          }
        }
      }

      const canvas = canvasRef.current;
      const ctx = canvas?.getContext("2d");
      if (ctx) {
        ctrl.render(ctx, nowSec);
      }

      const sig = `${latestHud.status}|${latestHud.hp}|${latestHud.score}|${latestHud.levelIndex}|${latestHud.targetLabel}|${latestHud.hintText ?? ""}|${latestHud.activePowerUp?.kind ?? ""}|${latestHud.bossHp?.current ?? ""}`;
      if (sig !== lastSig || nowMs - lastHudSyncMs > 100) {
        lastSig = sig;
        lastHudSyncMs = nowMs;
        setHud(latestHud);
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [controller]);

  const abilityIcon = () => {
    if (!hud.ability) return <Zap size={20} />;
    if (hud.ability.kind === "shield") return <Shield size={20} />;
    if (hud.ability.kind === "freeze") return <Snowflake size={20} />;
    return <Zap size={20} />;
  };

  const arcadeActionLabel =
    game.mode === "arcade" && game.levels[hud.levelIndex]?.substyle === "catcher"
      ? "Рывок"
      : "Выстрел";

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: "10px",
        width: "100%",
        maxWidth: "660px",
        margin: "0 auto",
        fontFamily: "system-ui, -apple-system, sans-serif",
        color: "#1E293B",
      }}
    >
      {/* Top HUD */}
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "10px",
          backgroundColor: "#FFFFFF",
          border: "2px solid #D8E1EC",
          borderRadius: "16px",
          padding: "10px 14px",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
          {Array.from({ length: hud.maxHp }).map((_, idx) => (
            <Heart
              key={idx}
              size={20}
              color={idx < hud.hp ? "#E54B4B" : "#CBD5E1"}
              fill={idx < hud.hp ? "#E54B4B" : "#F1F5F9"}
            />
          ))}
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "6px",
            fontSize: "14px",
            fontWeight: 700,
          }}
        >
          <Target size={18} color="#38B764" />
          <span>{hud.targetLabel}</span>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          <span
            style={{
              backgroundColor: "#F1F5F9",
              border: "2px solid #D8E1EC",
              borderRadius: "10px",
              padding: "4px 10px",
              fontSize: "13px",
              fontWeight: 700,
            }}
          >
            Ур. {hud.levelIndex + 1}/{hud.levelCount}
          </span>

          <button
            type="button"
            aria-label={paused ? "Продолжить" : "Пауза"}
            onClick={togglePause}
            style={{
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: "#FFFFFF",
              border: "2px solid #D8E1EC",
              borderBottom: "4px solid #CBD5E1",
              borderRadius: "10px",
              padding: "6px 8px",
              cursor: "pointer",
              color: "#1E293B",
            }}
          >
            {paused ? <Play size={16} /> : <Pause size={16} />}
          </button>

          <button
            type="button"
            aria-label="Начать заново"
            onClick={handleRestartAll}
            style={{
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: "#FFFFFF",
              border: "2px solid #D8E1EC",
              borderBottom: "4px solid #CBD5E1",
              borderRadius: "10px",
              padding: "6px 8px",
              cursor: "pointer",
              color: "#1E293B",
            }}
          >
            <RotateCcw size={16} />
          </button>
        </div>
      </div>

      {/* Sub-HUD status row (Boss HP / Active PowerUp / NPC Hint) */}
      {(hud.bossHp || hud.activePowerUp || hud.hintText) && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
          {hud.bossHp && (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "8px",
                backgroundColor: "#FEF2F2",
                border: "2px solid #E54B4B",
                borderRadius: "12px",
                padding: "6px 12px",
                fontSize: "13px",
                fontWeight: 700,
              }}
            >
              <span>Босс:</span>
              <div
                style={{
                  width: "90px",
                  height: "10px",
                  backgroundColor: "#FFFFFF",
                  border: "2px solid #1E293B",
                  borderRadius: "6px",
                  overflow: "hidden",
                }}
              >
                <div
                  style={{
                    width: `${Math.max(0, (hud.bossHp.current / hud.bossHp.max) * 100)}%`,
                    height: "100%",
                    backgroundColor: "#E54B4B",
                  }}
                />
              </div>
            </div>
          )}

          {hud.activePowerUp && (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "6px",
                backgroundColor: "#EFF6FF",
                border: "2px solid #4C97FF",
                borderRadius: "12px",
                padding: "6px 12px",
                fontSize: "13px",
                fontWeight: 700,
                color: "#1E293B",
              }}
            >
              <Shield size={15} color="#4C97FF" />
              <span>
                {hud.activePowerUp.label} ({hud.activePowerUp.remainingSec}с)
              </span>
            </div>
          )}

          {hud.hintText && (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "8px",
                flex: "1 1 100%",
                backgroundColor: "#FFFBEB",
                border: "2px solid #FFAB19",
                borderRadius: "12px",
                padding: "8px 12px",
                fontSize: "13px",
                fontWeight: 600,
              }}
            >
              <MessageCircle size={16} color="#D68800" style={{ flexShrink: 0 }} />
              <span>{hud.hintText}</span>
            </div>
          )}
        </div>
      )}

      {/* Canvas Frame + Crisp Overlays */}
      <div
        style={{
          position: "relative",
          width: "100%",
          backgroundColor: "#FFFFFF",
          border: "2px solid #1E293B",
          borderRadius: "18px",
          overflow: "hidden",
          aspectRatio: "4 / 3",
        }}
      >
        <canvas
          ref={canvasRef}
          width={controller.canvasWidth}
          height={controller.canvasHeight}
          style={{
            display: "block",
            width: "100%",
            height: "100%",
          }}
        />

        {(paused || hud.status !== "playing") && (
          <div
            style={{
              position: "absolute",
              inset: 0,
              backgroundColor: "rgba(30, 41, 59, 0.48)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              padding: "16px",
            }}
          >
            <div
              style={{
                backgroundColor: "#FFFFFF",
                border: "2px solid #1E293B",
                borderRadius: "20px",
                padding: "20px",
                maxWidth: "360px",
                width: "100%",
                textAlign: "center",
                display: "flex",
                flexDirection: "column",
                gap: "12px",
              }}
            >
              {hud.status === "won" && (
                <>
                  <div style={{ display: "flex", justifyContent: "center" }}>
                    <Trophy size={38} color="#38B764" />
                  </div>
                  <h2 style={{ margin: 0, fontSize: "20px" }}>{game.endings.winTitle}</h2>
                  <p style={{ margin: 0, fontSize: "14px", color: "#64748B" }}>
                    {game.endings.winText}
                  </p>
                  <p style={{ margin: 0, fontSize: "14px", fontWeight: 700 }}>
                    Итоговый счёт: {hud.score}
                  </p>
                  <TactilePadButton
                    label="Играть снова"
                    active={false}
                    bg="#38B764"
                    borderBottom="#268C48"
                    onPressChange={(pressed) => {
                      if (!pressed) handleRestartAll();
                    }}
                  >
                    <RotateCcw size={18} />
                    <span>Играть снова</span>
                  </TactilePadButton>
                </>
              )}

              {hud.status === "lost" && (
                <>
                  <div style={{ display: "flex", justifyContent: "center" }}>
                    <RotateCcw size={36} color="#E54B4B" />
                  </div>
                  <h2 style={{ margin: 0, fontSize: "20px" }}>{game.endings.loseTitle}</h2>
                  <p style={{ margin: 0, fontSize: "14px", color: "#64748B" }}>
                    {game.endings.loseText}
                  </p>
                  <TactilePadButton
                    label="Играть снова"
                    active={false}
                    bg="#E54B4B"
                    borderBottom="#BE3030"
                    onPressChange={(pressed) => {
                      if (!pressed) handleRestartAll();
                    }}
                  >
                    <RotateCcw size={18} />
                    <span>Играть снова</span>
                  </TactilePadButton>
                </>
              )}

              {hud.status === "level_complete" && (
                <>
                  <div style={{ display: "flex", justifyContent: "center" }}>
                    <Trophy size={36} color="#FFAB19" />
                  </div>
                  <h2 style={{ margin: 0, fontSize: "20px" }}>Уровень пройден!</h2>
                  <p style={{ margin: 0, fontSize: "14px", color: "#64748B" }}>
                    Этап «{hud.levelTitle}» завершён. Очки: {hud.score}.
                  </p>
                  <TactilePadButton
                    label="Следующий уровень"
                    active={false}
                    bg="#4C97FF"
                    borderBottom="#2F75D8"
                    onPressChange={(pressed) => {
                      if (!pressed) handleNextLevel();
                    }}
                  >
                    <Play size={18} />
                    <span>Следующий уровень</span>
                  </TactilePadButton>
                </>
              )}

              {hud.status === "playing" && paused && (
                <>
                  <h2 style={{ margin: 0, fontSize: "20px" }}>Пауза</h2>
                  <p style={{ margin: 0, fontSize: "14px", color: "#64748B" }}>
                    {game.goalText}
                  </p>
                  <TactilePadButton
                    label="Продолжить"
                    active={false}
                    bg="#4C97FF"
                    borderBottom="#2F75D8"
                    onPressChange={(pressed) => {
                      if (!pressed) togglePause();
                    }}
                  >
                    <Play size={18} />
                    <span>Продолжить</span>
                  </TactilePadButton>
                  <TactilePadButton
                    label="Начать заново"
                    active={false}
                    bg="#F1F5F9"
                    borderBottom="#CBD5E1"
                    textColor="#1E293B"
                    onPressChange={(pressed) => {
                      if (!pressed) handleRestartAll();
                    }}
                  >
                    <RotateCcw size={18} />
                    <span>Начать заново</span>
                  </TactilePadButton>
                </>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Adaptive Touch Controls */}
      {game.mode === "platformer" && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "12px",
          }}
        >
          <div style={{ display: "flex", gap: "10px" }}>
            <TactilePadButton
              label="Влево"
              active={pressedUi.left}
              bg="#4C97FF"
              borderBottom="#2F75D8"
              onPressChange={(p) => setControl("left", p)}
              style={{ minWidth: "74px", minHeight: "62px" }}
            >
              <ArrowLeft size={24} />
            </TactilePadButton>
            <TactilePadButton
              label="Вправо"
              active={pressedUi.right}
              bg="#4C97FF"
              borderBottom="#2F75D8"
              onPressChange={(p) => setControl("right", p)}
              style={{ minWidth: "74px", minHeight: "62px" }}
            >
              <ArrowRight size={24} />
            </TactilePadButton>
          </div>

          <TactilePadButton
            label="Прыжок"
            active={pressedUi.jump || pressedUi.up}
            bg="#FFAB19"
            borderBottom="#D68800"
            onPressChange={(p) => setControl("jump", p)}
            style={{ minWidth: "136px", minHeight: "62px" }}
          >
            <ArrowUp size={22} />
            <span>Прыжок</span>
          </TactilePadButton>
        </div>
      )}

      {game.mode === "topdown" && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "12px",
          }}
        >
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(3, 58px)",
              gridTemplateRows: "repeat(2, 54px)",
              gap: "6px",
            }}
          >
            <div />
            <TactilePadButton
              label="Вверх"
              active={pressedUi.up}
              bg="#4C97FF"
              borderBottom="#2F75D8"
              onPressChange={(p) => setControl("up", p)}
              style={{ padding: "8px" }}
            >
              <ArrowUp size={22} />
            </TactilePadButton>
            <div />
            <TactilePadButton
              label="Влево"
              active={pressedUi.left}
              bg="#4C97FF"
              borderBottom="#2F75D8"
              onPressChange={(p) => setControl("left", p)}
              style={{ padding: "8px" }}
            >
              <ArrowLeft size={22} />
            </TactilePadButton>
            <TactilePadButton
              label="Вниз"
              active={pressedUi.down}
              bg="#4C97FF"
              borderBottom="#2F75D8"
              onPressChange={(p) => setControl("down", p)}
              style={{ padding: "8px" }}
            >
              <ArrowDown size={22} />
            </TactilePadButton>
            <TactilePadButton
              label="Вправо"
              active={pressedUi.right}
              bg="#4C97FF"
              borderBottom="#2F75D8"
              onPressChange={(p) => setControl("right", p)}
              style={{ padding: "8px" }}
            >
              <ArrowRight size={22} />
            </TactilePadButton>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "6px", minWidth: "140px" }}>
            <TactilePadButton
              label={hud.ability?.label ?? "Способность"}
              active={pressedUi.action || pressedUi.jump}
              bg={hud.ability?.ready ? "#38B764" : "#94A3B8"}
              borderBottom={hud.ability?.ready ? "#268C48" : "#64748B"}
              onPressChange={(p) => setControl("action", p)}
              style={{ minHeight: "64px" }}
            >
              {abilityIcon()}
              <span>{hud.ability?.label ?? "Умение"}</span>
            </TactilePadButton>
            {hud.ability && !hud.ability.ready && (
              <div
                style={{
                  height: "8px",
                  backgroundColor: "#E2E8F0",
                  border: "2px solid #1E293B",
                  borderRadius: "6px",
                  overflow: "hidden",
                }}
              >
                <div
                  style={{
                    width: `${Math.round((1 - hud.ability.cooldownRatio) * 100)}%`,
                    height: "100%",
                    backgroundColor: "#38B764",
                  }}
                />
              </div>
            )}
          </div>
        </div>
      )}

      {game.mode === "arcade" && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "12px",
          }}
        >
          <div style={{ display: "flex", gap: "10px" }}>
            <TactilePadButton
              label="Влево"
              active={pressedUi.left}
              bg="#4C97FF"
              borderBottom="#2F75D8"
              onPressChange={(p) => setControl("left", p)}
              style={{ minWidth: "74px", minHeight: "62px" }}
            >
              <ArrowLeft size={24} />
            </TactilePadButton>
            <TactilePadButton
              label="Вправо"
              active={pressedUi.right}
              bg="#4C97FF"
              borderBottom="#2F75D8"
              onPressChange={(p) => setControl("right", p)}
              style={{ minWidth: "74px", minHeight: "62px" }}
            >
              <ArrowRight size={24} />
            </TactilePadButton>
          </div>

          <TactilePadButton
            label={arcadeActionLabel}
            active={pressedUi.action || pressedUi.jump}
            bg="#E54B4B"
            borderBottom="#BE3030"
            onPressChange={(p) => setControl("action", p)}
            style={{ minWidth: "140px", minHeight: "62px" }}
          >
            <Crosshair size={22} />
            <span>{arcadeActionLabel}</span>
          </TactilePadButton>
        </div>
      )}

      <p style={{ margin: 0, fontSize: "12px", color: "#64748B", textAlign: "center" }}>
        Управление с клавиатуры: WASD или Стрелки, Пробел / Shift — действие, P — пауза.
      </p>
    </div>
  );
}
