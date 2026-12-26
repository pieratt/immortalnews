-- Approved emails and usernames for fffforum allowlist login.
CREATE TABLE IF NOT EXISTS "ForumAllowlistEntry" (
  "id" SERIAL PRIMARY KEY,
  "kind" TEXT NOT NULL,
  "value" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "createdByUserId" TEXT
);

CREATE UNIQUE INDEX IF NOT EXISTS "ForumAllowlistEntry_kind_value_key"
  ON "ForumAllowlistEntry"("kind", "value");

CREATE INDEX IF NOT EXISTS "ForumAllowlistEntry_kind_idx"
  ON "ForumAllowlistEntry"("kind");

-- Seed the operator.
INSERT INTO "ForumAllowlistEntry" ("kind", "value")
VALUES
  ('email', 'person2@example.com'),
  ('username', 'pieratt')
ON CONFLICT DO NOTHING;
