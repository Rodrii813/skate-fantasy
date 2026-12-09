// Borra de UNA prueba las participaciones que NO tienen resultado en un programa concreto
// (para limpiar datos colados de otra competición). Sin --yes solo simula.
//   node --env-file=.env.local --import tsx scores/delete-entries.mjs "European Championships 2024 - Fafe" "Free Skating Ladies Cadets" --without "Free Program"
//   (añade --yes para borrar)
import { PrismaClient } from "./generated/client/index.js";
const args = process.argv.slice(2);
const opt = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const pos = args.filter((a, i) => !a.startsWith("--") && !(i > 0 && args[i - 1].startsWith("--") && args[i - 1] !== "--yes"));
const [compName, evName] = pos;
const without = opt("--without");
const yes = args.includes("--yes");
if (!compName || !evName || !without) { console.log('Uso: delete-entries.mjs "<competición>" "<prueba>" --without "<programa>" [--yes]'); process.exit(1); }
const db = new PrismaClient();
try {
  const ev = await db.event.findFirst({ where: { name: { equals: evName, mode: "insensitive" }, competition: { name: { equals: compName, mode: "insensitive" } } }, include: { competition: true } });
  if (!ev) { console.log("No existe esa prueba en esa competición."); process.exit(1); }
  const entries = await db.entry.findMany({ where: { eventId: ev.id }, include: { person: true, results: { include: { segment: true } } } });
  const del = entries.filter((e) => !e.results.some((r) => r.segment.name.toLowerCase() === without.toLowerCase()));
  console.log(`${ev.competition.name} · ${ev.name}: ${entries.length} participaciones, ${del.length} sin "${without}":`);
  for (const e of del) console.log(`  - ${e.person.name} [${e.person.country ?? "?"}] final ${e.finalRank ?? "-"} · ${e.results.map((r) => r.segment.name + " " + r.total).join(" | ")}`);
  if (yes && del.length) { await db.entry.deleteMany({ where: { id: { in: del.map((e) => e.id) } } }); console.log(`\nBorradas ${del.length}. Revalida la caché.`); }
  else console.log(`\n(simulación: añade --yes para borrar)`);
} finally { await db.$disconnect(); }
