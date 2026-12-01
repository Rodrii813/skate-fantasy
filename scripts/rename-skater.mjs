// Cambia el nombre (firstName) de UN equipo/patinador sin pasar por el formulario
// del admin (que obliga a poner apellidos). No toca nada más: picks, predicciones
// y ligas van enlazados por id.
//   node scripts/rename-skater.mjs "texto a buscar" "Nombre nuevo"            → simula
//   node scripts/rename-skater.mjs "texto a buscar" "Nombre nuevo" --apply    → guarda
import { PrismaClient } from "@prisma/client";

const args = process.argv.slice(2).filter((a) => a !== "--apply");
const APPLY = process.argv.includes("--apply");
const [search, newName] = args;
if (!search || !newName) {
  console.error('Uso: node scripts/rename-skater.mjs "texto a buscar" "Nombre nuevo" [--apply]');
  process.exit(1);
}
const db = new PrismaClient();
try {
  const found = await db.skater.findMany({
    where: { OR: [{ firstName: { contains: search, mode: "insensitive" } }, { lastName: { contains: search, mode: "insensitive" } }] },
    include: { registrations: { include: { event: { select: { name: true } } } } },
  });
  for (const s of found) {
    console.log(`${s.id} | "${s.firstName}" "${s.lastName}" | ${s.country} | eventos: ${s.registrations.map((r) => r.event.name).join(", ") || "-"}`);
  }
  if (found.length !== 1) {
    console.log(`\nHe encontrado ${found.length}; hace falta exactamente 1. Afina el texto de búsqueda.`);
    process.exit(1);
  }
  console.log(`\nfirstName: "${found[0].firstName}"  →  "${newName}"  (lastName se queda igual: "${found[0].lastName}")`);
  if (!APPLY) { console.log("(Simulación. Añade --apply para guardar.)"); process.exit(0); }
  await db.skater.update({ where: { id: found[0].id }, data: { firstName: newName } });
  console.log("Guardado.");
} finally {
  await db.$disconnect();
}
