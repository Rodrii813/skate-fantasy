// Auditoria de puestos (solo lectura). Recorre toda la base de datos (o filtra) y avisa de:
//  [R] programa donde TODOS los participantes tienen el mismo puesto (p. ej. todos "1º": un PDF por patinador)
//  [F] eventos con participantes pero SIN puesto final
//  [S] puesto final que no cuadra con el orden por suma de programas (solo en "Campeonato Nacional", donde el final es la suma)
//  [P] participaciones que no tienen todos los programas del evento
//   node --import tsx scores/find-bad-ranks.mjs                    (todo)
//   node --import tsx scores/find-bad-ranks.mjs --season 2026      (una temporada)
//   node --import tsx scores/find-bad-ranks.mjs --like "Nacional"  (competiciones cuyo nombre contenga el texto)
import { PrismaClient } from "./generated/client/index.js";

const args = process.argv.slice(2);
const opt = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const season = opt("--season"), like = opt("--like");
const r2 = (x) => Math.round(x * 100) / 100;
const db = new PrismaClient();
try {
  const where = {};
  if (season) where.season = String(season);
  if (like) where.name = { contains: like, mode: "insensitive" };
  const comps = await db.competition.findMany({ where, orderBy: [{ season: "desc" }, { name: "asc" }], select: { id: true, name: true, season: true } });
  const counts = { R: 0, F: 0, S: 0, P: 0 };
  for (const c of comps) {
    const events = await db.event.findMany({
      where: { competitionId: c.id },
      include: { segments: true, entries: { include: { person: { select: { name: true } }, results: { select: { segmentId: true, rank: true, total: true } } } } },
      orderBy: { name: "asc" },
    });
    const lines = [];
    for (const ev of events) {
      const n = ev.entries.length;
      if (!n || !ev.segments.length) continue;
      const nSeg = ev.segments.length;
      // [R]
      if (n > 1) for (const seg of ev.segments) {
        const ranks = ev.entries.map((e) => e.results.find((r) => r.segmentId === seg.id)?.rank).filter((x) => x != null);
        if (ranks.length === n && new Set(ranks).size === 1) { lines.push(`   [R] ${ev.name} · ${seg.name}: los ${n} tienen el puesto ${ranks[0]}`); counts.R++; }
      }
      // [F]
      if (ev.entries.every((e) => e.finalRank == null)) { lines.push(`   [F] ${ev.name}: ${n} participantes sin puesto final`); counts.F++; }
      // [P]
      const inc = ev.entries.filter((e) => e.results.length < nSeg);
      if (inc.length) { lines.push(`   [P] ${ev.name}: ${inc.length}/${n} sin todos los programas (${nSeg}); p. ej. ${inc[0].person.name}`); counts.P++; }
      // [S]
      if (/campeonato nacional/i.test(c.name) && !inc.length && ev.entries.every((e) => e.finalRank != null)) {
        const s = ev.entries.map((e) => ({ e, pts: r2(e.results.reduce((a, r) => a + r.total, 0)) })).sort((a, b) => b.pts - a.pts);
        let rank = 0, prev = null;
        s.forEach((x, i) => { if (x.pts !== prev) { rank = i + 1; prev = x.pts; } x.rank = rank; });
        const bad = s.filter((x) => x.e.finalRank !== x.rank);
        if (bad.length) { lines.push(`   [S] ${ev.name}: ${bad.length} puestos finales no cuadran con la suma; p. ej. ${bad[0].e.person.name}: guardado ${bad[0].e.finalRank}, suma ${bad[0].rank}`); counts.S++; }
      }
    }
    if (lines.length) { console.log(`${c.season} ${c.name}`); for (const l of lines) console.log(l); console.log(""); }
  }
  console.log(`Competiciones revisadas: ${comps.length}. Avisos: [R] ${counts.R} · [F] ${counts.F} · [S] ${counts.S} · [P] ${counts.P}`);
} finally {
  await db.$disconnect();
}
