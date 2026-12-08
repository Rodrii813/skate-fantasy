// Arregla "patinadores" con basura pegada al nombre (puesto+país+nota delante, hora detrás,
// o una pareja "A - B" guardada como una sola persona). Por defecto solo enseña lo que haría.
//   node --import tsx scores/fix-garbage-people.mjs          (simulación)
//   node --import tsx scores/fix-garbage-people.mjs --yes    (aplica)
import { PrismaClient } from "./generated/client/index.js";
import { normalizeName } from "../src/lib/normalizeName.ts";

const yes = process.argv.includes("--yes");
const clean = (n) =>
  n
    .replace(/^\d{1,3}[A-Z]{3}\s?\d{1,3}\.\d\d\s*/, "") // "12TPE 41.47TZU-YUAN JEN"
    .replace(/(?:\s+-)?\s+\d{1,2}:\d{2}:\d{2}(\s*[AP]\.?\s*M\.?)?$/i, "") // hora del pie de página
    .replace(/\s+/g, " ")
    .trim();

const db = new PrismaClient();
try {
  const people = await db.person.findMany();
  const find = async (name, exceptId) =>
    (await db.person.findMany({ where: { normName: normalizeName(name) } })).find((p) => p.id !== exceptId);
  let fixed = 0;
  for (const g of people) {
    const c = clean(g.name);
    if (c === g.name || !c) continue;
    const entries = await db.entry.findMany({ where: { personId: g.id }, include: { event: { include: { competition: true } } } });
    const where = entries.map((e) => `${e.event.competition.name} · ${e.event.name}`).join(" | ");
    const pair = c.split(/\s+-\s+/).map((s) => s.trim()).filter(Boolean);
    console.log(`\n"${g.name}"  →  ${pair.length === 2 ? `PAREJA "${pair[0]}" + "${pair[1]}"` : `"${c}"`}\n    ${where}`);
    if (pair.length > 2) { console.log("    (más de dos nombres: lo dejo, míralo a mano)"); continue; }
    if (!yes) { fixed++; continue; }

    if (pair.length === 2) {
      const get = async (n) =>
        (await find(n, g.id)) ?? (await db.person.create({ data: { name: n, normName: normalizeName(n), country: g.country } }));
      const A = await get(pair[0]);
      const B = await get(pair[1]);
      for (const e of entries) {
        const clash = await db.entry.findFirst({ where: { eventId: e.eventId, personId: A.id } });
        if (clash) { console.log(`    ⚠ ${A.name} ya tiene entrada en ${e.event.name}: no se toca`); continue; }
        await db.entry.update({ where: { id: e.id }, data: { personId: A.id, partnerId: B.id } });
      }
    } else {
      const t = await find(c, g.id);
      if (t) {
        for (const e of entries) {
          const clash = await db.entry.findFirst({ where: { eventId: e.eventId, personId: t.id } });
          if (clash) { console.log(`    ⚠ ${t.name} ya tiene entrada en ${e.event.name}: no se toca`); continue; }
          await db.entry.update({ where: { id: e.id }, data: { personId: t.id } });
        }
      } else {
        await db.person.update({ where: { id: g.id }, data: { name: c, normName: normalizeName(c) } });
        fixed++;
        continue;
      }
    }
    const left = await db.entry.count({ where: { OR: [{ personId: g.id }, { partnerId: g.id }] } });
    if (!left) await db.person.delete({ where: { id: g.id } });
    fixed++;
  }
  console.log(`\n${yes ? "Arregladas" : "Se arreglarían"}: ${fixed}${yes ? "" : "\n(Simulación: añade --yes para aplicar.)"}`);
} finally {
  await db.$disconnect();
}
