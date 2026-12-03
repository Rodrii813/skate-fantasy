// Borra una persona (o equipo) con todas sus participaciones y sus alias. Sirve para limpiar una ficha
// que se ha mezclado mal: después se reimportan los PDFs de esas pruebas y se vuelven a crear bien.
//   node --import tsx scores/delete-person.mjs "id:XXXX"          (simula: lista lo que borraría)
//   node --import tsx scores/delete-person.mjs "id:XXXX" --yes    (borra)
// No toca a las demás personas de esas pruebas.
import { PrismaClient } from "./generated/client/index.js";

const args = process.argv.slice(2);
const yes = args.includes("--yes");
const from = args.find((a) => !a.startsWith("--"));
if (!from) { console.error('Uso: delete-person.mjs "id:XXXX" [--yes]'); process.exit(1); }
const norm = (v) => v.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim().toLowerCase();
const db = new PrismaClient();
try {
  const rows = from.startsWith("id:")
    ? await db.person.findMany({ where: { id: from.slice(3).trim() } })
    : await db.person.findMany({ where: { normName: norm(from) } });
  if (rows.length !== 1) { console.error(`"${from}": ${rows.length ? "hay varias (usa id:XXXX)" : "no existe"}.`); process.exit(1); }
  const p = rows[0];
  const entries = await db.entry.findMany({ where: { personId: p.id }, include: { event: { include: { competition: true } } } });
  const asPartner = await db.entry.count({ where: { partnerId: p.id } });
  if (asPartner) { console.error(`Sale como pareja en ${asPartner} participaciones de otras personas: no se borra.`); process.exit(1); }
  const aliases = await db.personAlias.findMany({ where: { personId: p.id } });
  console.log(`${p.name} [${p.country ?? "?"}]  id:${p.id}`);
  console.log(`Participaciones que se borran (${entries.length}):`);
  entries.forEach((e) => console.log(`  - ${e.event.competition.name} · ${e.event.name}`));
  console.log(`Alias que se borran (${aliases.length}): ${aliases.map((a) => a.alias).join(", ") || "ninguno"}`);
  if (!yes) console.log("\n(Simulación: no se ha borrado nada. Añade --yes.)");
  else {
    await db.entry.deleteMany({ where: { personId: p.id } });
    await db.person.delete({ where: { id: p.id } });
    console.log("Borrado.");
  }
} finally {
  await db.$disconnect();
}
