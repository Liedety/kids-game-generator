import { z } from "zod";
import {
  CoverArtIdSchema,
  DifficultySchema,
  GameDefinitionSchema,
  GameModeSchema,
  PlatformerSubgenreSchema,
} from "./game.js";
import {
  BiomeTypeSchema,
  EnemySpriteSchema,
  GoalSpriteSchema,
  HexColorSchema,
  HeroSpriteSchema,
  ItemSpriteSchema,
  WorldPaletteSchema,
} from "./sprites.js";
import { ThemeConfigSchema } from "./theme.js";
import { StickerBiomeSchema, StickerSvgMarkupSchema } from "./stickerPlatformer.js";

// --- Ошибки и модерация ---
export const ModerationViolationSchema = z.object({
  type: z.enum([
    "contact",
    "link",
    "profanity",
    "politics",
    "violence",
    "unsafe_content",
    "invalid_schema",
  ]),
  field: z.string(),
  reason: z.string(),
});
export type ModerationViolation = z.infer<typeof ModerationViolationSchema>;

export const ApiErrorBodySchema = z.object({
  code: z.string(),
  message: z.string(),
  retryable: z.boolean().default(false),
  violations: z.array(ModerationViolationSchema).optional(),
  suggestedNicknames: z.array(z.string()).optional(),
});

export const ApiErrorResponseSchema = z.object({
  error: ApiErrorBodySchema,
});
export type ApiErrorResponse = z.infer<typeof ApiErrorResponseSchema>;

// --- Auth (ФТ-1) ---
export const PinCodeSchema = z
  .string()
  .trim()
  .regex(/^\d{4}$/, "PIN должен состоять из 4 цифр");
export type PinCode = z.infer<typeof PinCodeSchema>;

export const UserProfileSchema = z.object({
  id: z.string(),
  nickname: z.string(),
  createdAt: z.string(),
  coins: z.number().int().min(0).optional(),
  unlockedAvatars: z.array(HeroSpriteSchema).optional(),
  avatarId: HeroSpriteSchema.optional(),
  allowPinLogin: z.boolean().optional(),
  xp: z.number().int().min(0).optional(),
  level: z.number().int().min(1).optional(),
  rankTitle: z.string().optional(),
});
export type UserProfile = z.infer<typeof UserProfileSchema>;

export const RegisterNicknameRequestSchema = z.object({
  nickname: z.string().trim().min(3).max(20),
  pin: PinCodeSchema.optional(),
});
export type RegisterNicknameRequest = z.infer<typeof RegisterNicknameRequestSchema>;

export const LoginPinRequestSchema = z.object({
  nickname: z.string().trim().min(3).max(20),
  pin: PinCodeSchema,
});
export type LoginPinRequest = z.infer<typeof LoginPinRequestSchema>;

export const CheckNicknameResponseSchema = z.object({
  valid: z.boolean(),
  exists: z.boolean(),
  hasPin: z.boolean(),
  allowPinLogin: z.boolean().optional(),
  nickname: z.string(),
  message: z.string().optional(),
  violations: z.array(ModerationViolationSchema).optional(),
});
export type CheckNicknameResponse = z.infer<typeof CheckNicknameResponseSchema>;

export const UserPinResponseSchema = z.object({
  pin: PinCodeSchema,
});
export type UserPinResponse = z.infer<typeof UserPinResponseSchema>;

export const UpdatePinRequestSchema = z.object({
  pin: PinCodeSchema,
});
export type UpdatePinRequest = z.infer<typeof UpdatePinRequestSchema>;

export const DeleteAccountRequestSchema = z.object({
  pin: PinCodeSchema,
});
export type DeleteAccountRequest = z.infer<typeof DeleteAccountRequestSchema>;

export const DeleteAccountResponseSchema = z.object({
  deleted: z.literal(true),
  userId: z.string(),
});
export type DeleteAccountResponse = z.infer<typeof DeleteAccountResponseSchema>;

export const AuthSessionResponseSchema = z.object({
  token: z.string(),
  user: UserProfileSchema,
});
export type AuthSessionResponse = z.infer<typeof AuthSessionResponseSchema>;

export const SuggestNicknameResponseSchema = z.object({
  nickname: z.string(),
});
export type SuggestNicknameResponse = z.infer<typeof SuggestNicknameResponseSchema>;

export const TransferCodeResponseSchema = z.object({
  code: z.string(),
  expiresAt: z.string(),
  ttlSeconds: z.number().int(),
});
export type TransferCodeResponse = z.infer<typeof TransferCodeResponseSchema>;

export const RedeemTransferRequestSchema = z.object({
  code: z.string().trim().min(4).max(24),
});
export type RedeemTransferRequest = z.infer<typeof RedeemTransferRequestSchema>;

export const UpdateSecuritySettingsRequestSchema = z.object({
  allowPinLogin: z.boolean(),
});
export type UpdateSecuritySettingsRequest = z.infer<typeof UpdateSecuritySettingsRequestSchema>;

export const UpdateSecuritySettingsResponseSchema = z.object({
  allowPinLogin: z.boolean(),
});
export type UpdateSecuritySettingsResponse = z.infer<typeof UpdateSecuritySettingsResponseSchema>;

export const RevokeOtherSessionsResponseSchema = z.object({
  revokedCount: z.number().int().min(0),
});
export type RevokeOtherSessionsResponse = z.infer<typeof RevokeOtherSessionsResponseSchema>;

// --- Themes (ФТ-7) ---
export const ThemesResponseSchema = z.object({
  themes: z.array(ThemeConfigSchema),
});
export type ThemesResponse = z.infer<typeof ThemesResponseSchema>;

// --- Voice (Бонус +10) ---
export const VoiceParseIdeaResponseSchema = z.object({
  transcript: z.string(),
  mode: GameModeSchema.nullable().optional(),
  themeId: z.string().nullable(),
  customTheme: z.string().nullable(),
  hero: z.string().nullable(),
  goal: z.string().nullable(),
  rawIdea: z.string(),
});
export type VoiceParseIdeaResponse = z.infer<typeof VoiceParseIdeaResponseSchema>;

export const VoiceRefineTextRequestSchema = z.object({
  transcript: z.string().trim().min(1).max(400),
  alternatives: z.array(z.string().trim().min(1).max(400)).max(6).optional(),
  context: z.enum(["create", "edit"]).default("create"),
});
export type VoiceRefineTextRequest = z.infer<typeof VoiceRefineTextRequestSchema>;

export const VoiceRefineTextResponseSchema = z.object({
  refinedText: z.string(),
  changed: z.boolean(),
});
export type VoiceRefineTextResponse = z.infer<typeof VoiceRefineTextResponseSchema>;

// --- Games: генерация, ИИ-правка, публикация (ФТ-2, ФТ-3, ФТ-6) ---
export const GenerateGameRequestSchema = z
  .object({
    mode: GameModeSchema.optional(),
    themeId: z.string().trim().max(40).optional(),
    customTheme: z.string().trim().max(80).optional(),
    hero: z.string().trim().max(60).optional(),
    goal: z.string().trim().max(180).optional(),
    freeIdea: z.string().trim().max(320).optional(),
    difficulty: DifficultySchema.optional(),
    coverArt: CoverArtIdSchema.optional(),
  })
  .refine(
    (d) => Boolean(d.themeId || d.customTheme || d.goal || d.freeIdea),
    "Укажите хотя бы тему, цель или описание идеи"
  );
export type GenerateGameRequest = z.infer<typeof GenerateGameRequestSchema>;

export const ReviseGameRequestSchema = z.object({
  hero: z.string().trim().max(60).optional(),
  difficulty: DifficultySchema.optional(),
  goal: z.string().trim().max(180).optional(),
  instruction: z.string().trim().min(2).max(280),
});
export type ReviseGameRequest = z.infer<typeof ReviseGameRequestSchema>;

export const GameStatusSchema = z.enum(["draft", "published"]);
export type GameStatus = z.infer<typeof GameStatusSchema>;

export const GameRecordSchema = z.object({
  id: z.string(),
  authorId: z.string(),
  authorNickname: z.string(),
  status: GameStatusSchema,
  version: z.number().int().min(1),
  themeId: z.string(),
  mode: GameModeSchema,
  title: z.string(),
  summary: z.string(),
  definition: GameDefinitionSchema,
  lastChangeSummary: z.string().nullable(),
  playsCount: z.number().int().min(0),
  likesCount: z.number().int().min(0),
  likedByMe: z.boolean().default(false),
  createdAt: z.string(),
  updatedAt: z.string(),
  publishedAt: z.string().nullable(),
});
export type GameRecord = z.infer<typeof GameRecordSchema>;

export const QuestItemSchema = z.object({
  id: z.string(),
  title: z.string(),
  phase: z.enum(["starter", "daily"]),
  progress: z.number().int().min(0),
  target: z.number().int().min(1),
  rewardXp: z.number().int().min(0),
  rewardCoins: z.number().int().min(0),
  completed: z.boolean(),
  claimed: z.boolean(),
});
export type QuestItem = z.infer<typeof QuestItemSchema>;

export const ProgressionSummarySchema = z.object({
  xp: z.number().int().min(0),
  level: z.number().int().min(1),
  rankTitle: z.string(),
  currentLevelXp: z.number().int().min(0),
  nextLevelXp: z.number().int().min(0),
  isMaxLevel: z.boolean(),
  nextRankTitle: z.string().nullable(),
  nextLevelBonusCoins: z.number().int().min(0),
  progressPercent: z.number().int().min(0).max(100),
  phase: z.enum(["starter", "daily"]),
  readyToClaimCount: z.number().int().min(0),
  quests: z.array(QuestItemSchema),
});
export type ProgressionSummary = z.infer<typeof ProgressionSummarySchema>;

export const ProgressionEventQuestSchema = z.object({
  id: z.string(),
  title: z.string(),
  rewardXp: z.number().int().min(0),
  rewardCoins: z.number().int().min(0),
});

export const ProgressionEventSchema = z.object({
  awardedXp: z.number().int().min(0),
  totalXp: z.number().int().min(0),
  level: z.number().int().min(1),
  rankTitle: z.string(),
  leveledUp: z.boolean(),
  levelBonusCoins: z.number().int().min(0),
  totalCoins: z.number().int().min(0),
  newlyReadyQuests: z.array(ProgressionEventQuestSchema),
  readyToClaimCount: z.number().int().min(0),
});
export type ProgressionEvent = z.infer<typeof ProgressionEventSchema>;

export const ClaimQuestRequestSchema = z.object({
  questId: z.string().trim().min(1).max(64),
});
export type ClaimQuestRequest = z.infer<typeof ClaimQuestRequestSchema>;

export const ClaimQuestResponseSchema = z.object({
  claimedQuestId: z.string(),
  awardedXp: z.number().int().min(0),
  awardedCoins: z.number().int().min(0),
  leveledUp: z.boolean(),
  levelBonusCoins: z.number().int().min(0),
  totalCoins: z.number().int().min(0),
  progression: ProgressionSummarySchema,
});
export type ClaimQuestResponse = z.infer<typeof ClaimQuestResponseSchema>;

export const GameResponseSchema = z.object({
  game: GameRecordSchema,
  progressionEvent: ProgressionEventSchema.optional(),
});
export type GameResponse = z.infer<typeof GameResponseSchema>;

export const MyGamesResponseSchema = z.object({
  games: z.array(GameRecordSchema),
});
export type MyGamesResponse = z.infer<typeof MyGamesResponseSchema>;

// --- Catalog (ФТ-5) ---
export const CatalogSortSchema = z.enum(["newest", "popular", "top_rated"]);
export type CatalogSort = z.infer<typeof CatalogSortSchema>;

export const CatalogQuerySchema = z.object({
  sort: CatalogSortSchema.default("newest"),
  theme: z.string().trim().optional(),
  mode: z.preprocess(
    (val) => (typeof val === "string" && val.trim() === "" ? undefined : val),
    GameModeSchema.optional()
  ),
  q: z.string().trim().max(80).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  offset: z.coerce.number().int().min(0).default(0),
});
export type CatalogQuery = z.infer<typeof CatalogQuerySchema>;

/** Lightweight snapshot of the first level, enough to draw an animated catalog cover. */
export const StickerCoverSchema = z.object({
  heroSvg: StickerSvgMarkupSchema,
  enemySvg: StickerSvgMarkupSchema,
  itemSvg: StickerSvgMarkupSchema,
  goalSvg: StickerSvgMarkupSchema,
  skyTop: HexColorSchema,
  skyBottom: HexColorSchema,
  groundTop: HexColorSchema,
  platColor: HexColorSchema,
});
export type StickerCover = z.infer<typeof StickerCoverSchema>;

export const CatalogCoverSchema = z.object({
  biome: z.union([BiomeTypeSchema, StickerBiomeSchema]).default("forest"),
  heroColor: HexColorSchema,
  palette: WorldPaletteSchema,
  enemySprite: EnemySpriteSchema.nullable(),
  enemyFlies: z.boolean().default(false),
  itemSprite: ItemSpriteSchema,
  goalSprite: GoalSpriteSchema,
  levelsCount: z.number().int().min(1),
  stickerCover: StickerCoverSchema.optional(),
});
export type CatalogCover = z.infer<typeof CatalogCoverSchema>;

export const CatalogItemSchema = z.object({
  id: z.string(),
  authorNickname: z.string(),
  themeId: z.string(),
  mode: GameModeSchema,
  subgenre: PlatformerSubgenreSchema.default("classic"),
  title: z.string(),
  summary: z.string(),
  genre: z.string(),
  accentColor: HexColorSchema,
  heroSprite: HeroSpriteSchema.default("cat"),
  palette: WorldPaletteSchema.optional(),
  coverArt: CoverArtIdSchema.nullable().optional(),
  version: z.number().int().min(1),
  playsCount: z.number().int().min(0),
  likesCount: z.number().int().min(0),
  likedByMe: z.boolean().default(false),
  publishedAt: z.string(),
  cover: CatalogCoverSchema.optional(),
});
export type CatalogItem = z.infer<typeof CatalogItemSchema>;

export const CatalogResponseSchema = z.object({
  items: z.array(CatalogItemSchema),
  total: z.number().int().min(0),
});
export type CatalogResponse = z.infer<typeof CatalogResponseSchema>;

export const PlayCounterResponseSchema = z.object({
  playsCount: z.number().int().min(0),
});
export type PlayCounterResponse = z.infer<typeof PlayCounterResponseSchema>;

export const LikeToggleResponseSchema = z.object({
  likesCount: z.number().int().min(0),
  likedByMe: z.boolean(),
  progressionEvent: ProgressionEventSchema.optional(),
});
export type LikeToggleResponse = z.infer<typeof LikeToggleResponseSchema>;

export const DeleteGameResponseSchema = z.object({
  deleted: z.literal(true),
  id: z.string(),
});
export type DeleteGameResponse = z.infer<typeof DeleteGameResponseSchema>;

// --- Coins & Avatar Shop ---
export const CompleteGameRequestSchema = z.object({
  coinsCollected: z.number().int().min(0).max(500),
});
export type CompleteGameRequest = z.infer<typeof CompleteGameRequestSchema>;

export const CompleteGameResponseSchema = z.object({
  awardedCoins: z.number().int().min(0),
  totalCoins: z.number().int().min(0),
  baseCoins: z.number().int().min(0).optional(),
  multiplier: z.number().min(1).max(3).optional(),
  progressionEvent: ProgressionEventSchema.optional(),
});
export type CompleteGameResponse = z.infer<typeof CompleteGameResponseSchema>;

export const PurchaseAvatarRequestSchema = z.object({
  avatarId: HeroSpriteSchema,
});
export type PurchaseAvatarRequest = z.infer<typeof PurchaseAvatarRequestSchema>;

export const PurchaseAvatarResponseSchema = z.object({
  avatarId: HeroSpriteSchema,
  coins: z.number().int().min(0),
  unlockedAvatars: z.array(HeroSpriteSchema),
});
export type PurchaseAvatarResponse = z.infer<typeof PurchaseAvatarResponseSchema>;

export const UpdateAvatarRequestSchema = z.object({
  avatarId: HeroSpriteSchema,
});
export type UpdateAvatarRequest = z.infer<typeof UpdateAvatarRequestSchema>;

export const UpdateAvatarResponseSchema = z.object({
  avatarId: HeroSpriteSchema,
});
export type UpdateAvatarResponse = z.infer<typeof UpdateAvatarResponseSchema>;

export const PublicPlayerSummarySchema = z.object({
  id: z.string(),
  nickname: z.string(),
  avatarId: HeroSpriteSchema,
  createdAt: z.string(),
  gamesCount: z.number().int().min(0),
  totalLikes: z.number().int().min(0),
  totalPlays: z.number().int().min(0),
  unlockedCount: z.number().int().min(0),
  xp: z.number().int().min(0).optional(),
  level: z.number().int().min(1).optional(),
  rankTitle: z.string().optional(),
});
export type PublicPlayerSummary = z.infer<typeof PublicPlayerSummarySchema>;

export const PublicProfileResponseSchema = z.object({
  player: PublicPlayerSummarySchema,
  games: z.array(CatalogItemSchema),
});
export type PublicProfileResponse = z.infer<typeof PublicProfileResponseSchema>;
