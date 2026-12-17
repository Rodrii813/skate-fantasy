// Busca FICHAS DE PAREJA guardadas como si fueran una persona ("PAULO ANDIA Y ANAHI SAAVEDRA", "A - B", "A / B")
// y, cuando cada mitad corresponde a UNA persona que ya existe (mismo país), reparte la participación:
// la primera mitad pasa a ser la persona principal y la segunda su pareja. Después borra la ficha de pareja si queda vacía.
//   node --import tsx scores/fix-pair-people.mjs            (lista y enseña qué haría)
//   node --import tsx scores/fix-pair-people.mjs --apply    (aplica solo los casos seguros)
// Nunca toca equipos (Show/Precision/Quartets) ni parejas cuyo nombre no se pueda separar con seguridad.
import { PrismaClient } from "./generated/client/index.js";

const apply = process.argv.includes("--apply");
const norm = (v) => v.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-zA-Z ]/g, " ").replace(/\s+/g, " ").trim().toLowerCase();
const STOP = new Set(["de", "da", "do", "dos", "das", "e", "del", "la", "y"]);
const toks = (s) => norm(s).split(" ").filter((t) => t && !STOP.has(t));
const contains = (small, big) => small.length >= 2 && small.every((t) => big.includes(t));
const SEP = /\s+(?:-|\/|&|\by\b|\band\b)\s+/i;

const db = new PrismaClient();
try {
  // Modo manual: --pair id:FICHA_PAREJA --a id:PRIMERA_MITAD --b id:SEGUNDA_MITAD [--yes]
  const flag = (n) => { const i = process.argv.indexOf(n); return i >= 0 ? process.argv[i + 1] : null; };
  if (flag("--pair")) {
    const get = async (v) => db.person.findUnique({ where: { id: String(v).replace(/^id:/, "").trim() } });
    // --a-new "NOMBRE": la primera mitad no existe todavía y se crea (con el país de la ficha de pareja).
    const P = await get(flag("--pair")), B = await get(flag("--b"));
    let A = flag("--a") ? await get(flag("--a")) : null;
    const aNew = flag("--a-new");
    if (!P || !B || (!A && !aNew)) { console.error("Alguna ficha no existe (usa id:XXXX en --pair y --b, y --a id:XXXX o --a-new \"NOMBRE\")."); process.exit(1); }
    if (!A) {
      if (process.argv.includes("--yes")) {
        const n = (v) => v.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim().toLowerCase();
        A = await db.person.create({ data: { name: aNew, normName: n(aNew), country: P.country ?? null } });
      } else A = { id: "(nueva)", name: aNew + " (se creará)", country: P.country };
    }
    const entries = await db.entry.findMany({ where: { personId: P.id }, include: { event: { include: { competition: true } } } });
    console.log(`Ficha de pareja: ${P.name} · ${entries.length} participaciones\n   persona principal: ${A.name} [${A.country ?? "?"}]\n   pareja:            ${B.name} [${B.country ?? "?"}]`);
    const segsOf = async (id) => (await db.segmentResult.findMany({ where: { entryId: id }, select: { segmentId: true, total: true } }));
    for (const e of entries) {
      const clash = await db.entry.findUnique({ where: { eventId_personId: { eventId: e.eventId, personId: A.id } } });
      console.log(`   ${e.event.competition.name} · ${e.event.name}${clash ? "  (ya existe una participación de " + A.name + " en esta prueba: se fusionan)" : ""}`);
      if (clash) {
        const mine = await segsOf(clash.id);
        for (const r of await segsOf(e.id)) {
          const m = mine.find((x) => x.segmentId === r.segmentId);
          if (m && Math.abs((m.total ?? -1) - (r.total ?? -2)) > 0.015) { console.error("No se cambia nada: en un mismo segmento las dos tienen NOTAS DISTINTAS, así que no es un duplicado."); process.exit(1); }
        }
      }
    }
    if (!process.argv.includes("--yes")) console.log("\n(Simulación: añade --yes.)");
    else {
      for (const e of entries) {
        const clash = await db.entry.findUnique({ where: { eventId_personId: { eventId: e.eventId, personId: A.id } } });
        if (!clash) { await db.entry.update({ where: { id: e.id }, data: { personId: A.id, partnerId: e.partnerId ?? B.id } }); continue; }
        const have = new Set((await segsOf(clash.id)).map((x) => x.segmentId));
        for (const r of await db.segmentResult.findMany({ where: { entryId: e.id } })) if (!have.has(r.segmentId)) await db.segmentResult.update({ where: { id: r.id }, data: { entryId: clash.id } });
        const data = {};
        for (const f of ["finalRank", "points", "country", "club"]) if (clash[f] == null && e[f] != null) data[f] = e[f];
        if (clash.partnerId == null) data.partnerId = e.partnerId ?? B.id;
        if (Object.keys(data).length) await db.entry.update({ where: { id: clash.id }, data });
        await db.entry.delete({ where: { id: e.id } });
      }
      const left = await db.entry.count({ where: { OR: [{ personId: P.id }, { partnerId: P.id }] } });
      if (!left) { await db.personAlias.deleteMany({ where: { personId: P.id } }); await db.person.delete({ where: { id: P.id } }); console.log("\nHecho. Ficha de pareja borrada."); }
      else console.log(`\nHecho, pero la ficha de pareja conserva ${left} participaciones.`);
    }
    process.exit(0);
  }
  const all = await db.person.findMany();
  const byCountry = new Map();
  for (const p of all) byCountry.set(p.country ?? "?", [...(byCountry.get(p.country ?? "?") || []), p]);
  const pairs = all.filter((p) => SEP.test(p.name) && p.name.split(SEP).every((h) => toks(h).length >= 2));
  console.log(`Fichas con pinta de pareja: ${pairs.length}\n`);
  let fixed = 0, manual = 0;
  for (const P of pairs) {
    const entries = await db.entry.findMany({ where: { personId: P.id }, include: { event: { include: { competition: true } } } });
    if (entries.every((e) => ["Show", "Precision", "Quartets"].includes(e.event.discipline))) continue;
    const halves = P.name.split(SEP).slice(0, 2);
    const pool = [...(byCountry.get(P.country ?? "?") || []), ...(P.country ? [] : all)].filter((x) => x.id !== P.id && !SEP.test(x.name));
    const find = (h) => {
      const t = toks(h);
      const exact = pool.filter((x) => toks(x.name).join(" ") === t.join(" "));
      if (exact.length === 1) return exact[0];
      const part = pool.filter((x) => { const u = toks(x.name); return contains(t, u) || contains(u, t); });
      return part.length === 1 ? part[0] : null;
    };
    const A = find(halves[0]), B = find(halves[1]);
    console.log(`"${P.name}" [${P.country ?? "?"}] id:${P.id} · ${entries.length} participaciones`);
    entries.forEach((e) => console.log(`     ${e.event.competition.name} · ${e.event.name}`));
    console.log(`   -> mitad 1: ${A ? `${A.name} id:${A.id}` : "no encontrada o ambigua"}`);
    console.log(`   -> mitad 2: ${B ? `${B.name} id:${B.id}` : "no encontrada o ambigua"}`);
    if (!A || !B || A.id === B.id) { manual++; console.log("   (a mano)\n"); continue; }
    let clash = false;
    for (const e of entries) if (await db.entry.findUnique({ where: { eventId_personId: { eventId: e.eventId, personId: A.id } } })) clash = true;
    if (clash) { manual++; console.log("   (ya existe una participación de la mitad 1 en esa prueba: a mano)\n"); continue; }
    if (!apply) { console.log("   (se podría arreglar solo)\n"); continue; }
    for (const e of entries) await db.entry.update({ where: { id: e.id }, data: { personId: A.id, partnerId: e.partnerId ?? B.id } });
    const left = await db.entry.count({ where: { OR: [{ personId: P.id }, { partnerId: P.id }] } });
    if (!left) { await db.personAlias.deleteMany({ where: { personId: P.id } }); await db.person.delete({ where: { id: P.id } }); }
    fixed++;
    console.log("   ARREGLADO\n");
  }
  console.log(`${apply ? "Arreglados" : "Arreglables sin ayuda"}: ${apply ? fixed : pairs.length - manual} · a mano: ${manual}`);
  if (!apply) console.log("(Simulación: añade --apply.)");
} finally {
  await db.$disconnect();
}
