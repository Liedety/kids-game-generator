import type {
  GenerateGameRequest,
  GenerationRouteMeta,
  RoutedGameMode,
} from "@kids-game/shared";
import type { LlmClient } from "./llmClient.js";

export const CLASSIFIER_CONFIDENCE_THRESHOLD = 0.65;
export const CLASSIFIER_MAX_TOKENS = 120;
export const CLASSIFIER_TIMEOUT_MS = 6000;

export interface RouteGameModeOptions {
  freeModeEnabled?: boolean;
  simulateError?: string;
  headers?: Record<string, string | string[] | undefined>;
}

export interface RouteGameModeResult {
  mode: RoutedGameMode;
  meta: GenerationRouteMeta;
  prebuiltRawJson?: unknown;
}

/**
 * In the unified Sticker Platformer branch, every game idea routes into the 3-act 2D sticker platformer.
 */
export async function routeGameMode(
  _input: GenerateGameRequest,
  _llmClient: LlmClient,
  _options?: RouteGameModeOptions
): Promise<RouteGameModeResult> {
  return {
    mode: "platformer",
    meta: {
      mode: "platformer",
      source: "default",
      confidence: 1,
      reason: "Единый 3-актовый стикер-платформер",
      freeModeEnabled: false,
    },
  };
}
