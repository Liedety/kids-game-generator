import {
  type GameDefinition,
  GameDefinitionSchema,
  type CatalogItem,
  type GameMode,
  type GameRecord,
  type GameStatus,
} from "@kids-game/shared";
import { AppError } from "../errors.js";

export interface GameRowBase {
  id: string;
  author_id: string;
  author_nickname: string;
  status: GameStatus;
  version: number;
  theme_id: string;
  mode: GameMode;
  title: string;
  summary: string;
  definition_json: string;
  last_change_summary: string | null;
  plays_count: number;
  likes_count: number;
  liked_by_me?: number;
  created_at: string;
  updated_at: string;
  published_at: string | null;
}

export interface GameJoinRow extends GameRowBase {
  liked_by_me: number;
}

function parseDefinitionSafe(rawJson: string): GameDefinition | null {
  try {
    const raw = JSON.parse(rawJson) as unknown;
    const parsed = GameDefinitionSchema.safeParse(raw);
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

function buildGameRecordFromDefinition(
  row: GameRowBase,
  parsed: GameDefinition,
  likedByMeOverride?: boolean
): GameRecord {
  return {
    id: row.id,
    authorId: row.author_id,
    authorNickname: row.author_nickname,
    status: row.status,
    version: row.version,
    themeId: row.theme_id,
    mode: row.mode,
    title: row.title,
    summary: row.summary,
    definition: parsed,
    lastChangeSummary: row.last_change_summary,
    playsCount: row.plays_count,
    likesCount: row.likes_count,
    likedByMe: likedByMeOverride ?? Boolean(row.liked_by_me),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    publishedAt: row.published_at,
  };
}

function buildCatalogItemFromDefinition(
  row: GameJoinRow,
  parsed: GameDefinition
): CatalogItem {
  return {
    id: row.id,
    authorNickname: row.author_nickname,
    themeId: row.theme_id,
    mode: row.mode,
    subgenre: parsed.subgenre,
    title: row.title,
    summary: row.summary,
    genre: parsed.genre,
    accentColor: parsed.accentColor,
    heroSprite: parsed.hero.sprite,
    palette: parsed.palette,
    coverArt: parsed.coverArt ?? null,
    version: row.version,
    playsCount: row.plays_count,
    likesCount: row.likes_count,
    likedByMe: Boolean(row.liked_by_me),
    publishedAt: row.published_at ?? row.created_at,
  };
}

export function safeMapGameRowToRecord(
  row: GameRowBase,
  likedByMeOverride?: boolean
): GameRecord | null {
  const parsed = parseDefinitionSafe(row.definition_json);
  if (!parsed) return null;
  return buildGameRecordFromDefinition(row, parsed, likedByMeOverride);
}

export function safeMapGameRowToCatalogItem(
  row: GameJoinRow
): CatalogItem | null {
  const parsed = parseDefinitionSafe(row.definition_json);
  if (!parsed) return null;
  return buildCatalogItemFromDefinition(row, parsed);
}

export function mapGameRowToRecord(
  row: GameRowBase,
  likedByMeOverride?: boolean
): GameRecord {
  const parsed = parseDefinitionSafe(row.definition_json);
  if (!parsed) {
    throw new AppError({
      statusCode: 422,
      code: "INVALID_GAME_DEFINITION",
      message: "Описание игры повреждено или устарело.",
    });
  }
  return buildGameRecordFromDefinition(row, parsed, likedByMeOverride);
}

export function mapGameRowToCatalogItem(row: GameJoinRow): CatalogItem {
  const parsed = parseDefinitionSafe(row.definition_json);
  if (!parsed) {
    throw new AppError({
      statusCode: 422,
      code: "INVALID_GAME_DEFINITION",
      message: "Описание игры повреждено или устарело.",
    });
  }
  return buildCatalogItemFromDefinition(row, parsed);
}
