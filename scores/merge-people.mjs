// Une dos patinadores que son la misma persona. Todo lo de "sobrante" pasa a "principal"
// y la grafía sobrante queda como alias, así las próximas importaciones ya la reconocen.
//   node --import tsx scores/merge-people.mjs "Nombre principal" "Nombre sobrante"          (simula)
//   node --import tsx scores/merge-people.mjs "Nombre principal" "Nombre sobrante" --yes    (une)
// También se puede usar el id: "id:abc123" (el script lo muestra si un nombre no existe).
// --name "Nombre final" cambia el nombre con el que se queda la ficha.
// Mismo nombre y distinto país: "FOLLOT NINA|FRA" "FOLLOT NINA|ITA".
// Los nombres se buscan sin tener en cuenta mayúsculas ni acentos.
import { PrismaClient } from "./generated/client/index.js";

const args = process.argv.slice(2);
const yes = args.includes("--yes");
const ni = args.indexOf("--name"); // --name "Nombre final": nombre con el que se queda la ficha unida
const newName = ni >= 0 ? args[ni + 1] : null;
const [keepName, dropName] = args.filter((a, i) => !a.startsWith("--") && !(ni >= 0 && i === ni + 1));
if (!keepName || !dropName) {
  console.error('Uso: merge-people.mjs "Nombre principal" "Nombre sobrante" [--yes]');
  process.exit(1);
}
const norm = (v) => v.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim().toLowerCase();

const db = new PrismaClient();
try {
  const find = async (arg) => {
    // "Nombre|FRA" permite elegir entre dos fichas con el mismo nombre y distinto país.
    const [name, ctry] = arg.split("|");
    if (name.startsWith("id:")) {
      const p = await db.person.findUnique({ where: { id: name.slice(3).trim() } });
      if (!p) { console.error(`No existe la persona ${name}.`); process.exit(1); }
      return p;
    }
    let rows = await db.person.findMany({ where: { normName: norm(name) } });
    if (ctry) rows = rows.filter((r) => (r.country ?? "") === ctry.trim().toUpperCase());
    if (rows.length !== 1) {
      console.error(`"${name}": ${rows.length ? "hay " + rows.length + " personas con ese nombre (indica una sola)" : "no existe"}.`);
      if (!rows.length) {
        const last = norm(name).split(" ").pop();
        const near = await db.person.findMany({ where: { OR: [{ normName: { contains: last } }, { name: { contains: last, mode: "insensitive" } }] }, take: 15 });
        if (near.length) console.error("Parecidos (puedes usar id:XXXX en lugar del nombre):\n" + near.map((p) => `  id:${p.id}  ${p.name} [${p.country ?? "?"}]`).join("\n"));
      }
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
  const segsOf = async (entryId) => (await db.segmentResult.findMany({ where: { entryId }, select: { segmentId: true } })).map((r) => r.segmentId);
  for (const e of fusable) {
    const a = new Set(await segsOf(keepByEvent.get(e.eventId).id));
    const clash = (await segsOf(e.id)).filter((x) => a.has(x));
    if (clash.length) {
      const ev = await db.event.findUnique({ where: { id: e.eventId }, include: { competition: true } });
      const mk = async (entry) => (await db.segmentResult.findMany({ where: { entryId: entry.id, segmentId: { in: clash } }, include: { segment: true } })).map((r) => `${r.segment.name} ${r.total}`).join(" | ");
      console.error(`Los dos compiten en el mismo segmento de una misma prueba: ${ev?.competition.name} · ${ev?.name}`);
      console.error(`   ${keep.name} (final ${keepByEvent.get(e.eventId).finalRank ?? "-"}): ${await mk(keepByEvent.get(e.eventId))}`);
      console.error(`   ${drop.name} (final ${e.finalRank ?? "-"}): ${await mk(e)}`);
      console.error("No pueden ser la misma persona (o es una participación repetida con notas distintas). No se ha cambiado nada.");
      process.exit(1);
    }
  }
  console.log(`Principal: ${keep.name} [${keep.country ?? "?"}]`);
  console.log(`Sobrante:  ${drop.name} [${drop.country ?? "?"}]`);
  console.log(`Participaciones que pasan al principal: ${movable.length} + ${asPartner.length} como pareja`);
  if (fusable.length) console.log(`Participaciones que se fusionan con otra de la misma prueba: ${fusable.length}`);
  if (newName) console.log(`Nombre final: ${newName}`);
  if (!yes) console.log("\n(Simulación: no se ha cambiado nada. Añade --yes.)");
  else {
    for (const e of movable) await db.entry.update({ where: { id: e.id }, data: { personId: keep.id } });
    for (const e of fusable) {
      const target = keepByEvent.get(e.eventId);
      for (const r of await db.segmentResult.findMany({ where: { entryId: e.id } })) await db.segmentResult.update({ where: { id: r.id }, data: { entryId: target.id } });
      const data = {};
      for (const f of ["finalRank", "points", "partnerId", "country", "club"]) if (target[f] == null && e[f] != null) data[f] = e[f];
      if (Object.keys(data).length) await db.entry.update({ where: { id: target.id }, data });
      await db.entry.delete({ where: { id: e.id } });
    }
    await db.entry.updateMany({ where: { partnerId: drop.id }, data: { partnerId: keep.id } });
    await db.personAlias.updateMany({ where: { personId: drop.id }, data: { personId: keep.id } });
    if (drop.normName !== keep.normName) await db.personAlias.upsert({ where: { alias: drop.normName }, create: { personId: keep.id, alias: drop.normName }, update: { personId: keep.id } });
    const left = await db.entry.count({ where: { OR: [{ personId: drop.id }, { partnerId: drop.id }] } });
    if (!left) {
      await db.person.delete({ where: { id: drop.id } });
      console.log("Unidos. Sobrante borrado.");
    } else console.log(`Unidos, pero el sobrante conserva ${left} participaciones y no se ha borrado.`);
    // El nombre más completo (más palabras) pasa a ser el que se muestra.
    if (drop.name.split(/\s+/).length > keep.name.split(/\s+/).length) await db.person.update({ where: { id: keep.id }, data: { name: drop.name } });
    if (newName) {
      await db.person.update({ where: { id: keep.id }, data: { name: newName, normName: norm(newName) } });
      console.log(`Nombre final: ${newName}`);
    }
  }
} finally {
  await db.$disconnect();
}
