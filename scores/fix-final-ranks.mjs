// Calcula la clasificación final de los eventos que no la traen (p. ej. campeonatos nacionales de Portugal,
// donde cada patinador tiene su PDF y no hay hoja de clasificación final).
// Final = suma de los totales de todos los programas (en Portugal cuadra exacto: 23.10+21.47+62.86 = 107.43).
// Solo toca eventos donde NINGUNA participación tiene finalRank. Empates comparten puesto (1,2,2,4).
//   node --env-file=.env.local --import tsx scores/fix-final-ranks.mjs --like "CN "             (simula)
//   node --env-file=.env.local --import tsx scores/fix-final-ranks.mjs --like "CN " --yes       (aplica)
// --mixed: también trata pruebas donde ALGUNAS participaciones ya tienen puesto y otras no (p. ej. nombres que no
//   casaron con la hoja de clasificación). Recalcula todo el orden, pero solo aplica si los puestos que ya existen
//   coinciden con la suma; si discrepan, avisa con ⚠ y no toca esa prueba.
// --partial-last: si alguien no tiene todos los programas (se retiró, no pasó a la final de una semifinal...), en vez de
//   saltarse la prueba se le pone detrás de los que sí los tienen, ordenado por lo que tenga. Úsalo solo cuando esos
//   patinadores realmente quedan por detrás (semifinales, retiradas), no en pruebas donde falte un PDF.
// --except "texto|texto": no toca las pruebas cuyo nombre contenga alguno de esos textos (p. ej. "Solo Dance Men Youth").
// Filtros: --like texto (nombre de la competición), --circuit nombre, --season N.
// Cuidado con los eventos internacionales: allí el final puede ponderar los programas, así que
// filtra por --like/--circuit y no lo uses a ciegas con todo.
import { PrismaClient } from "./generated/client/index.js";

const args = process.argv.slice(2);
const opt = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const yes = args.includes("--yes");
const mixed = args.includes("--mixed");
const partialLast = args.includes("--partial-last");
const except = (opt("--except") || "").split("|").map((x) => x.trim().toLowerCase()).filter(Boolean);
const like = opt("--like"), circuit = opt("--circuit"), season = opt("--season");
const db = new PrismaClient();
try {
  const where = {};
  if (like) where.name = { contains: like, mode: "insensitive" };
  if (circuit) where.circuit = circuit;
  if (season) where.season = String(season);
  const comps = await db.competition.findMany({ where, orderBy: [{ season: "desc" }, { name: "asc" }], select: { id: true, name: true, season: true } });
  let evs = 0, ents = 0, skipped = 0;
  for (const c of comps) {
    const events = await db.event.findMany({
      where: { competitionId: c.id },
      include: { segments: { select: { id: true } }, entries: { include: { results: { select: { total: true } }, person: { select: { name: true } } } } },
    });
    let cEv = 0, cEnt = 0;
    for (const ev of events) {
      if (!ev.entries.length || !ev.segments.length) continue;
      if (except.some((x) => ev.name.toLowerCase().includes(x))) { console.log(`   · ${c.name} · ${ev.name}: excluida (--except)`); continue; }
      const have = ev.entries.filter((e) => e.finalRank != null);
      if (have.length && (!mixed || have.length === ev.entries.length)) continue;
      const nSeg = ev.segments.length;
      const full = ev.entries.filter((e) => e.results.length === nSeg);
      // Si alguien no tiene todos los programas, el orden de los demás depende de él: no se toca la prueba
      // (salvo con --partial-last, que los pone al final).
      const partial = ev.entries.length - full.length;
      if (partial && !partialLast) { skipped++; console.log(`   ⚠ ${c.name} · ${ev.name}: ${partial}/${ev.entries.length} sin todos los programas; se deja como está`); continue; }
      if (partial) console.log(`   ↳ ${c.name} · ${ev.name}: ${partial} sin todos los programas, van al final (${ev.entries.filter((e) => e.results.length < nSeg).map((e) => e.person.name).join(", ")})`);
      const scored = ev.entries.map((e) => ({ e, n: e.results.length, pts: Math.round(e.results.reduce((s, r) => s + r.total, 0) * 100) / 100 }))
        .sort((a, b) => (b.n - a.n) || (b.pts - a.pts));
      let rank = 0, prev = null;
      scored.forEach((x, i) => { const k = `${x.n}|${x.pts}`; if (k !== prev) { rank = i + 1; prev = k; } x.rank = rank; });
      if (have.length) {
        const bad = scored.filter((x) => x.e.finalRank != null && x.e.finalRank !== x.rank);
        if (bad.length) { console.log(`   ⚠ ${c.name} · ${ev.name}: la suma no coincide con ${bad.length} puestos ya guardados (p. ej. ${bad[0].e.person.name}: ${bad[0].e.finalRank} vs ${bad[0].rank}); no se toca`); skipped++; continue; }
      }
      const todo = scored.filter((x) => x.e.finalRank == null);
      if (yes) for (const x of todo) await db.entry.update({ where: { id: x.e.id }, data: { finalRank: x.rank, points: x.pts } });
      cEv++; cEnt += todo.length;
    }
    if (cEv) console.log(`${c.season} ${c.name}: ${cEv} pruebas, ${cEnt} patinadores`);
    evs += cEv; ents += cEnt;
  }
  console.log(`\n${evs} pruebas, ${ents} participaciones${yes ? " actualizadas" : " (simulación: añade --yes para aplicar)"}${skipped ? `; ${skipped} pruebas sin nadie con todos los programas` : ""}`);
} finally { await db.$disconnect(); }
