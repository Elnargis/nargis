-- G01 server-managed sessions.
-- Apply separately to each isolated Staging Pages project's dedicated D1 database.
-- Do not apply to Production. Session tokens are never returned to the browser.
CREATE TABLE IF NOT EXISTS auth_sessions (
  session_id TEXT PRIMARY KEY NOT NULL,
  provider_access_token TEXT NOT NULL,
  provider_refresh_token TEXT NOT NULL,
  provider_expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  revoked_at INTEGER,
  CHECK (length(session_id) >= 32),
  CHECK (provider_expires_at > 0)
);

CREATE INDEX IF NOT EXISTS auth_sessions_expiry_idx
  ON auth_sessions(provider_expires_at);

CREATE TABLE IF NOT EXISTS auth_oauth_transactions (
  state_hash TEXT PRIMARY KEY NOT NULL,
  app_origin TEXT NOT NULL,
  pkce_verifier TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  consumed_at INTEGER,
  CHECK (expires_at > created_at)
);

CREATE INDEX IF NOT EXISTS auth_oauth_transactions_expiry_idx
  ON auth_oauth_transactions(expires_at);
