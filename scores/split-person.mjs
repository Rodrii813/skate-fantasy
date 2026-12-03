// Deshace una unión equivocada: saca algunas participaciones de una persona y las pasa a una ficha nueva.
//   1) node --import tsx scores/split-person.mjs "Nombre"                       (lista sus participaciones, numeradas)
//   2) node --import tsx scores/split-person.mjs "Nombre" --move 1,2,4 --new "Nombre nuevo" --alias-word olot          (simula)
//      ... añade --yes para aplicar.
// --alias-word: los alias de la ficha original que contengan esa palabra pasan a la ficha nueva
//               (así las próximas importaciones no vuelven a unirlas).
// También vale "id:XXXX" en lugar del nombre.
import { PrismaClient } from "./generated/client/index.js";

const args = process.argv.slice(2);
const yes = args.includes("--yes");
const flag = (n) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : null; };
const flagVals = new Set(["--move", "--new", "--alias-word"].map((f) => { const i = args.indexOf(f); return i >= 0 ? i + 1 : -1; }));
const from = args.find((a, i) => !a.startsWith("--") && !flagVals.has(i));
if (!from) { console.error('Uso: split-person.mjs "Nombre" [--move 1,2 --new "Nombre nuevo" --alias-word palabra] [--yes]'); process.exit(1); }
const norm = (v) => v.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim().toLowerCase();

const db = new PrismaClient();
try {
  let rows = from.startsWith("id:")
    ? await db.person.findMany({ where: { id: from.slice(3).trim() } })
    : await db.person.findMany({ where: { normName: norm(from) } });
  if (rows.length !== 1) {
    console.error(`"${from}": ${rows.length ? "hay " + rows.length + " con ese nombre (usa id:XXXX)" : "no existe"}.`);
    if (!rows.length) {
      const word = norm(from.replace(/^id:/, "")).split(" ").sort((a, b) => b.length - a.length)[0];
      const near = await db.person.findMany({ where: { OR: [{ normName: { contains: word } }, { name: { contains: word, mode: "insensitive" } }] }, take: 15 });
      if (near.length) console.error("Parecidos:\n" + near.map((q) => `  id:${q.id}  ${q.name} [${q.country ?? "?"}]`).join("\n"));
    }
    process.exit(1);
  }
  const p = rows[0];
  const entries = (await db.entry.findMany({ where: { OR: [{ personId: p.id }, { partnerId: p.id }] }, include: { event: { include: { competition: true } } } }))
    .sort((a, b) => (a.event.competition.name + a.event.name).localeCompare(b.event.competition.name + b.event.name));
  console.log(`${p.name} [${p.country ?? "?"}]  id:${p.id}`);
  entries.forEach((e, i) => console.log(`  ${i + 1}) ${e.event.competition.name} · ${e.event.name}${e.partnerId === p.id ? " (como pareja)" : ""}`));
  const move = flag("--move");
  const newName = flag("--new");
  if (!move || !newName) {
    console.log('\nPara separar: --move 1,2,3 --new "Nombre nuevo" [--alias-word palabra] [--yes]');
  } else {
    const idx = move.split(",").map((x) => Number(x.trim()) - 1);
    if (idx.some((i) => !(i >= 0 && i < entries.length))) { console.error("Número de participación fuera de rango."); process.exit(1); }
    const picked = idx.map((i) => entries[i]);
    const word = flag("--alias-word");
    const aliases = word ? (await db.personAlias.findMany({ where: { personId: p.id } })).filter((a) => a.alias.includes(norm(word))) : [];
    console.log(`\nPasan a la ficha nueva "${newName}" (${picked.length}):`);
    picked.forEach((e) => console.log(`   - ${e.event.competition.name} · ${e.event.name}`));
    if (aliases.length) console.log(`Alias que pasan a la ficha nueva: ${aliases.map((a) => a.alias).join(", ")}`);
    if (!yes) console.log("\n(Simulación: no se ha cambiado nada. Añade --yes.)");
    else {
      const np = await db.person.create({ data: { name: newName, normName: norm(newName), country: p.country, gender: p.gender } });
      for (const e of picked) {
        if (e.personId === p.id) await db.entry.update({ where: { id: e.id }, data: { personId: np.id } });
        else await db.entry.update({ where: { id: e.id }, data: { partnerId: np.id } });
      }
      for (const a of aliases) await db.personAlias.update({ where: { id: a.id }, data: { personId: np.id } });
      console.log(`Hecho. Nueva ficha id:${np.id}`);
    }
  }
} finally {
  await db.$disconnect();
}
