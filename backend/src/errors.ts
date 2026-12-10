import type { ApiErrorResponse, ModerationViolation } from "@kids-game/shared";

export interface AppErrorOptions {
  statusCode: number;
  code: string;
  message: string;
  retryable?: boolean;
  violations?: ModerationViolation[];
  suggestedNicknames?: string[];
  cause?: unknown;
}

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly retryable: boolean;
  public readonly violations?: ModerationViolation[];
  public readonly suggestedNicknames?: string[];

  constructor(options: AppErrorOptions) {
    super(options.message, options.cause ? { cause: options.cause } : undefined);
    this.name = "AppError";
    this.statusCode = options.statusCode;
    this.code = options.code;
    this.retryable = options.retryable ?? false;
    this.violations = options.violations;
    this.suggestedNicknames = options.suggestedNicknames;
  }
}

export function toApiErrorResponse(err: AppError): ApiErrorResponse {
  return {
    error: {
      code: err.code,
      message: err.message,
      retryable: err.retryable,
      ...(err.violations && err.violations.length > 0
        ? { violations: err.violations }
        : {}),
      ...(err.suggestedNicknames && err.suggestedNicknames.length > 0
        ? { suggestedNicknames: err.suggestedNicknames }
        : {}),
    },
  };
}
