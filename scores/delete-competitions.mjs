// Borra competiciones concretas de la base de datos de Scores.
//   node --import tsx scores/delete-competitions.mjs                       (lista las que hay)
//   node --import tsx scores/delete-competitions.mjs --keep "A" "B" "C"    (simula: borraría todas menos esas)
//   node --import tsx scores/delete-competitions.mjs --keep "A" "B" --yes  (borra de verdad)
//   node --import tsx scores/delete-competitions.mjs --delete "X" --yes    (borra solo esas)
//   node --import tsx scores/delete-competitions.mjs --like "show" --yes    (borra las que CONTIENEN ese texto)
// Los nombres tienen que coincidir exactamente. Con --orphans borra además las personas
// que se quedan sin ninguna participación.
import { PrismaClient } from "./generated/client/index.js";

const args = process.argv.slice(2);
const yes = args.includes("--yes");
const orphans = args.includes("--orphans");
let mode = null;
const names = [];
for (const a of args) {
  if (a === "--keep") mode = "keep";
  else if (a === "--delete") mode = "delete";
  else if (a === "--like") mode = "like"; // borra las competiciones cuyo nombre CONTIENE el texto
  else if (a.startsWith("--")) continue;
  else names.push(a);
}

const db = new PrismaClient();
try {
  const comps = await db.competition.findMany({
    orderBy: [{ season: "desc" }, { startDate: "desc" }],
    include: { _count: { select: { events: true } } },
  });
  console.log(`\nCompeticiones en la base de datos (${comps.length}):`);
  for (const c of comps) console.log(`  [${c.season}] ${c.name}  · ${c.circuit ?? "sin circuito"} · ${c._count.events} pruebas`);
  if (!mode || !names.length) {
    console.log('\nUsa --keep "Nombre" ... o --delete "Nombre" ... para elegir.');
  } else {
    const missing = mode === "like" ? names.filter((n) => !comps.some((c) => c.name.toLowerCase().includes(n.toLowerCase()))) : names.filter((n) => !comps.some((c) => c.name === n));
    if (missing.length) {
      console.log("\nNo coinciden con ninguna competición (revisa mayúsculas y espacios):\n  " + missing.join("\n  "));
    } else {
      const toDelete = comps.filter((c) =>
        mode === "keep" ? !names.includes(c.name) : mode === "like" ? names.some((n) => c.name.toLowerCase().includes(n.toLowerCase())) : names.includes(c.name),
      );
      console.log(`\n${yes ? "BORRANDO" : "Borraría"} ${toDelete.length}:`);
      for (const c of toDelete) console.log(`  - [${c.season}] ${c.name}`);
      if (yes) {
        await db.competition.deleteMany({ where: { id: { in: toDelete.map((c) => c.id) } } });
        console.log("Hecho.");
        if (orphans) {
          const r = await db.person.deleteMany({ where: { entries: { none: {} }, partnerEntries: { none: {} } } });
          console.log(`Personas sin participaciones borradas: ${r.count}`);
        }
      } else console.log("\n(Simulación: no se ha borrado nada. Añade --yes.)");
    }
  }
} finally {
  await db.$disconnect();
}
