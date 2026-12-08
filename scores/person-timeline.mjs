// Línea de tiempo completa de uno o varios patinadores (todas las fichas cuyo nombre contenga las palabras buscadas).
// Sirve para ver de qué personas distintas se compone una ficha (países, disciplinas y categorías que no cuadran).
//   node --import tsx scores/person-timeline.mjs "india gonzalez rojo"
//   node --import tsx scores/person-timeline.mjs "id:cmx..."      (una ficha concreta por id)
import { PrismaClient } from "./generated/client/index.js";
import { normalizeName } from "../src/lib/normalizeName.ts";

const q = process.argv.slice(2).filter((a) => !a.startsWith("--")).join(" ").trim();
if (!q) { console.error('Uso: person-timeline.mjs "nombre apellido"  |  "id:XXXX"'); process.exit(1); }
const db = new PrismaClient();
const d = (x) => (x ? new Date(x).toISOString().slice(0, 10) : "????-??-??");
try {
  let people;
  if (q.startsWith("id:")) people = await db.person.findMany({ where: { id: q.slice(3) } });
  else {
    const toks = normalizeName(q).split(" ").filter(Boolean);
    people = (await db.person.findMany({ where: { AND: toks.map((t) => ({ normName: { contains: t } })) } }));
  }
  if (!people.length) console.log("No existe.");
  for (const p of people) {
    const entries = await db.entry.findMany({
      where: { OR: [{ personId: p.id }, { partnerId: p.id }] },
      include: { event: { include: { competition: true } }, results: { include: { segment: true } }, partner: true, person: true },
    });
    entries.sort((a, b) => (a.event.competition.startDate?.getTime() ?? 0) - (b.event.competition.startDate?.getTime() ?? 0));
    console.log(`\n=== ${p.name} [${p.country ?? "?"}] · id:${p.id} · ${entries.length} participaciones ===`);
    for (const e of entries) {
      const ev = e.event;
      const pair = e.partner ? ` · pareja ${e.personId === p.id ? e.partner.name : e.person.name}` : "";
      console.log(`  ${d(ev.competition.startDate)} · ${ev.competition.name} · ${ev.name} [${ev.discipline ?? "?"}/${ev.category ?? "?"}] · país ${e.country ?? "-"} · club ${e.club ?? "-"} · final ${e.finalRank ?? "-"} · pts ${e.points ?? "-"}${pair}`);
      for (const r of e.results) console.log(`        ${r.segment.name}: puesto ${r.rank ?? "-"} · TES ${r.tes} PCS ${r.pcs} DED ${r.ded} = ${r.total}`);
    }
  }
} finally {
  await db.$disconnect();
}
