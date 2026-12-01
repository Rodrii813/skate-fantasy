// Lista los elementos que no se pueden reconstruir exactamente con las tablas de valores
// (por qué un segmento sale como "estimado").
//   node --import tsx scores/check-exact.mjs "World Skate Games" "Couple Dance"
import { PrismaClient } from "./generated/client/index.js";
import { inexactRows } from "../src/lib/judgeScores.ts";

const [comp = "", ev = ""] = process.argv.slice(2);
const db = new PrismaClient();
try {
  const segs = await db.segment.findMany({
    where: { event: { name: { contains: ev, mode: "insensitive" }, competition: { name: { contains: comp, mode: "insensitive" } } } },
    select: { id: true, name: true, event: { select: { name: true } }, results: { select: { detail: true, entry: { select: { person: { select: { name: true } } } } } } },
  });
  for (const s of segs) {
    const bad = new Map();
    let rowsBad = 0;
    for (const r of s.results) {
      for (const x of inexactRows(r)) {
        rowsBad++;
        const k = `${x.code}${x.marks} q=${x.qoe}`;
        const cur = bad.get(k) ?? { n: 0, ex: `${r.entry.person.name}: [${x.judges.join(",")}]` };
        cur.n++;
        bad.set(k, cur);
      }
    }
    console.log(`${s.event.name} · ${s.name}: ${rowsBad} filas sin reconstruir`);
    for (const [k, v] of [...bad].sort((a, b) => b[1].n - a[1].n).slice(0, 12)) console.log(`   ${k}  x${v.n}   ej. ${v.ex}`);
  }
} finally {
  await db.$disconnect();
}
