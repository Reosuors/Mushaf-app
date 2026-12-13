-- Support tickets ("إبلاغ عن مشكلة"): a small key-value store with TTL, replacing the old Upstash Redis.
-- Keys: mushaf:t:<ticketId> (thread JSON), mushaf:m:<telegramMessageId> -> ticketId, mushaf:rl:<ip> (rate counter).
CREATE TABLE kv (
  key TEXT PRIMARY KEY NOT NULL,
  value TEXT NOT NULL,
  expires_at INTEGER NOT NULL
) STRICT;
CREATE INDEX kv_expiry ON kv(expires_at);
