import type { AbilityType } from "@kids-game/shared";

export interface ControlState {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  jump: boolean;
  action: boolean;
}

export function createEmptyControls(): ControlState {
  return {
    left: false,
    right: false,
    up: false,
    down: false,
    jump: false,
    action: false,
  };
}

export interface FacingDirection {
  dx: number;
  dy: number;
}

export type EngineStatus = "playing" | "paused" | "level_complete" | "won" | "lost";

export interface AbilityHudState {
  kind: AbilityType;
  label: string;
  ready: boolean;
  cooldownRatio: number;
  activeRatio: number;
}

export interface PowerUpHudState {
  kind: "shield" | "rapid" | "heal";
  label: string;
  remainingSec: number;
}

export interface HudSnapshot {
  hp: number;
  maxHp: number;
  score: number;
  targetLabel: string;
  levelIndex: number;
  levelCount: number;
  levelTitle: string;
  status: EngineStatus;
  ability?: AbilityHudState | null;
  activePowerUp?: PowerUpHudState | null;
  timeLeftSec?: number | null;
  hintText?: string | null;
  bossHp?: { current: number; max: number } | null;
}

export interface GameEngineCallbacks {
  onWin?: (result: { score: number; hp: number }) => void;
  onLose?: (result: { score: number; levelIndex: number }) => void;
  onLevelChange?: (levelIndex: number, levelTitle: string) => void;
}

export interface ModeUpdateResult {
  hud: HudSnapshot;
  event?: "level_complete" | "won" | "lost";
}

export interface ModeController {
  readonly canvasWidth: number;
  readonly canvasHeight: number;
  update(dt: number, controls: ControlState, nowSec: number): ModeUpdateResult;
  render(ctx: CanvasRenderingContext2D, nowSec: number): void;
  resetLevel(levelIndex: number, hp: number, score: number): void;
  getHudSnapshot(): HudSnapshot;
}
