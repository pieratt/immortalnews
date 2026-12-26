-- Remap legacy 1–5 TasteVote scores onto the 1–3 scale in one pass:
-- 1 → 1 (Tasteless), 2–3 → 2 (Appropriate), 4–5 → 3 (Tasteful)
UPDATE "TasteVote" SET "score" = CASE
  WHEN "score" <= 1 THEN 1
  WHEN "score" <= 3 THEN 2
  ELSE 3
END;
