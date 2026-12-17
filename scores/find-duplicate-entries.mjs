// Busca patinadores que aparecen DOS VECES en la misma prueba con grafías distintas del nombre
// (p. ej. "AFONSO DIAS" y "AFONSO DE OLIVEIRA GOMES PINTO DIAS" con la misma nota en el mismo segmento).
// Solo se considera duplicado si: misma prueba, mismo país, nombre compatible (uno contiene al otro)
// y la MISMA nota total en al menos un segmento. Con eso es la misma persona casi seguro.
//   node --import tsx scores/find-duplicate-entries.mjs            (solo lista, no cambia nada)
//   node --import tsx scores/find-duplicate-entries.mjs --apply    (borra la participación repetida y une las fichas)
// Después: revalidar la caché de Scores.
import { PrismaClient } from "./generated/client/index.js";

const apply = process.argv.includes("--apply");
const norm = (v) => v.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim().toLowerCase();
const STOP = new Set(["de", "da", "do", "dos", "das", "e", "del", "la"]);
const toks = (n) => norm(n).replace(/[^a-z ]/g, " ").split(" ").filter((t) => t && !STOP.has(t));

function sameName(a, b) {
  const A = toks(a), B = toks(b);
  if (A.length < 2 || B.length < 2) return false;
  const [s, l] = A.length <= B.length ? [A, B] : [B, A];
  const L = new Set(l);
  if (s.every((t) => L.has(t))) return true;
  return A[0] === B[0] && A[A.length - 1] === B[B.length - 1];
}

const db = new PrismaClient();
try {
  const entries = await db.entry.findMany({
    include: { person: true, event: { include: { competition: true } }, results: { include: { segment: true } } },
  });
  const byEvent = new Map();
  for (const e of entries) {
    if (!byEvent.has(e.eventId)) byEvent.set(e.eventId, []);
    byEvent.get(e.eventId).push(e);
  }

  const pairs = [];
  for (const list of byEvent.values()) {
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i], b = list[j];
        if (a.personId === b.personId) continue;
        if (!a.person.country || a.person.country !== b.person.country) continue;
        if (/\s[-\/&]\s/.test(a.person.name) || /\s[-\/&]\s/.test(b.person.name)) continue; // parejas: no tocar
        if (!sameName(a.person.name, b.person.name)) continue;
        const same = a.results.some((ra) => b.results.some((rb) => rb.segmentId === ra.segmentId && Math.abs((ra.total ?? -1) - (rb.total ?? -2)) < 0.015));
        if (!same) continue;
        // Se queda con la ficha de nombre más largo (más completo); si empatan, la que tiene más resultados.
        const la = a.person.name.split(/\s+/).length, lb = b.person.name.split(/\s+/).length;
        const keepA = la > lb || (la === lb && a.results.length >= b.results.length);
        pairs.push(keepA ? { keep: a, dup: b } : { keep: b, dup: a });
      }
    }
  }

  console.log(`Participaciones repetidas encontradas: ${pairs.length}\n`);
  const perComp = new Map();
  for (const { keep, dup } of pairs) {
    const c = `${keep.event.competition.name}`;
    perComp.set(c, (perComp.get(c) ?? 0) + 1);
    console.log(`${c} · ${keep.event.name}\n    queda: ${keep.person.name} [${keep.person.country}] final ${keep.finalRank ?? "-"}\n    sobra: ${dup.person.name} final ${dup.finalRank ?? "-"}`);
  }
  console.log("\nPor competición:");
  for (const [c, n] of [...perComp].sort((x, y) => y[1] - x[1])) console.log(`  ${String(n).padStart(3)}  ${c}`);

  if (!apply) {
    console.log("\n(Simulación: no se ha cambiado nada. Añade --apply para limpiar.)");
  } else {
    const redirect = new Map();
    const resolve = (id) => { while (redirect.has(id)) id = redirect.get(id); return id; };
    const gone = new Set();
    let removed = 0;

    // 1) Quitar la participación repetida (pasando antes lo que solo tenga ella).
    for (const { keep, dup } of pairs) {
      if (gone.has(dup.id) || gone.has(keep.id)) continue;
      const have = new Set(keep.results.map((r) => r.segmentId));
      for (const r of dup.results) if (!have.has(r.segmentId)) await db.segmentResult.update({ where: { id: r.id }, data: { entryId: keep.id } });
      const data = {};
      for (const f of ["finalRank", "points", "partnerId", "country", "club"]) if (keep[f] == null && dup[f] != null) data[f] = dup[f];
      if (Object.keys(data).length) await db.entry.update({ where: { id: keep.id }, data });
      await db.entry.delete({ where: { id: dup.id } });
      gone.add(dup.id);
      removed++;
    }
    console.log(`\nParticipaciones repetidas borradas: ${removed}`);

    // 2) Unir las fichas de persona.
    const mergePerson = async (keepId, dropId) => {
      keepId = resolve(keepId); dropId = resolve(dropId);
      if (keepId === dropId) return;
      const keep = await db.person.findUnique({ where: { id: keepId } });
      const drop = await db.person.findUnique({ where: { id: dropId } });
      if (!keep || !drop) return;
      const own = await db.entry.findMany({ where: { personId: drop.id } });
      const keepEntries = await db.entry.findMany({ where: { personId: keep.id } });
      const keepByEvent = new Map(keepEntries.map((e) => [e.eventId, e]));
      const segsOf = async (entryId) => (await db.segmentResult.findMany({ where: { entryId }, select: { segmentId: true } })).map((r) => r.segmentId);
      for (const e of own) {
        const t = keepByEvent.get(e.eventId);
        if (!t) continue;
        const a = new Set(await segsOf(t.id));
        if ((await segsOf(e.id)).some((x) => a.has(x))) { console.log(`  ⚠ No se unen ${keep.name} y ${drop.name}: siguen coincidiendo en un segmento.`); return; }
      }
      for (const e of own) {
        const t = keepByEvent.get(e.eventId);
        if (!t) { await db.entry.update({ where: { id: e.id }, data: { personId: keep.id } }); continue; }
        for (const r of await db.segmentResult.findMany({ where: { entryId: e.id } })) await db.segmentResult.update({ where: { id: r.id }, data: { entryId: t.id } });
        const data = {};
        for (const f of ["finalRank", "points", "partnerId", "country", "club"]) if (t[f] == null && e[f] != null) data[f] = e[f];
        if (Object.keys(data).length) await db.entry.update({ where: { id: t.id }, data });
        await db.entry.delete({ where: { id: e.id } });
      }
      await db.entry.updateMany({ where: { partnerId: drop.id }, data: { partnerId: keep.id } });
      await db.personAlias.updateMany({ where: { personId: drop.id }, data: { personId: keep.id } });
      if (drop.normName !== keep.normName) await db.personAlias.upsert({ where: { alias: drop.normName }, create: { personId: keep.id, alias: drop.normName }, update: { personId: keep.id } });
      const left = await db.entry.count({ where: { OR: [{ personId: drop.id }, { partnerId: drop.id }] } });
      if (!left) { await db.person.delete({ where: { id: drop.id } }); redirect.set(drop.id, keep.id); }
      if (drop.name.split(/\s+/).length > keep.name.split(/\s+/).length) await db.person.update({ where: { id: keep.id }, data: { name: drop.name } });
      console.log(`  Unidos: ${drop.name} -> ${keep.name}`);
    };
    const seen = new Set();
    for (const { keep, dup } of pairs) {
      const k = keep.personId + ">" + dup.personId;
      if (seen.has(k)) continue;
      seen.add(k);
      await mergePerson(keep.personId, dup.personId);
    }
    console.log("\nListo. Revalida la caché de Scores.");
  }
} finally {
  await db.$disconnect();
}
