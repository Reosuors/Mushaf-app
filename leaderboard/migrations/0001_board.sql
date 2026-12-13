CREATE TABLE board (
  owner_hash TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  photo TEXT,
  khatmas INTEGER NOT NULL,
  ayahs INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
) STRICT;
CREATE INDEX board_order ON board(khatmas DESC, ayahs DESC, created_at, owner_hash);
CREATE INDEX board_expiry ON board(updated_at);
