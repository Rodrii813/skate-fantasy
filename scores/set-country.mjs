// Pone el país a los patinadores que lo tienen vacío en las competiciones de un bloque (circuito).
// Sirve para Portugal: las actas por patinador de la FPP no traen país y salen con "–".
//   node --import tsx scores/set-country.mjs --circuit "Portugal" --country POR          (simula)
//   node --import tsx scores/set-country.mjs --circuit "Portugal" --country POR --yes    (guarda)
// Solo toca personas SIN país; nunca cambia uno que ya lo tenga.
import { PrismaClient } from "./generated/client/index.js";

const args = process.argv.slice(2);
const val = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const circuit = val("--circuit");
const country = val("--country");
const yes = args.includes("--yes");
if (!circuit || !country) { console.error('Uso: set-country.mjs --circuit "Portugal" --country POR [--yes]'); process.exit(1); }

const db = new PrismaClient();
try {
  const comps = await db.competition.findMany({ where: { circuit }, select: { id: true, name: true } });
  if (!comps.length) { console.error(`No hay competiciones con circuito "${circuit}".`); process.exit(1); }
  const entries = await db.entry.findMany({
    where: { event: { competitionId: { in: comps.map((c) => c.id) } } },
    select: { personId: true, partnerId: true },
  });
  const ids = new Set();
  for (const e of entries) { ids.add(e.personId); if (e.partnerId) ids.add(e.partnerId); }
  const people = await db.person.findMany({ where: { id: { in: [...ids] }, country: null }, select: { id: true, name: true } });
  console.log(`Competiciones del circuito "${circuit}": ${comps.length}`);
  console.log(`Personas sin país: ${people.length}`);
  people.slice(0, 15).forEach((p) => console.log("  - " + p.name));
  if (people.length > 15) console.log(`  ... y ${people.length - 15} más`);
  if (!yes) console.log("\n(Simulación: no se ha cambiado nada. Añade --yes.)");
  else {
    const r = await db.person.updateMany({ where: { id: { in: people.map((p) => p.id) } }, data: { country } });
    console.log(`\nActualizadas ${r.count} personas a ${country}.`);
  }
} finally {
  await db.$disconnect();
}
