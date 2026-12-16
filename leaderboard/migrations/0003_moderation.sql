-- Apply only after taking an owner-controlled backup. Existing entries keep rendering during rollout.
CREATE TABLE board_identity (
  owner_hash TEXT PRIMARY KEY NOT NULL,
  public_id TEXT UNIQUE NOT NULL,
  banned INTEGER NOT NULL DEFAULT 0 CHECK (banned IN (0,1)),
  terms_version INTEGER NOT NULL DEFAULT 0,
  accepted_at INTEGER
) STRICT;
INSERT INTO board_identity(owner_hash, public_id)
  SELECT owner_hash, lower(hex(randomblob(16))) FROM board;
ALTER TABLE board ADD COLUMN approved INTEGER NOT NULL DEFAULT 1 CHECK (approved IN (0,1));
CREATE TABLE board_flag (
  id TEXT PRIMARY KEY NOT NULL,
  target_id TEXT NOT NULL,
  reporter_hash TEXT NOT NULL,
  kind TEXT NOT NULL CHECK(kind IN ('entry','profile')),
  reason TEXT NOT NULL CHECK(reason IN ('abuse','sexual','impersonation','privacy','spam','other')),
  created_at INTEGER NOT NULL,
  resolved_at INTEGER,
  UNIQUE(target_id, reporter_hash, kind)
) STRICT;
CREATE INDEX board_flag_queue ON board_flag(resolved_at,created_at,id);
CREATE TABLE admin_session (
  token_hash TEXT PRIMARY KEY NOT NULL,
  auth_version TEXT NOT NULL,
  expires_at INTEGER NOT NULL
) STRICT;
CREATE TABLE admin_attempt (
  bucket TEXT NOT NULL,
  window INTEGER NOT NULL,
  n INTEGER NOT NULL,
  PRIMARY KEY(bucket,window)
) STRICT;
CREATE TABLE board_policy (
  id INTEGER PRIMARY KEY CHECK(id=1),
  locked INTEGER NOT NULL CHECK(locked IN (0,1))
) STRICT;
INSERT INTO board_policy(id,locked) VALUES(1,0);
