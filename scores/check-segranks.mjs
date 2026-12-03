// Comprueba cuántas participaciones tienen guardado el puesto de un programa sin acta (Entry.segRanks).
//   node --import tsx scores/check-segranks.mjs
import { PrismaClient } from "./generated/client/index.js";
const db = new PrismaClient();
try {
  const all = await db.entry.findMany({ select: { segRanks: true, event: { select: { name: true, competition: { select: { name: true } } } } } });
  const rows = all.filter((r) => r.segRanks != null && Object.keys(r.segRanks).length);
  const by = new Map();
  for (const r of rows) { const k = r.event.competition.name; by.set(k, (by.get(k) || 0) + 1); }
  console.log(rows.length ? "Participaciones con puesto de programa sin acta:" : "NINGUNA participación tiene segRanks guardado.");
  for (const [k, n] of by) console.log(`  ${k}: ${n}`);
  if (rows[0]) console.log("Ejemplo:", rows[0].event.name, JSON.stringify(rows[0].segRanks));
} finally { await db.$disconnect(); }
