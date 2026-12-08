// Corrige tildes escritas al revés (CÌGARZON -> CÍGARZON) en los nombres de personas ya guardadas.
//   node --import tsx scores/fix-accents.mjs          (simula)
//   node --import tsx scores/fix-accents.mjs --yes    (aplica)
// Solo cambia el nombre para mostrar; el normName (sin tildes) no cambia, así que no afecta a duplicados.
import { PrismaClient } from "./generated/client/index.js";
import { fixGrave, dudosoGrave } from "./personMatch.mjs";

const apply = process.argv.includes("--yes");
const db = new PrismaClient();
try {
  const people = await db.person.findMany({ select: { id: true, name: true, country: true } });
  const fix = [], dudosos = [];
  for (const p of people) {
    const n = fixGrave(p.name, p.country);
    if (n !== p.name) fix.push({ ...p, nuevo: n });
    else if (dudosoGrave(p.name, p.country)) dudosos.push(p);
  }
  console.log(`${fix.length} nombres a corregir:`);
  for (const f of fix) console.log(`  [${f.country ?? "?"}] ${f.name}  ->  ${f.nuevo}`);
  if (dudosos.length) {
    console.log(`\n${dudosos.length} con È/Ò/À en ESP/AND/POR/BRA (pueden ser legítimos: catalán, portugués). NO se tocan:`);
    for (const d of dudosos) console.log(`  [${d.country}] ${d.name}  (id:${d.id})`);
  }
  if (!apply) console.log("\n(Simulación: añade --yes para aplicar.)");
  else {
    for (const f of fix) await db.person.update({ where: { id: f.id }, data: { name: f.nuevo } });
    console.log(`\nAplicado: ${fix.length} nombres.`);
  }
} finally {
  await db.$disconnect();
}
