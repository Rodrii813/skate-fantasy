// Estadísticas para el recap del año ("Wrapped") de Rollart Scores. Solo LEE la base de datos.
//   node --import tsx scores/recap.mjs                 (año 2026)
//   node --import tsx scores/recap.mjs --year 2026 --min 4 --cats "Seniores,Juniores"
// Opciones:
//   --year  temporada (por defecto 2026)
//   --min   mínimo de participantes para que una prueba cuente en medallas, victorias y finales ajustadas (por defecto 4)
//   --circuits circuitos a contar (por defecto "World Skate"; "todos" = sin filtro; separados por comas)
//   --cats  categorías para los récords y rankings de patinadores (por defecto "Seniores,Juniores"; "todas" = sin filtro)
// Escribe también scores/recap-<año>.json con todos los datos para diseñar las diapositivas.
import fs from "node:fs";
import { fileURLToPath } from "node:url";

const TEAM = new Set(["Show", "Precision", "Quartets"]);
const r2 = (n) => Math.round(n * 100) / 100;
const top = (arr, n, key, dir = -1) => [...arr].sort((a, b) => dir * (key(a) - key(b))).slice(0, n);

export function computeRecap(allEntries, opt = {}) {
  const circ = opt.circuits ? new Set(opt.circuits.map((c) => c.toLowerCase())) : null; // null = todos los circuitos
  const entries = circ ? allEntries.filter((e) => circ.has((e.event.competition.circuit || "otras").toLowerCase())) : allEntries;
  const min = opt.min ?? 4;
  const cats = opt.cats ? new Set(opt.cats.map((c) => c.toLowerCase())) : null; // null = todas
  const inCats = (e) => !cats || cats.has((e.event.category || "").toLowerCase());
  const label = (e) => (e.partner ? `${e.person.name} / ${e.partner.name}` : e.person.name);
  const country = (e) => e.country || e.person.country || null;
  const when = (e) => (e.event.competition.startDate ? new Date(e.event.competition.startDate).getTime() : 0);

  // Tamaño de cada prueba (nº de participaciones).
  const size = new Map();
  for (const e of entries) size.set(e.eventId, (size.get(e.eventId) || 0) + 1);
  const real = (e) => size.get(e.eventId) >= min; // prueba con suficientes participantes

  // --- Números del año ---
  const comps = new Map();
  for (const e of entries) {
    const c = e.event.competition;
    const o = comps.get(c.id) || { name: c.name, circuit: c.circuit, startDate: c.startDate, events: new Set(), entries: 0 };
    o.events.add(e.eventId); o.entries++; comps.set(c.id, o);
  }
  const skaters = new Set(), teams = new Set();
  let segResults = 0;
  for (const e of entries) {
    if (TEAM.has(e.event.discipline)) teams.add(e.personId);
    else { skaters.add(e.personId); if (e.partnerId) skaters.add(e.partnerId); }
    segResults += e.results.length;
  }
  const events = new Set(entries.map((e) => e.eventId));
  const numbers = { competiciones: comps.size, pruebas: events.size, participaciones: entries.length, patinadores: skaters.size, equipos: teams.size, resultadosPorPrograma: segResults };

  const competiciones = [...comps.values()]
    .map((c) => ({ nombre: c.name, circuito: c.circuit || "Otras", fecha: c.startDate ? new Date(c.startDate).toISOString().slice(0, 10) : null, pruebas: c.events.size, participaciones: c.entries }))
    .sort((a, b) => (a.fecha || "").localeCompare(b.fecha || ""));
  const porCircuito = {};
  for (const c of competiciones) porCircuito[c.circuito] = (porCircuito[c.circuito] || 0) + 1;

  // --- Medallero por países (cuenta TODAS las pruebas, sin mínimo de participantes) ---
  // "internacional" solo cuenta circuitos World Skate / Europa / Internacional: los campeonatos nacionales
  // (Italia, España, Portugal) inflan a sus propios países. "total" cuenta todo lo importado.
  const INTL = new Set(["world skate", "europa", "internacional"]);
  let sinPais = 0;
  const medalTable = (filter) => {
    const medal = new Map();
    for (const e of entries) {
      if (!(e.finalRank >= 1 && e.finalRank <= 3) || !filter(e)) continue; // medallas: sin mínimo de participantes
      const c = country(e);
      if (!c) { sinPais++; continue; }
      const m = medal.get(c) || { pais: c, oro: 0, plata: 0, bronce: 0 };
      m[["", "oro", "plata", "bronce"][e.finalRank]]++;
      medal.set(c, m);
    }
    return [...medal.values()].map((m) => ({ ...m, total: m.oro + m.plata + m.bronce }))
      .sort((a, b) => b.oro - a.oro || b.plata - a.plata || b.bronce - a.bronce);
  };
  const medallero = medalTable(() => true);
  const medalleroInternacional = medalTable((e) => INTL.has((e.event.competition.circuit || "").toLowerCase()) && inCats(e) && !TEAM.has(e.event.discipline));

  // --- Por patinador (categorías elegidas, sin equipos) ---
  const per = new Map();
  for (const e of entries) {
    if (TEAM.has(e.event.discipline) || !inCats(e)) continue;
    for (const p of [e.person, e.partner]) {
      if (!p) continue;
      const o = per.get(p.id) || { nombre: p.name, pais: p.country, items: [] };
      o.items.push(e); per.set(p.id, o);
    }
  }
  const people = [...per.values()].map((o) => {
    const items = [...o.items].sort((a, b) => when(a) - when(b));
    const eligible = items.filter(real);
    const oros = eligible.filter((e) => e.finalRank === 1).length;
    const podios = eligible.filter((e) => e.finalRank >= 1 && e.finalRank <= 3).length;
    let racha = 0, cur = 0;
    for (const e of eligible) { if (e.finalRank === 1) { cur++; racha = Math.max(racha, cur); } else cur = 0; }
    // Mejora: misma disciplina y categoría, primera y última puntuación del año (≥3 pruebas).
    let mejora = null;
    const g = new Map();
    for (const e of items) if (e.points != null) { const k = e.event.discipline + "|" + e.event.category + "|" + (e.event.gender || ""); (g.get(k) || g.set(k, []).get(k)).push(e); }
    for (const [k, arr] of g) {
      if (arr.length < 3) continue;
      const d = r2(arr[arr.length - 1].points - arr[0].points);
      if (!mejora || d > mejora.delta) mejora = { delta: d, desde: arr[0].points, hasta: arr[arr.length - 1].points, prueba: k.replace(/\|/g, " · "), pruebas: arr.length };
    }
    const pruebasDistintas = new Set(items.map((e) => e.eventId)).size;
    const competiciones = new Set(items.map((e) => e.event.competitionId)).size;
    return { nombre: o.nombre, pais: o.pais, pruebas: pruebasDistintas, competiciones, oros, podios, racha, mejora };
  });
  const masCompiten = top(people, 10, (p) => p.competiciones).map(({ nombre, pais, competiciones, pruebas }) => ({ nombre, pais, competiciones, pruebas }));
  const masOros = top(people.filter((p) => p.oros > 0), 10, (p) => p.oros * 1000 + p.podios).map(({ nombre, pais, oros, podios }) => ({ nombre, pais, oros, podios }));
  const mejoresRachas = top(people.filter((p) => p.racha >= 2), 10, (p) => p.racha).map(({ nombre, pais, racha }) => ({ nombre, pais, victoriasSeguidas: racha }));
  const mayoresMejoras = top(people.filter((p) => p.mejora), 10, (p) => p.mejora.delta).map((p) => ({ nombre: p.nombre, pais: p.pais, ...p.mejora }));

  // --- Récords de puntuación por disciplina (segmentos), categorías elegidas ---
  const rec = new Map();
  for (const e of entries) {
    if (!inCats(e) || TEAM.has(e.event.discipline)) continue;
    for (const r of e.results) {
      const k = e.event.discipline || "?";
      const o = rec.get(k) || { total: [], tes: [], pcs: [] };
      const base = { nombre: label(e), pais: country(e), prueba: e.event.name, competicion: e.event.competition.name, programa: r.segment.name };
      o.total.push({ ...base, valor: r.total }); o.tes.push({ ...base, valor: r.tes }); o.pcs.push({ ...base, valor: r.pcs });
      rec.set(k, o);
    }
  }
  const records = {};
  for (const [k, o] of rec) records[k] = { total: top(o.total, 3, (x) => x.valor), tes: top(o.tes, 1, (x) => x.valor), pcs: top(o.pcs, 1, (x) => x.valor) };

  // --- Totales de prueba más altos (suma de programas), categorías elegidas ---
  const totales = entries.filter((e) => inCats(e) && !TEAM.has(e.event.discipline) && e.points != null && e.finalRank === 1 && real(e))
    .map((e) => ({ nombre: label(e), pais: country(e), prueba: e.event.name, competicion: e.event.competition.name, total: e.points }));
  const totalesMasAltos = top(totales, 10, (x) => x.total);

  // --- Finales más ajustadas ---
  const byEvent = new Map();
  for (const e of entries) if (e.points != null && (e.finalRank === 1 || e.finalRank === 2)) { (byEvent.get(e.eventId) || byEvent.set(e.eventId, []).get(e.eventId)).push(e); }
  const ajustadas = [];
  for (const arr of byEvent.values()) {
    const a = arr.find((e) => e.finalRank === 1), b = arr.find((e) => e.finalRank === 2);
    if (!a || !b || !real(a) || !inCats(a) || TEAM.has(a.event.discipline)) continue;
    ajustadas.push({ prueba: a.event.name, competicion: a.event.competition.name, primero: label(a), segundo: label(b), diferencia: r2(a.points - b.points) });
  }
  const finalesAjustadas = top(ajustadas.filter((x) => x.diferencia > 0), 5, (x) => x.diferencia, 1);


  // --- Récords del RESULTADO TOTAL de la prueba (suma de programas), por modalidad y sexo ---
  const rt = new Map();
  for (const e of entries) {
    if (!inCats(e) || TEAM.has(e.event.discipline) || e.points == null) continue;
    const k = e.event.discipline + (e.event.gender ? " " + e.event.gender : "");
    (rt.get(k) || rt.set(k, []).get(k)).push({ nombre: label(e), personId: e.personId, pais: country(e), competicion: e.event.competition.name, prueba: e.event.name, valor: e.points });
  }
  const recordsTotal = {};
  for (const [k, arr] of rt) {
    const best = new Map();
    for (const x of arr) { const b = best.get(x.personId); if (!b || x.valor > b.valor) best.set(x.personId, x); }
    recordsTotal[k] = top([...best.values()], 3, (x) => x.valor);
  }

  // --- Equipos (Show / Precision / Quartets): ganadores y mejores puntuaciones ---
  const teamRows = entries.filter((e) => TEAM.has(e.event.discipline)).map((e) => {
    const pts = e.points ?? (e.results.length ? r2(e.results.reduce((a, r) => a + r.total, 0)) : null);
    return { disciplina: e.event.discipline, equipo: e.person.name, pais: country(e), club: e.club || null, competicion: e.event.competition.name, prueba: e.event.name, puesto: e.finalRank, puntos: pts, participantes: size.get(e.eventId) };
  });
  const equipos = {};
  for (const d of new Set(teamRows.map((x) => x.disciplina))) {
    const rows = teamRows.filter((x) => x.disciplina === d);
    equipos[d] = {
      // Campeón de cada prueba: el puesto 1 del acta o, si no lo trae, la mayor puntuación de la prueba.
      campeones: [...new Set(rows.map((x) => x.competicion + "|" + x.prueba))].map((k) => {
        const g = rows.filter((x) => x.competicion + "|" + x.prueba === k);
        return g.find((x) => x.puesto === 1) || top(g.filter((x) => x.puntos != null), 1, (x) => x.puntos)[0];
      }).filter(Boolean).sort((a, b) => a.competicion.localeCompare(b.competicion) || a.prueba.localeCompare(b.prueba)),
      mejoresPuntuaciones: top(rows.filter((x) => x.puntos != null), 5, (x) => x.puntos),
    };
  }

  return { year: opt.year, parametros: { minParticipantes: min, categorias: opt.cats || "todas", circuitos: opt.circuits || "todos" }, numbers, porCircuito, competiciones, medallero, medalleroInternacional, medallasSinPais: sinPais, masCompiten, masOros, mejoresRachas, mayoresMejoras, records, totalesMasAltos, finalesAjustadas, recordsTotal, equipos };
}

function show(title, rows) {
  console.log(`\n=== ${title} ===`);
  if (!rows || !rows.length) return console.log("  (sin datos)");
  for (const r of rows) console.log("  " + (typeof r === "string" ? r : JSON.stringify(r)));
}

async function main() {
  const arg = (n, d) => { const i = process.argv.indexOf("--" + n); return i > 0 ? process.argv[i + 1] : d; };
  const year = String(arg("year", "2026"));
  const min = Number(arg("min", 4));
  const catsArg = arg("cats", "Seniores,Juniores");
  const circArg = arg("circuits", "World Skate");
  const circuits = /^todos?$/i.test(circArg) ? null : circArg.split(",").map((s) => s.trim()).filter(Boolean);
  const cats = /^todas?$/i.test(catsArg) ? null : catsArg.split(",").map((s) => s.trim()).filter(Boolean);
  const { PrismaClient } = await import("./generated/client/index.js");
  const db = new PrismaClient();
  try {
    const entries = await db.entry.findMany({
      where: { event: { competition: { season: year } } },
      select: {
        id: true, eventId: true, personId: true, partnerId: true, country: true, finalRank: true, points: true,
        person: { select: { id: true, name: true, country: true } },
        partner: { select: { id: true, name: true, country: true } },
        event: { select: { name: true, discipline: true, category: true, gender: true, competitionId: true, competition: { select: { id: true, name: true, circuit: true, startDate: true } } } },
        results: { select: { rank: true, tes: true, pcs: true, ded: true, total: true, segment: { select: { name: true } } } },
      },
    });
    const R = computeRecap(entries, { year, min, cats, circuits });
    console.log(`Recap ${year} · pruebas con ≥${min} participantes para medallas/victorias · categorías: ${cats ? cats.join(", ") : "todas"} · circuitos: ${circuits ? circuits.join(", ") : "todos"}`);
    console.log("\n=== Números del año ===\n  " + JSON.stringify(R.numbers));
    show("Competiciones por circuito", Object.entries(R.porCircuito).map(([k, v]) => `${k}: ${v}`));
    show("Medallero INTERNACIONAL (World Skate, Europa, Internacional · Senior/Junior)", R.medalleroInternacional.slice(0, 10));
    show("Medallero de todo lo importado (incluye campeonatos nacionales)", R.medallero.slice(0, 10));
    if (R.medallasSinPais) console.log(`  (medallas sin país asignado: ${R.medallasSinPais})`);
    show("Más competiciones disputadas", R.masCompiten);
    show("Más oros", R.masOros);
    show("Rachas de victorias", R.mejoresRachas);
    show("Mayor mejora de puntuación (primera → última del año)", R.mayoresMejoras);
    show("Totales de prueba más altos (ganadores)", R.totalesMasAltos);
    show("Finales más ajustadas", R.finalesAjustadas);
    for (const [k, v] of Object.entries(R.records)) {
      console.log(`\n=== Récords · ${k} ===`);
      for (const x of v.total) console.log(`  total ${x.valor} · ${x.nombre} (${x.pais || "?"}) · ${x.competicion} · ${x.prueba} · ${x.programa}`);
      if (v.tes[0]) console.log(`  TES máx ${v.tes[0].valor} · ${v.tes[0].nombre} · ${v.tes[0].competicion}`);
      if (v.pcs[0]) console.log(`  PCS máx ${v.pcs[0].valor} · ${v.pcs[0].nombre} · ${v.pcs[0].competicion}`);
    }
    for (const [k, v] of Object.entries(R.recordsTotal)) show(`Récord de resultado total · ${k}`, v.map((x) => `${x.valor} · ${x.nombre} (${x.pais || "?"}) · ${x.competicion} · ${x.prueba}`));
    for (const [d, v] of Object.entries(R.equipos)) {
      show(`Equipos · ${d} · campeones`, v.campeones.map((x) => `${x.prueba} · ${x.equipo} (${x.pais || "?"}) · ${x.puntos ?? "-"} · ${x.competicion}`));
      show(`Equipos · ${d} · mejores puntuaciones`, v.mejoresPuntuaciones.map((x) => `${x.puntos} · ${x.equipo} (${x.pais || "?"}) · ${x.prueba} · ${x.competicion}`));
    }
    const out = fileURLToPath(new URL(`./recap-${year}.json`, import.meta.url));
    fs.writeFileSync(out, JSON.stringify(R, null, 2));
    console.log(`\nGuardado en ${out}`);
    console.log("\nCompeticiones incluidas (para pedir ayuda con las que faltan):");
    for (const c of R.competiciones) console.log(`  ${c.fecha || "sin fecha"} · ${c.nombre} (${c.circuito}) · ${c.pruebas} pruebas`);
  } finally {
    await db.$disconnect();
  }
}

if (process.argv[1]?.endsWith("recap.mjs")) await main();
