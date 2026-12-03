// Lista (y quita) los alias de una ficha.
//   node --import tsx scores/aliases.mjs "Nombre"                       (lista los alias)
//   node --import tsx scores/aliases.mjs "Nombre" --remove "pau garcia" (simula)   ... añade --yes para aplicar
// También vale "id:XXXX" en lugar del nombre.
import { PrismaClient } from "./generated/client/index.js";

const args = process.argv.slice(2);
const yes = args.includes("--yes");
const flag = (n) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : null; };
const rm = flag("--remove");
const from = args.find((a, i) => !a.startsWith("--") && args[i - 1] !== "--remove");
if (!from) { console.error('Uso: aliases.mjs "Nombre" [--remove "alias" --yes]'); process.exit(1); }
const norm = (v) => v.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim().toLowerCase();

const db = new PrismaClient();
try {
  const rows = from.startsWith("id:")
    ? await db.person.findMany({ where: { id: from.slice(3).trim() } })
    : await db.person.findMany({ where: { normName: norm(from) } });
  if (rows.length !== 1) { console.error(`"${from}": ${rows.length ? "hay " + rows.length + " con ese nombre (usa id:XXXX)" : "no existe"}.`); process.exit(1); }
  const p = rows[0];
  const aliases = await db.personAlias.findMany({ where: { personId: p.id } });
  console.log(`${p.name} [${p.country ?? "?"}]  id:${p.id}`);
  console.log(aliases.length ? aliases.map((a) => `  - ${a.alias}`).join("\n") : "  (sin alias)");
  if (rm) {
    const a = aliases.find((x) => x.alias === norm(rm));
    if (!a) { console.error(`\nNo tiene el alias "${norm(rm)}".`); process.exit(1); }
    if (!yes) { console.log(`\nSimulación: se quitaría el alias "${a.alias}". Añade --yes para aplicar.`); }
    else { await db.personAlias.delete({ where: { alias: a.alias } }); console.log(`\nAlias "${a.alias}" quitado.`); }
  }
} finally {
  await db.$disconnect();
}
