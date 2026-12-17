-- Circuito y modalidades de cada competición (para filtrar /calendario y /competitions).
-- Idempotente: se puede ejecutar más de una vez.
ALTER TABLE "Competition" ADD COLUMN IF NOT EXISTS "circuit" TEXT;
ALTER TABLE "Competition" ADD COLUMN IF NOT EXISTS "modalities" TEXT[] DEFAULT ARRAY[]::TEXT[];

CREATE INDEX IF NOT EXISTS "Competition_season_startDate_idx" ON "Competition"("season", "startDate");
