// Muestra todas las participaciones de una persona (o de varias con el mismo nombre).
//   node --import tsx scores/show-person.mjs "MARIA RITA GONÇALVES" "MARIA INÊS GONÇALVES" "MARIA GONÇALVES"
import { PrismaClient } from "./generated/client/index.js";
import { normalizeName } from "../src/lib/normalizeName.ts";

const names = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const db = new PrismaClient();
try {
  for (const name of names) {
    let people = name.startsWith("id:")
      ? await db.person.findMany({ where: { id: name.slice(3).trim() } })
      : await db.person.findMany({ where: { normName: normalizeName(name) } });
    if (!people.length && !name.startsWith("id:")) people = await db.person.findMany({ where: { name: { equals: name, mode: "insensitive" } } });
    if (!people.length) console.log(`\n"${name}": no existe`);
    for (const p of people) {
      console.log(`\n=== ${p.name} [${p.country ?? "?"}] id:${p.id} ===`);
      const entries = await db.entry.findMany({
        where: { OR: [{ personId: p.id }, { partnerId: p.id }] },
        include: { event: { include: { competition: true } }, results: { include: { segment: true } }, partner: true },
        orderBy: { event: { competition: { startDate: "asc" } } },
      });
      for (const e of entries) {
        console.log(`  ${e.event.competition.name} · ${e.event.name} · final ${e.finalRank ?? "-"}${e.partner ? " · pareja " + e.partner.name : ""}`);
        for (const r of e.results) console.log(`      ${r.segment.name}: puesto ${r.rank ?? "-"} · total ${r.total}`);
      }
    }
  }
} finally {
  await db.$disconnect();
}
