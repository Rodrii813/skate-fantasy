// Lista las pruebas con danza obligatoria ya importadas y detecta las que quedaron mal.
//   node --import tsx scores/find-compulsory.mjs
// Antes, un PDF con "Compulsory 1" y "Compulsory 2" se guardaba como un único segmento "Compulsory Dance" y la
// 2.ª puntuación pisaba a la 1.ª. Las competiciones marcadas con ⚠ hay que volver a importarlas (si usas
// delete-competitions --delete "Nombre" antes de reimportar, no queda el segmento viejo).
import { PrismaClient } from "./generated/client/index.js";

const db = new PrismaClient();
try {
  const segs = await db.segment.findMany({
    where: { name: { contains: "ompulsory", mode: "insensitive" } },
    include: { event: { include: { competition: true } }, _count: { select: { results: true } } },
  });
  if (!segs.length) { console.log("No hay segmentos de danza obligatoria en la base de datos."); process.exit(0); }
  const byComp = new Map();
  for (const s of segs) {
    const c = s.event.competition;
    if (!byComp.has(c.id)) byComp.set(c.id, { name: c.name, season: c.season, segs: [] });
    byComp.get(c.id).segs.push(s);
  }
  for (const c of [...byComp.values()].sort((a, b) => String(a.season).localeCompare(String(b.season)) || a.name.localeCompare(b.name))) {
    const bad = c.segs.filter((s) => /^compulsory dance$/i.test(s.name.trim()));
    console.log(`${bad.length ? "⚠" : "✓"} ${c.name} (${c.season}): ${c.segs.length} segmentos` + (bad.length ? ` — ${bad.length} como "Compulsory Dance" sin separar` : ""));
    for (const s of bad) console.log(`     ${s.event.name} · ${s.name} · ${s._count.results} resultados`);
  }
} finally {
  await db.$disconnect();
}
