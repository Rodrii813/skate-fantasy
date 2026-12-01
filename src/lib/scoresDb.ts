// Cliente de la base de datos de Scores (proyecto de Neon APARTE de Fantasy).
// Se genera con `prisma generate --schema scores/schema.prisma` (ver script
// "build" y scores/README.md) y usa SCORES_DATABASE_URL.
import { PrismaClient } from "../../scores/generated/client";

export const scoresConfigured = Boolean(process.env.SCORES_DATABASE_URL);

const g = globalThis as unknown as { __scoresDb?: PrismaClient };
export const scoresDb: PrismaClient = g.__scoresDb ?? new PrismaClient();
if (process.env.NODE_ENV !== "production") g.__scoresDb = scoresDb;
