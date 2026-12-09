// Solo lectura: lista los participantes de una prueba con su puesto final y sus programas.
//   node --env-file=.env.local --import tsx scores/show-event.mjs "European Championships 2024 - Fafe" "Free Skating Ladies Cadets"
//   (sin segundo argumento lista las pruebas de la competición con nº de participantes)
import { PrismaClient } from "./generated/client/index.js";
const [compName, evName] = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const db = new PrismaClient();
try {
  const comps = await db.competition.findMany({ where: { name: { equals: compName, mode: "insensitive" } }, include: { events: { include: { _count: { select: { entries: true } }, segments: true } } } });
  if (!comps.length) console.log(`"${compName}": no existe`);
  for (const c of comps) {
    console.log(`\n### ${c.name} (${c.season}) ${c.startDate.toISOString().slice(0, 10)} → ${c.endDate.toISOString().slice(0, 10)}`);
    if (!evName) { for (const e of c.events.sort((a, b) => a.name.localeCompare(b.name))) console.log(`  ${e.name} · ${e._count.entries} participantes · ${e.segments.map((s) => s.name).join(", ")}`); continue; }
    for (const e of c.events.filter((x) => x.name.toLowerCase() === evName.toLowerCase())) {
      console.log(`\n== ${e.name} · segmentos: ${e.segments.map((s) => s.name).join(", ")}`);
      const entries = await db.entry.findMany({ where: { eventId: e.id }, include: { person: true, partner: true, results: { include: { segment: true } } } });
      entries.sort((a, b) => (a.finalRank ?? 999) - (b.finalRank ?? 999));
      for (const en of entries) {
        const prog = en.results.map((r) => `${r.segment.name}: ${r.rank ?? "-"}º ${r.total}`).join(" | ");
        console.log(`  final ${String(en.finalRank ?? "-").padStart(2)} · ${en.person.name} [${en.person.country ?? "?"}]${en.partner ? " + " + en.partner.name : ""} · ${prog}`);
      }
    }
  }
} finally { await db.$disconnect(); }
