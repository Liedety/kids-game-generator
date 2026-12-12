import {
  COVER_ART_IDS,
  type GameDefinition,
  type ReviseGameRequest,
} from "@kids-game/shared";

const VALID_COVER_ARTS = new Set<string>(COVER_ART_IDS);

export function formatZodIssues(
  issues: Array<{ path: (string | number)[]; message: string }>
): string {
  return issues
    .slice(0, 8)
    .map((i) => `${i.path.join(".") || "root"}: ${i.message}`)
    .join("; ");
}

export function normalizeGenerateCoverArt(
  obj: Record<string, unknown>,
  requestedCoverArt?: string
): void {
  if (requestedCoverArt) {
    obj.coverArt = requestedCoverArt;
  } else if (
    obj.coverArt !== undefined &&
    obj.coverArt !== null &&
    !VALID_COVER_ARTS.has(String(obj.coverArt))
  ) {
    obj.coverArt = null;
  }
}

export function applySharedRevisionFields(
  obj: Record<string, unknown>,
  snapshot: GameDefinition
): void {
  if (obj.coverArt === undefined && snapshot.coverArt !== undefined) {
    obj.coverArt = snapshot.coverArt;
  } else if (
    obj.coverArt !== undefined &&
    obj.coverArt !== null &&
    !VALID_COVER_ARTS.has(String(obj.coverArt))
  ) {
    obj.coverArt = snapshot.coverArt ?? null;
  }
  if (obj.introLine === undefined && snapshot.introLine) {
    obj.introLine = snapshot.introLine;
  }
  if (obj.victoryLine === undefined && snapshot.victoryLine) {
    obj.victoryLine = snapshot.victoryLine;
  }
}

export function buildRevisionEditsLines(input: ReviseGameRequest): string[] {
  const edits: string[] = [`Что поменять: ${input.instruction}`];
  if (input.hero) edits.push(`Герой: ${input.hero}`);
  if (input.difficulty) edits.push(`Сложность: ${input.difficulty}`);
  if (input.goal) edits.push(`Новая цель: ${input.goal}`);
  return edits;
}
