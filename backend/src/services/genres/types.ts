import type {
  GameDefinition,
  GameMode,
  GenerateGameRequest,
  ReviseGameRequest,
  ThemeConfig,
} from "@kids-game/shared";

export interface GenrePrompts {
  systemPrompt: string;
  userPrompt: string;
}

export interface PreparedRevisionPrompts {
  systemPrompt: string;
  userPrompt: string;
  maxTokens: number;
  hasBlueprint: boolean;
  expectedShapeHint: string;
}

export type BlueprintParseResult =
  | {
      ok: true;
      definition: GameDefinition;
    }
  | {
      ok: false;
      errorSummary: string;
      errorMessage: string;
      retryPrompt: string;
    };

export interface GenreHandler {
  readonly mode: GameMode;
  readonly labelGenitive: string;
  readonly blueprintName: string;
  readonly defaultReviseSummary: string;
  readonly generateInvalidJsonHint: string;

  buildGeneratorPrompts(
    input: GenerateGameRequest,
    themeConfig?: ThemeConfig
  ): GenrePrompts;

  buildReviserPrompts(
    snapshot: GameDefinition,
    input: ReviseGameRequest
  ): PreparedRevisionPrompts;

  extractBlueprint(definition: GameDefinition): unknown | undefined;

  isBlueprintGeneratePayload(sanitized: unknown): boolean;

  parseAndBuildGenerateBlueprint(
    sanitized: unknown,
    input: GenerateGameRequest
  ): BlueprintParseResult;

  parseAndBuildReviseBlueprint(
    sanitized: unknown,
    snapshot: GameDefinition
  ): BlueprintParseResult;

  validateDefinition(definition: GameDefinition): GameDefinition;
}
