-- Estado de las fechas de una competición: NULL = confirmadas, 'PROVISIONAL' = pueden cambiar, 'TBD' = por determinar.
ALTER TABLE "Competition" ADD COLUMN IF NOT EXISTS "dateStatus" TEXT;
