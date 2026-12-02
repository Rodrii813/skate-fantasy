// Busca "patinadores" con pinta de basura del importador (nombres larguísimos o con cifras,
// p. ej. una fila entera de la tabla de clasificación leída como nombre) y dice en qué
// competición y prueba están, para borrar esa competición y volver a importarla.
//   node --import tsx scores/find-garbage-people.mjs
import { PrismaClient } from "./generated/client/index.js";

const db = new PrismaClient();
try {
  const people = await db.person.findMany();
  const bad = people.filter((p) => p.name.length > 45 || /\d/.test(p.name));
  console.log(`\nPersonas sospechosas: ${bad.length}`);
  const comps = new Map();
  for (const p of bad) {
    const entries = await db.entry.findMany({
      where: { OR: [{ personId: p.id }, { partnerId: p.id }] },
      include: { event: { include: { competition: true } } },
    });
    console.log(`\n"${p.name.slice(0, 90)}${p.name.length > 90 ? "…" : ""}"  [${p.country ?? "?"}]`);
    for (const e of entries) {
      console.log(`    ${e.event.competition.name} · ${e.event.name}`);
      comps.set(e.event.competition.name, (comps.get(e.event.competition.name) ?? 0) + 1);
    }
    if (!entries.length) console.log("    (sin participaciones: se borra con delete-competitions --orphans)");
  }
  if (comps.size) {
    console.log("\nCompeticiones afectadas (nº de entradas basura):");
    for (const [n, c] of comps) console.log(`  ${c}  ${n}`);
  }
} finally {
  await db.$disconnect();
}
