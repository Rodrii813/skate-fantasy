// Recalcula los puestos de UN evento concreto a partir de las notas (para nacionales con un PDF por patinador).
//  - Puesto de cada programa: orden por total del programa, solo en programas donde TODOS los puestos son iguales
//    (p. ej. todos "1º" porque cada PDF traia un solo patinador). Empates comparten puesto.
//  - Clasificacion final: suma de los totales de todos los programas (solo si todos tienen todos los programas).
//   node --import tsx scores/rerank-event.mjs "Campeonato Nacional 2026 - Solo Dance" "Solo Dance Men Juniores"          (simula)
//   node --import tsx scores/rerank-event.mjs "Campeonato Nacional 2026 - Solo Dance" "Solo Dance Men Juniores" --yes    (aplica)
import { PrismaClient } from "./generated/client/index.js";

const args = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const yes = process.argv.includes("--yes");
const [compName, evName] = args;
if (!compName || !evName) { console.error('Uso: rerank-event.mjs "Competicion" "Evento" [--yes]'); process.exit(1); }
const r2 = (x) => Math.round(x * 100) / 100;
const rankBy = (items, key) => {
  const s = [...items].sort((a, b) => key(b) - key(a));
  let rank = 0, prev = null;
  s.forEach((x, i) => { const k = r2(key(x)); if (k !== prev) { rank = i + 1; prev = k; } x.__rank = rank; });
};
const db = new PrismaClient();
try {
  const comp = await db.competition.findFirst({ where: { name: compName } });
  if (!comp) { console.error(`No existe la competicion "${compName}"`); process.exit(1); }
  const ev = await db.event.findFirst({
    where: { competitionId: comp.id, name: evName },
    include: { segments: true, entries: { include: { person: { select: { name: true } }, results: true } } },
  });
  if (!ev) { console.error(`No existe el evento "${evName}" en esa competicion`); process.exit(1); }
  const nSeg = ev.segments.length;
  const incompletos = ev.entries.filter((e) => e.results.length !== nSeg);
  if (incompletos.length) {
    console.log(`Hay ${incompletos.length} participaciones sin todos los programas; no se recalcula:`);
    for (const e of incompletos) console.log(`   ${e.person.name}: ${e.results.length}/${nSeg}`);
    process.exit(1);
  }
  console.log(`${comp.name} · ${ev.name} · ${ev.entries.length} participaciones · programas: ${ev.segments.map((s) => s.name).join(", ")}\n`);

  const segUpdates = [];
  for (const seg of ev.segments) {
    const rows = ev.entries.map((e) => ({ e, r: e.results.find((x) => x.segmentId === seg.id) })).filter((x) => x.r);
    const ranks = new Set(rows.map((x) => x.r.rank));
    if (ranks.size === 1 && rows.length > 1) {
      rankBy(rows, (x) => x.r.total);
      for (const x of rows) segUpdates.push({ id: x.r.id, rank: x.__rank, name: x.e.person.name, seg: seg.name, old: x.r.rank });
      console.log(`Programa "${seg.name}": todos tenian el mismo puesto (${[...ranks][0]}); se recalcula por nota.`);
    } else console.log(`Programa "${seg.name}": ya tiene puestos distintos; se deja.`);
  }

  const fin = ev.entries.map((e) => ({ e, pts: r2(e.results.reduce((s, r) => s + r.total, 0)) }));
  rankBy(fin, (x) => x.pts);
  fin.sort((a, b) => a.__rank - b.__rank);
  console.log("\nClasificacion final (suma de programas):");
  for (const x of fin) console.log(`   ${String(x.e.finalRank ?? "-").padStart(2)} -> ${String(x.__rank).padStart(2)} · ${x.e.person.name} · ${x.pts}`);

  if (yes) {
    for (const u of segUpdates) await db.segmentResult.update({ where: { id: u.id }, data: { rank: u.rank } });
    for (const x of fin) await db.entry.update({ where: { id: x.e.id }, data: { finalRank: x.__rank, points: x.pts } });
    console.log(`\nAplicado: ${segUpdates.length} puestos de programa y ${fin.length} finales.`);
  } else console.log("\nSimulacion: no se ha cambiado nada. Añade --yes para aplicar.");
} finally {
  await db.$disconnect();
}
