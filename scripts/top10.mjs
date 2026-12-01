// Top 10 de Fantasy y de Predicciones de la competición (SOLO LECTURA).
//   node --import tsx scripts/top10.mjs
import { PrismaClient } from "@prisma/client";
import { computeCompetitionFantasyLeaderboard, computeCompetitionPredictionLeaderboard } from "../src/lib/scoring.ts";

const db = new PrismaClient();
const comps = await db.competition.findMany({ include: { _count: { select: { events: true } } }, orderBy: { startDate: "desc" } });
const real = comps.filter((c) => c._count.events > 0);
console.log("Competiciones:");
for (const c of real) console.log(` - ${c.name} (${c._count.events} pruebas)`);
const comp = real.sort((a, b) => b._count.events - a._count.events)[0];
console.log(`\nUsando: ${comp.name}\n`);
const fantasy = (await computeCompetitionFantasyLeaderboard(comp.id)).slice(0, 10);
const preds = (await computeCompetitionPredictionLeaderboard(comp.id)).slice(0, 10);
console.log("TOP 10 FANTASY");
fantasy.forEach((r, i) => console.log(`${i + 1}. ${r.userName} — ${Math.round(r.total * 100) / 100}`));
console.log("\nTOP 10 PREDICCIONES");
preds.forEach((r, i) => console.log(`${i + 1}. ${r.userName} — ${Math.round(r.total * 100) / 100}`));
await db.$disconnect();
process.exit(0);
