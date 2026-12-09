// Quita el nº de licencia que algunas actas (Portugal) dejaron delante del nombre: "71183 MADALENA RODRIGUES COSTA".
//   node --env-file=.env.local --import tsx scores/fix-numbered-names.mjs          (simula)
//   node --env-file=.env.local --import tsx scores/fix-numbered-names.mjs --yes    (arregla)
// Si ya existe la ficha con el nombre limpio, las une (todo pasa a la ficha limpia) salvo que
// compitan en el mismo segmento; en ese caso te dice qué hacer a mano.
import { PrismaClient } from "./generated/client/index.js";

// "71183 NOMBRE" y también parejas: "77222 - 77220 LEONOR SOUSA - MARTIM SOUSA"
const NUM = /^\s*(?:\d{3,}\s*-\s*)*\d{3,}\s+/;
const yes = process.argv.includes("--yes");
const norm = (v) => v.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim().toLowerCase();
const db = new PrismaClient();
try {
  const bad = await db.person.findMany({ where: { name: { startsWith: "" } } }).then((r) => r.filter((p) => NUM.test(p.name)));
  console.log(`${bad.length} personas con número delante\n`);
  let ren = 0, merged = 0, manual = [];
  for (const p of bad) {
    const clean = p.name.replace(NUM, "").trim();
    const n = norm(clean);
    const other = await db.person.findFirst({ where: { normName: n, id: { not: p.id }, ...(p.country ? { OR: [{ country: p.country }, { country: null }] } : {}) } });
    if (!other) {
      console.log(`  renombrar  ${p.name}  ->  ${clean}`);
      if (yes) await db.person.update({ where: { id: p.id }, data: { name: clean, normName: n } });
      ren++;
    } else {
      console.log(`  unir       ${p.name}  ->  ${other.name} (id:${other.id})`);
      manual.push(`node --env-file=.env.local --import tsx scores/merge-people.mjs "id:${other.id}" "id:${p.id}" --name "${clean}" --yes`);
    }
  }
  console.log(`\n${ren} renombradas${yes ? "" : " (simulación)"}`);
  if (manual.length) console.log(`\nYa existían limpias; únelas con:\n${manual.join("\n")}`);
  if (!yes && bad.length) console.log("\n(Simulación: añade --yes para aplicar.)");
} finally { await db.$disconnect(); }
