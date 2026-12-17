// Lista fichas que comparten el mismo normName (solo lectura, no cambia nada).
// Son las peligrosas: el importador elige la primera y las filas de la otra persona se pisan.
//   node --import tsx scores/find-same-normname.mjs              (mismo normName y mismo pais, o pais desconocido)
//   node --import tsx scores/find-same-normname.mjs --all        (tambien con paises distintos)
import { PrismaClient } from "./generated/client/index.js";

const all = process.argv.includes("--all");
const db = new PrismaClient();
try {
  const people = await db.person.findMany({
    select: { id: true, name: true, normName: true, country: true, _count: { select: { entries: true } } },
  });
  const byKey = new Map();
  for (const p of people) {
    if (!byKey.has(p.normName)) byKey.set(p.normName, []);
    byKey.get(p.normName).push(p);
  }
  const unk = (c) => !c || c === "?";
  let groups = 0;
  for (const [key, list] of byKey) {
    if (list.length < 2) continue;
    // subgrupos conflictivos: mismo pais, o alguno sin pais
    const conflict = all || list.some((a, i) => list.some((b, j) => i < j && (a.country === b.country || unk(a.country) || unk(b.country))));
    if (!conflict) continue;
    groups++;
    console.log(`clave "${key}"`);
    for (const p of list) console.log(`   ${p.name} [${p.country || "?"}] id:${p.id}  (${p._count.entries} resultados)`);
    console.log("");
  }
  console.log(`Grupos con la misma clave: ${groups}`);
} finally {
  await db.$disconnect();
}
