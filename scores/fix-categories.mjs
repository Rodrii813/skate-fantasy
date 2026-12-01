// Rellena la categoría de las pruebas que no la tienen (Espoir, Minis...) a partir del nombre.
//   node --import tsx scores/fix-categories.mjs          (muestra qué cambiaría)
//   node --import tsx scores/fix-categories.mjs --yes    (aplica)
import { PrismaClient } from "./generated/client/index.js";
import { categoryFromName } from "./pdfMeta.mjs";

const yes = process.argv.includes("--yes");
const db = new PrismaClient();
try {
  const events = await db.event.findMany({ where: { category: null }, select: { id: true, name: true } });
  const groups = new Map();
  for (const e of events) {
    const cat = categoryFromName(e.name);
    if (!cat) continue;
    const k = `${cat}`;
    groups.set(k, [...(groups.get(k) ?? []), e]);
  }
  for (const [cat, list] of groups) console.log(`${cat}  <-  ${[...new Set(list.map((e) => e.name))].slice(0, 4).join(" | ")}${list.length > 4 ? " ..." : ""} (${list.length})`);
  console.log(`Pruebas sin categoría: ${events.length} · con categoría deducible: ${[...groups.values()].flat().length}`);
  if (!yes) console.log("(Simulación. Añade --yes para aplicar.)");
  else {
    for (const [cat, list] of groups) await db.event.updateMany({ where: { id: { in: list.map((e) => e.id) } }, data: { category: cat } });
    console.log("Hecho.");
  }
} finally {
  await db.$disconnect();
}
