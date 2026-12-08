// Pone el país a UNA persona concreta.
//   node --import tsx scores/set-person-country.mjs "id:XXXX" ARG          (simula)
//   node --import tsx scores/set-person-country.mjs "Nombre" ARG --yes     (guarda)
import { PrismaClient } from "./generated/client/index.js";

const args = process.argv.slice(2);
const yes = args.includes("--yes");
const [who, country] = args.filter((a) => !a.startsWith("--"));
if (!who || !country) { console.error('Uso: set-person-country.mjs "id:XXXX" ARG [--yes]'); process.exit(1); }
const norm = (v) => v.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim().toLowerCase();

const db = new PrismaClient();
try {
  const rows = who.startsWith("id:")
    ? await db.person.findMany({ where: { id: who.slice(3).trim() } })
    : await db.person.findMany({ where: { normName: norm(who) } });
  if (rows.length !== 1) { console.error(`"${who}": ${rows.length ? "hay " + rows.length + " con ese nombre (usa id:XXXX)" : "no existe"}.`); process.exit(1); }
  const p = rows[0];
  const c = country.trim().toUpperCase();
  console.log(`${p.name}: ${p.country ?? "?"} -> ${c}`);
  if (!yes) console.log("(Simulación. Añade --yes.)");
  else { await db.person.update({ where: { id: p.id }, data: { country: c } }); console.log("Hecho."); }
} finally {
  await db.$disconnect();
}
