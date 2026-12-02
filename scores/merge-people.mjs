// Une dos patinadores que son la misma persona. Todo lo de "sobrante" pasa a "principal"
// y la grafía sobrante queda como alias, así las próximas importaciones ya la reconocen.
//   node --import tsx scores/merge-people.mjs "Nombre principal" "Nombre sobrante"          (simula)
//   node --import tsx scores/merge-people.mjs "Nombre principal" "Nombre sobrante" --yes    (une)
// Los nombres se buscan sin tener en cuenta mayúsculas ni acentos.
import { PrismaClient } from "./generated/client/index.js";

const args = process.argv.slice(2);
const yes = args.includes("--yes");
const [keepName, dropName] = args.filter((a) => !a.startsWith("--"));
if (!keepName || !dropName) {
  console.error('Uso: merge-people.mjs "Nombre principal" "Nombre sobrante" [--yes]');
  process.exit(1);
}
const norm = (v) => v.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim().toLowerCase();

const db = new PrismaClient();
try {
  const find = async (name) => {
    // Por nombre normalizado; si no, por el nombre tal cual está guardado (personas antiguas con el
    // nombre normalizado distinto, p.ej. con acentos).
    let rows = await db.person.findMany({ where: { normName: norm(name) } });
    if (!rows.length) rows = await db.person.findMany({ where: { name: { equals: name, mode: "insensitive" } } });
    if (rows.length !== 1) {
      console.error(`"${name}": ${rows.length ? "hay " + rows.length + " personas con ese nombre (indica una sola)" : "no existe"}.`);
      process.exit(1);
    }
    return rows[0];
  };
  const keep = await find(keepName);
  const drop = await find(dropName);
  if (keep.id === drop.id) {
    console.error("Son la misma persona.");
    process.exit(1);
  }
  const own = await db.entry.findMany({ where: { personId: drop.id } });
  const asPartner = await db.entry.findMany({ where: { partnerId: drop.id } });
  const keepEntries = await db.entry.findMany({ where: { personId: keep.id } });
  const keepByEvent = new Map(keepEntries.map((e) => [e.eventId, e]));
  const movable = own.filter((e) => !keepByEvent.has(e.eventId));
  // Misma prueba con las dos grafías: se fusionan en una sola participación, salvo que los dos
  // tengan resultado en el MISMO segmento (entonces son personas distintas).
  const fusable = own.filter((e) => keepByEvent.has(e.eventId));
  const resOf = async (entryId) => db.segmentResult.findMany({ where: { entryId }, select: { id: true, segmentId: true, rank: true, total: true } });
  let dupRows = 0;
  for (const e of fusable) {
    const a = new Map((await resOf(keepByEvent.get(e.eventId).id)).map((r) => [r.segmentId, r]));
    for (const r of await resOf(e.id)) {
      const k = a.get(r.segmentId);
      if (!k) continue;
      // Mismo segmento: solo vale si es EXACTAMENTE el mismo resultado (la misma acta importada con
      // dos grafías del nombre); si el puesto o la nota difieren son dos patinadores distintos.
      if (k.rank === r.rank && Math.abs(Number(k.total) - Number(r.total)) < 0.005) dupRows++;
      else {
        console.error("Los dos compiten en el mismo segmento de una misma prueba con resultados distintos: no pueden ser la misma persona. No se ha cambiado nada.");
        process.exit(1);
      }
    }
  }
  console.log(`Principal: ${keep.name} [${keep.country ?? "?"}]`);
  console.log(`Sobrante:  ${drop.name} [${drop.country ?? "?"}]`);
  console.log(`Participaciones que pasan al principal: ${movable.length} + ${asPartner.length} como pareja`);
  if (fusable.length) console.log(`Participaciones que se fusionan con otra de la misma prueba: ${fusable.length}`);
  if (dupRows) console.log(`Resultados idénticos duplicados (misma acta con las dos grafías) que se descartan: ${dupRows}`);
  if (!yes) console.log("\n(Simulación: no se ha cambiado nada. Añade --yes.)");
  else {
    for (const e of movable) await db.entry.update({ where: { id: e.id }, data: { personId: keep.id } });
    for (const e of fusable) {
      const target = keepByEvent.get(e.eventId);
      const have = new Set((await db.segmentResult.findMany({ where: { entryId: target.id }, select: { segmentId: true } })).map((r) => r.segmentId));
      for (const r of await db.segmentResult.findMany({ where: { entryId: e.id } })) {
        if (have.has(r.segmentId)) await db.segmentResult.delete({ where: { id: r.id } }); // duplicado idéntico
        else await db.segmentResult.update({ where: { id: r.id }, data: { entryId: target.id } });
      }
      const data = {};
      for (const f of ["finalRank", "points", "partnerId", "country", "club"]) if (target[f] == null && e[f] != null) data[f] = e[f];
      if (Object.keys(data).length) await db.entry.update({ where: { id: target.id }, data });
      await db.entry.delete({ where: { id: e.id } });
    }
    await db.entry.updateMany({ where: { partnerId: drop.id }, data: { partnerId: keep.id } });
    await db.personAlias.updateMany({ where: { personId: drop.id }, data: { personId: keep.id } });
    await db.personAlias.upsert({ where: { alias: drop.normName }, create: { personId: keep.id, alias: drop.normName }, update: { personId: keep.id } });
    const left = await db.entry.count({ where: { OR: [{ personId: drop.id }, { partnerId: drop.id }] } });
    if (!left) {
      await db.person.delete({ where: { id: drop.id } });
      console.log("Unidos. Sobrante borrado.");
    } else console.log(`Unidos, pero el sobrante conserva ${left} participaciones y no se ha borrado.`);
    // El nombre más completo (más palabras) pasa a ser el que se muestra.
    if (drop.name.split(/\s+/).length > keep.name.split(/\s+/).length) await db.person.update({ where: { id: keep.id }, data: { name: drop.name } });
  }
} finally {
  await db.$disconnect();
}
