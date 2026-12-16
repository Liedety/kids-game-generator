CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  nickname TEXT NOT NULL UNIQUE COLLATE NOCASE,
  created_at TEXT NOT NULL,
  pin_code TEXT,
  coins INTEGER NOT NULL DEFAULT 0,
  unlocked_avatars_json TEXT NOT NULL DEFAULT '["unicorn","pirate","panda"]',
  avatar_id TEXT NOT NULL DEFAULT 'unicorn',
  allow_pin_login INTEGER NOT NULL DEFAULT 0,
  xp INTEGER NOT NULL DEFAULT 0,
  progression_json TEXT NOT NULL DEFAULT '{}'
);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL,
  last_used_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id);

CREATE TABLE IF NOT EXISTS transfer_codes (
  code_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL,
  used_at TEXT,
  attempts INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_transfer_codes_user_id ON transfer_codes(user_id);
CREATE INDEX IF NOT EXISTS idx_transfer_codes_expires_at ON transfer_codes(expires_at);

CREATE TABLE IF NOT EXISTS games (
  id TEXT PRIMARY KEY,
  author_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status TEXT NOT NULL CHECK(status IN ('draft', 'published')),
  version INTEGER NOT NULL DEFAULT 1,
  theme_id TEXT NOT NULL,
  mode TEXT NOT NULL,
  title TEXT NOT NULL,
  summary TEXT NOT NULL,
  definition_json TEXT NOT NULL,
  last_change_summary TEXT,
  plays_count INTEGER NOT NULL DEFAULT 0,
  likes_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  published_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_games_author_id ON games(author_id);
CREATE INDEX IF NOT EXISTS idx_games_status_published ON games(status, published_at DESC);
CREATE INDEX IF NOT EXISTS idx_games_status_mode_published ON games(status, mode, published_at DESC);
CREATE INDEX IF NOT EXISTS idx_games_theme_id ON games(theme_id);

CREATE TABLE IF NOT EXISTS game_likes (
  game_id TEXT NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  PRIMARY KEY (game_id, user_id)
);

CREATE TABLE IF NOT EXISTS svg_sprites_cache (
  cache_key TEXT PRIMARY KEY,
  role TEXT NOT NULL,
  svg_markup TEXT NOT NULL,
  visual_brief TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS pin_login_attempts (
  nick_key TEXT PRIMARY KEY,
  count INTEGER NOT NULL,
  reset_at INTEGER NOT NULL
);
