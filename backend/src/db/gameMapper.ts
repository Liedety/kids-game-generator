import {
  type CatalogCover,
  ENEMY_SPRITES,
  type GameDefinition,
  GameDefinitionSchema,
  getGameLevels,
  ITEM_SPRITES,
  type CatalogItem,
  type GameMode,
  type GameRecord,
  type GameStatus,
} from "@kids-game/shared";

const VALID_ENEMY_SPRITES = new Set<string>(ENEMY_SPRITES);
const VALID_ITEM_SPRITES = new Set<string>(ITEM_SPRITES);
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

function extractCatalogCover(parsed: GameDefinition): CatalogCover {
  if (parsed.stickerPlatformer) {
    const sp = parsed.stickerPlatformer;
    const act0 = sp.acts[0];
    return {
      biome: (act0?.biome as CatalogCover["biome"]) ?? "sky",
      heroColor: parsed.hero.color,
      palette: parsed.palette,
      enemySprite: "slime",
      enemyFlies: false,
      itemSprite: "star",
      goalSprite: "portal",
      levelsCount: sp.acts.length,
      stickerCover: {
        heroSvg: sp.sprites.heroSvg,
        enemySvg: sp.sprites.enemySvg,
        itemSvg: sp.sprites.itemSvg,
        goalSvg: sp.sprites.goalSvg,
        skyTop: act0?.skyTop ?? "#7DD3FC",
        skyBottom: act0?.skyBottom ?? "#E0F2FE",
        groundTop: act0?.groundTop ?? "#22C55E",
        platColor: act0?.platColor ?? "#F59E0B",
      },
    };
  }
  if (parsed.mode === "shooter") {
    return {
      biome: parsed.shooter?.biome ?? "space",
      heroColor: parsed.hero.color,
      palette: parsed.palette,
      enemySprite:
        parsed.shooter?.waves[0]?.enemySprite ??
        parsed.shooter?.boss.sprite ??
        "ufo",
      enemyFlies: true,
      itemSprite: "star",
      goalSprite: "rocket",
      levelsCount: parsed.shooter?.waves.length ?? 5,
    };
  }
  if (parsed.mode === "puzzle") {
    const firstRoom = parsed.puzzle?.rooms[0];
    return {
      biome: firstRoom?.biome ?? "castle",
      heroColor: parsed.hero.color,
      palette: firstRoom?.palette ?? parsed.palette,
      enemySprite: null,
      enemyFlies: false,
      itemSprite: "key",
      goalSprite: "portal",
      levelsCount: parsed.puzzle?.rooms.length ?? 4,
    };
  }
  if (parsed.mode === "free") {
    const firstStage = parsed.free?.stages[0];
    const firstEnemy = firstStage?.instances.find(
      (i) => i.role === "enemy" && VALID_ENEMY_SPRITES.has(i.sprite)
    );
    const firstItem = firstStage?.instances.find(
      (i) => i.role === "item" && VALID_ITEM_SPRITES.has(i.sprite)
    );
    return {
      biome: firstStage?.biome ?? "forest",
      heroColor: parsed.hero.color,
      palette: firstStage?.palette ?? parsed.palette,
      enemySprite: (firstEnemy?.sprite as CatalogCover["enemySprite"]) ?? null,
      enemyFlies: false,
      itemSprite: (firstItem?.sprite as CatalogCover["itemSprite"]) ?? "star",
      goalSprite: "portal",
      levelsCount: parsed.free?.stages.length ?? 3,
    };
  }
  const levels = getGameLevels(parsed);
  const first = levels[0] ?? parsed.level;
  const firstEnemy = first?.enemies?.[0];
  return {
    biome: first?.biome ?? "forest",
    heroColor: parsed.hero.color,
    palette: first?.palette ?? parsed.palette,
    enemySprite: firstEnemy?.sprite ?? first?.boss?.sprite ?? null,
    enemyFlies: firstEnemy?.behavior === "flyer",
    itemSprite: first?.itemSprite ?? "coin",
    goalSprite: first?.goal?.sprite ?? "flag",
    levelsCount: levels.length || 1,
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
    cover: extractCatalogCover(parsed),
  };
}

export function safeMapGameRowToRecord(
  row: GameRowBase,
  likedByMeOverride?: boolean
): GameRecord | null {
  const parsed = parseDefinitionSafe(row.definition_json);
  if (!parsed || !parsed.stickerPlatformer) return null;
  return buildGameRecordFromDefinition(row, parsed, likedByMeOverride);
}

export function safeMapGameRowToCatalogItem(
  row: GameJoinRow
): CatalogItem | null {
  const parsed = parseDefinitionSafe(row.definition_json);
  if (!parsed || !parsed.stickerPlatformer) return null;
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
