// Cambia el nombre con el que se muestra una persona o equipo.
//   node --import tsx scores/rename-person.mjs "Nombre actual" "Nombre nuevo"          (simula)
//   node --import tsx scores/rename-person.mjs "Nombre actual" "Nombre nuevo" --yes    (cambia)
// También vale "id:XXXX" en lugar del nombre actual. Si ya hay otra ficha con el nombre nuevo
// te avisa: en ese caso lo que quieres es unirlas con merge-people.mjs.
import { PrismaClient } from "./generated/client/index.js";

const args = process.argv.slice(2);
const yes = args.includes("--yes");
const [from, to] = args.filter((a) => !a.startsWith("--"));
if (!from || !to) {
  console.error('Uso: rename-person.mjs "Nombre actual" "Nombre nuevo" [--yes]');
  process.exit(1);
}
const norm = (v) => v.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim().toLowerCase();
const db = new PrismaClient();
try {
  const rows = from.startsWith("id:")
    ? await db.person.findMany({ where: { id: from.slice(3).trim() } })
    : await db.person.findMany({ where: { normName: norm(from) } });
  if (rows.length !== 1) {
    console.error(`"${from}": ${rows.length ? "hay " + rows.length + " personas con ese nombre (usa id:XXXX)" : "no existe"}.`);
    if (!rows.length) {
      // El nombre mostrado puede no coincidir con el interno: se busca por la palabra más larga.
      const word = norm(from.replace(/^id:/, "")).split(" ").sort((a, b) => b.length - a.length)[0];
      const near = await db.person.findMany({ where: { OR: [{ normName: { contains: word } }, { name: { contains: word, mode: "insensitive" } }] }, take: 15 });
      if (near.length) console.error("Parecidos (usa id:XXXX en lugar del nombre):\n" + near.map((q) => `  id:${q.id}  ${q.name} [${q.country ?? "?"}]`).join("\n"));
    }
    process.exit(1);
  }
  const p = rows[0];
  const clash = await db.person.findMany({ where: { normName: norm(to), id: { not: p.id } } });
  if (clash.length) {
    console.error(`Ya existe "${clash[0].name}" [${clash[0].country ?? "?"}] (id:${clash[0].id}). Para juntarlas usa merge-people.mjs. No se ha cambiado nada.`);
    process.exit(1);
  }
  console.log(`${p.name} [${p.country ?? "?"}]  ->  ${to}`);
  if (!yes) console.log("\n(Simulación: no se ha cambiado nada. Añade --yes.)");
  else {
    await db.person.update({ where: { id: p.id }, data: { name: to, normName: norm(to) } });
    console.log("Hecho.");
  }
} finally {
  await db.$disconnect();
}
