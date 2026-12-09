// Importa actas PDF (resultados detallados de RollArt) a la base de datos de
// Rollart Scores. Por defecto SOLO LEE y enseña lo que haría (dry-run); con
// --apply escribe en la base de datos (SCORES_DATABASE_URL).
//
//   node --import tsx scores/import-pdf.mjs acta1.pdf acta2.pdf \
//        --competition "Campeonato de Europa 2026" --season 2026
//   node --env-file=.env.scores --import tsx scores/import-pdf.mjs acta.pdf \
//        --competition "Campeonato de Europa 2026" --season 2026 --apply
import fs from "node:fs";
import path from "node:path";
import { deriveEventInfo, segmentOrder, nameKey, splitTeam } from "./pdfMeta.mjs";
import { readAny, ctx } from "./readActa.mjs";
import { resolvePerson } from "./personMatch.mjs";
import { normalizeName } from "../src/lib/normalizeName.ts";

const argv = process.argv.slice(2);
const inputs = [];
const opt = {};
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (a === "--apply") opt.apply = true;
  else if (a.startsWith("--")) opt[a.slice(2)] = argv[++i];
  else inputs.push(a.replace(/["\\\s]+$/, ""));
}
ctx.country = opt.country || null;
// --country none: solo para los jueces (sin país en el acta). NO es un país de campeonato: el resto del
// importador (países de patinadores, clubes, fichas) debe verlo como "sin --country".
if (opt.country === "none") delete opt.country;
if (!inputs.length) {
  console.error('Uso: import-pdf.mjs <carpeta-o-pdfs...> [--competition "Nombre"] [--season 2026] [--circuit "España"] [--apply]');
  console.error("Si pasas UNA carpeta, su nombre se usa como nombre de la competición.");
  process.exit(1);
}

// Cadena de conexión: variable de entorno o, si no, scores/.env (SCORES_DATABASE_URL=...)
if (!process.env.SCORES_DATABASE_URL) {
  try {
    const envFile = fs.readFileSync(new URL("./.env", import.meta.url), "utf8");
    for (const line of envFile.split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Z_]+)\s*=\s*"?([^"\r\n]*)"?\s*$/);
      if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
    }
  } catch {}
}

// Carpetas -> sus PDFs, también los que estén dentro de subcarpetas (orden alfabético).
function findPdfs(dir) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...findPdfs(full));
    else if (/\.pdf$/i.test(e.name)) out.push(full);
  }
  return out;
}
const files = [];
for (const input of inputs) {
  if (fs.existsSync(input) && fs.statSync(input).isDirectory()) {
    if (!opt.competition && inputs.length === 1) opt.competition = path.basename(path.resolve(input));
    files.push(...findPdfs(input));
  } else files.push(input);
}
if (!files.length) {
  console.error("No he encontrado ningún PDF.");
  process.exit(1);
}
if (!opt.competition) {
  console.error('Falta el nombre de la competición: pasa una carpeta o usa --competition "Nombre".');
  process.exit(1);
}

// Clasificaciones finales sueltas: se buscan las participaciones YA importadas de esa prueba (por nombre) y se les
// pone el puesto y los puntos finales. No crea personas ni pruebas. Orden: primero las actas con menos
// programas, luego las más completas y, a igualdad, la REVISED (la definitiva).
// Puesto en un programa sin acta detallada (p. ej. el corto no publicado). Columnas del FINAL: "SP/FP/LP" (patinaje),
// "SD/FD" (danza) o, si el PDF no las nombra, S1 (1.er programa) y S2 (2.º).
const isDanceDisc = (d) => /Dance/i.test(d || "");
function segCodeName(code, disc) {
  if (code === "SP" || code === "S1") return isDanceDisc(disc) ? "Style Dance" : "Short Program";
  if (code === "SD") return "Style Dance";
  if (code === "FD") return "Free Dance";
  if (code === "FP" || code === "LP" || code === "S2") return isDanceDisc(disc) ? "Free Dance" : "Free Program";
  return null;
}
const SEG_RE = { "Short Program": /short/i, "Style Dance": /style/i, "Free Program": /free|long/i, "Free Dance": /free/i };
// rows: [{ entry, segRanks, points }]. Solo guarda los programas que NO tienen segmento en el evento.
// Si falta uno solo y el patinador tiene el otro, la puntuación del que falta es el total oficial menos el que
// tenemos (total = corto + libre): se guarda como { rank, total }. Si no, solo el puesto.
async function saveMissingRanks(db, eventId, disc, rows) {
  const have = (await db.segment.findMany({ where: { eventId }, select: { name: true } })).map((x) => x.name);
  const results = await db.segmentResult.findMany({ where: { entryId: { in: rows.map((r) => r.entry.id) } }, select: { entryId: true, total: true } });
  const byEntry = new Map();
  for (const r of results) byEntry.set(r.entryId, [...(byEntry.get(r.entryId) || []), r.total]);
  let saved = 0;
  for (const { entry, segRanks, points } of rows) {
    if (!segRanks) continue;
    const sr = {};
    for (const [code, pos] of Object.entries(segRanks)) {
      const nm = segCodeName(code, disc);
      if (nm && !have.some((h) => SEG_RE[nm].test(h))) sr[nm] = pos;
    }
    const names = Object.keys(sr);
    const mine = byEntry.get(entry.id) || [];
    if (names.length === 1 && mine.length === 1 && points != null) {
      const total = Math.round((points - mine[0]) * 100) / 100;
      if (total > 0 && total < points) sr[names[0]] = { rank: sr[names[0]], total };
    }
    if (names.length) {
      await db.entry.update({ where: { id: entry.id }, data: { segRanks: { ...(entry.segRanks || {}), ...sr } } });
      saved++;
    }
  }
  return saved;
}

// Equipos (Show/Quartets/Precision): el club es la ficha. Se quita el título del programa: 'CLUB "Título"' o
// "CLUB - Título". Con prefijo de país ("TEAMNL - CLUB") el club es lo de detrás. Igual que clean-team-names.mjs.
function stripTeamTitle(n) {
  let b = String(n).replace(/\s+['"‘“´`].*$/, "").trim();
  if (/\s-\s/.test(b)) {
    const parts = b.split(/\s+-\s+/);
    b = (/^TEAM[A-Z]{2,3}$/i.test(parts[0].trim()) ? parts[1] : parts[0]).trim();
  }
  return b.replace(/[!\s]+$/, "").trim();
}
let keyTeam = false;

async function applyFinals(db, finals) {
  if (!finals.length) return;
  const season = String(opt.season);
  const comp = await db.competition.findUnique({ where: { season_name: { season, name: opt.competition } } });
  if (!comp) return;
  const key = (n) => nameKey((keyTeam ? stripTeamTitle(n) : String(n)).replace(/\s*\{[^}]*\}?\s*$/, "").replace(/\s*\(\s*OPEN\s*\)/gi, "").replace(/\s+['"‘“].*$/, "")).split(" ").sort().join(" ");
  const ordered = [...finals].sort((a, b) => a.nseg - b.nseg || Number(a.revised) - Number(b.revised));
  console.log("\nClasificaciones finales:");
  for (const fo of ordered) {
    const event = await db.event.findUnique({ where: { competitionId_name: { competitionId: comp.id, name: fo.header.eventName } } });
    if (!event) { console.log(`   (sin prueba importada) ${fo.header.eventName} — ${path.basename(fo.file)}`); continue; }
    keyTeam = ["Show", "Precision", "Quartets"].includes(event.discipline);
    const entries = await db.entry.findMany({ where: { eventId: event.id }, include: { person: true, partner: true } });
    // Alias de las personas de la prueba ("Diogo Craveiro" también se escribió "Diogo António Cunha Craveiro").
    const ids = [...new Set(entries.flatMap((e) => [e.personId, e.partnerId].filter(Boolean)))];
    const aliasMap = new Map();
    for (const a of await db.personAlias.findMany({ where: { personId: { in: ids } } })) aliasMap.set(a.personId, [...(aliasMap.get(a.personId) || []), a.alias]);
    const toks = (n) => key(n).split(" ").filter(Boolean);
    const variants = (pp) => (pp ? [pp.name, ...(aliasMap.get(pp.id) || [])] : []);
    // Formas de escribir una participación: la persona, la pareja y las dos juntas (en cualquier orden).
    const cands = new Map(entries.map((e) => {
      const a = variants(e.person), b = variants(e.partner);
      const out = [...a.map(toks), ...b.map(toks)];
      for (const x of a) for (const y of b) out.push([...toks(x), ...toks(y)]);
      return [e.id, out];
    }));
    const used = new Set();
    const pick = (r, exact) => {
      const rt = toks(r.name);
      let best = null, bestScore = 0, tie = false;
      for (const e of entries) {
        if (used.has(e.id)) continue;
        if (r.nation && e.country && r.nation !== e.country) continue;
        for (const ct of cands.get(e.id)) {
          const [small, big] = rt.length <= ct.length ? [rt, ct] : [ct, rt];
          let score = 0;
          if (exact) score = rt.length === ct.length && [...rt].sort().join(" ") === [...ct].sort().join(" ") ? 1 : 0;
          else if (small.length >= 2 && small.every((t) => big.includes(t))) score = small.length / big.length;
          if (score > bestScore) { best = e; bestScore = score; tie = false; }
          else if (score === bestScore && score > 0 && best && best.id !== e.id) tie = true;
        }
      }
      return best && !tie ? best : null;
    };
    const found = new Map(); // fila -> participación
    for (const exact of [true, false]) for (const r of fo.rows) {
      if (found.has(r)) continue;
      const e = pick(r, exact);
      if (e) { found.set(r, e); used.add(e.id); }
    }
    // Programas sin acta detallada: el FINAL trae el puesto en cada programa. Se guarda solo el puesto (Entry.segRanks).
    let ok = 0, ranksSaved = 0;
    const miss = [];
    const rankRows = [];
    for (const r of fo.rows) {
      const e = found.get(r);
      if (!e) { miss.push(r.name); continue; }
      await db.entry.update({ where: { id: e.id }, data: { finalRank: r.rank, points: r.points } });
      rankRows.push({ entry: e, segRanks: r.segRanks, points: r.points });
      ok++;
    }
    ranksSaved = await saveMissingRanks(db, event.id, event.discipline, rankRows);
    console.log(`   ${fo.header.eventName}${fo.revised ? " (REVISED)" : ""}: ${ok}/${fo.rows.length}${ranksSaved ? ` · puestos de programas sin acta: ${ranksSaved}` : ""}${miss.length ? " · sin participación: " + miss.join(", ") : ""}`);
  }
}

function summarize(p) {
  const { header, details, table, final, judges } = p;
  console.log(`\n== ${path.basename(p.file)}`);
  console.log(`   ${header.eventName} · ${header.segmentName} · ${header.location} · ${header.date?.toISOString().slice(0, 10)}`);
  console.log(`   jueces: ${judges.filter((j) => j.n).map((j) => `J${j.n} ${j.country}`).join(", ") || "no encontrados"}`);
  console.log(`   título del acta: ${header.titleHint}`);
  console.log(`   patinadores con detalle: ${details.length} · con puesto/origen: ${table.size} · clasificación final: ${final.length}`);
  for (const d of details) {
    const t = table.get(d.name);
    console.log(`   ${String(t?.rank ?? "?").padStart(2)} ${d.name} | ${t?.country ?? t?.club ?? "?"} | TES ${d.tes} PCS ${d.pcs} DED ${d.ded} = ${d.total}`);
  }
}

async function apply(parsed, finals = []) {
  const { PrismaClient } = await import("./generated/client/index.js");
  const db = new PrismaClient();
  const people = { matched: 0, created: 0, homonym: [], ambiguous: [] };
  const pendingRanks = [];
  const countPerson = (how, name) => {
    if (how === "matched") people.matched++;
    else if (how === "created") people.created++;
    else if (how === "homonym") people.homonym.push(name);
    else if (how === "ambiguous") people.ambiguous.push(name);
  };
  try {
    for (const p of parsed) {
      const { header, details, table, final, judges } = p;
      // Con --country (campeonato nacional), si ningún patinador del acta lleva ese país, los códigos de
      // 3 letras que se leyeron como nación son siglas de CLUB (GNA, FCA...): pasan a club.
      // Campeonatos de España: la FEP pone la comunidad (CAT, CNT, MDR...) donde iría el país. Esas siglas NO son
      // un país: pasan a club y el país es ESP, aunque otros patinadores del acta sí lleven "ESP".
      if (opt.country === "ESP") {
        const REG = new Set(["CAT", "MDR", "GAL", "CNT", "CVA", "CLE", "IBA", "ARA", "PVA", "CNR", "NAV", "ANL", "AST", "MUR", "EXT", "RIO", "CLM", "CEU", "MEL"]);
        for (const v of table.values()) if (v.country && REG.has(v.country)) { v.club = v.club ?? v.country; v.country = null; }
      }
      // Campeonato de Colombia: el acta trae el DEPARTAMENTO ("ANT(ANTIOQUIA)", "VAL", "BOG"...) donde iría el país.
      // No son países: pasan a club (con el nombre completo del departamento) y el país es COL.
      if (opt.country === "COL") {
        const DEP = { ANT: "ANTIOQUIA", BOG: "BOGOTA", VAL: "VALLE", CUN: "CUNDINAMARCA", CAS: "CASANARE", TOL: "TOLIMA", BOL: "BOLIVAR", SAN: "SANTANDER", BOY: "BOYACA", CAL: "CALDAS", CES: "CESAR", ATL: "ATLANTICO", MAG: "MAGDALENA", NSA: "NORTE DE SANTANDER", HUI: "HUILA", CAU: "CAUCA", NAR: "NARINO", QUI: "QUINDIO", RIS: "RISARALDA", MET: "META", COR: "CORDOBA", SUC: "SUCRE", GUA: "LA GUAJIRA" };
        const nice = (c) => { if (!c) return c; const m = /^([A-Z]{2,4})\((.+)\)$/.exec(c.trim()); return m ? m[2].trim() : (DEP[c.trim()] || c.trim()); };
        for (const v of table.values()) {
          if (v.country && v.country !== "COL") { v.club = v.club ?? (v.country === "ESP" ? null : v.country); v.country = null; }
          if (v.club) v.club = nice(v.club);
        }
      }
      if (opt.country && table.size) {
        const vals = [...table.values()];
        if (!vals.some((v) => v.country === opt.country) && vals.some((v) => v.country)) {
          for (const v of vals) if (v.country) { v.club = v.club ?? v.country; v.country = null; }
        }
      }
      const info = deriveEventInfo(header.eventName);
      const season = String(opt.season);
      const comp = await db.competition.upsert({
        where: { season_name: { season, name: opt.competition } },
        create: { name: opt.competition, season, location: header.location, startDate: header.date, endDate: header.date, circuit: opt.circuit || null },
        update: opt.circuit ? { circuit: opt.circuit } : {},
      });
      const upd = {};
      if (header.date && (!comp.startDate || header.date < comp.startDate)) upd.startDate = header.date;
      if (header.date && (!comp.endDate || header.date > comp.endDate)) upd.endDate = header.date;
      if (header.location && !comp.location) upd.location = header.location;
      if (Object.keys(upd).length) await db.competition.update({ where: { id: comp.id }, data: upd });

      const event = await db.event.upsert({
        where: { competitionId_name: { competitionId: comp.id, name: header.eventName } },
        create: { competitionId: comp.id, name: header.eventName, ...info },
        update: info, // por si cambia la clasificación (modalidad, categoría, género)
      });
      const segment = await db.segment.upsert({
        where: { eventId_name: { eventId: event.id, name: header.segmentName } },
        create: { eventId: event.id, name: header.segmentName, order: segmentOrder(header.segmentName), date: header.date, judges: judges.length ? judges : undefined },
        update: { date: header.date, ...(judges.length ? { judges } : {}) },
      });
      const finalByName = new Map(final.map((f) => [nameKey(f.name), f]));
      // Si el acta no trae la columna de puesto (p. ej. PDFs que empiezan en el detalle por juez), el puesto del
      // programa es el orden de la puntuación total de ese programa (empates con el mismo puesto).
      let derivedRank = null;
      if (details.length && details.every((d) => (table.get(d.name) || {}).rank == null)) {
        derivedRank = new Map();
        const ord = [...details].sort((a, b) => b.total - a.total);
        ord.forEach((d, i) => derivedRank.set(d.name, i > 0 && Math.abs(d.total - ord[i - 1].total) < 1e-9 ? derivedRank.get(ord[i - 1].name) : i + 1));
      }

      for (const d of details) {
        const t = table.get(d.name) || {};
        // Parejas: "A - B" son dos personas; la primera es la principal del Entry.
        const noSplit = p.noSplit || ["Show", "Precision", "Quartets", "Free Skating", "Inline Free Skating", "Solo Dance"].includes(info.discipline);
        // Si el PDF parte el nombre de la pareja entre líneas (la pareja queda fuera del detalle),
        // se busca en la clasificación final un nombre que empiece igual y se completa con él.
        let f = finalByName.get(nameKey(d.name));
        let fullName = d.name;
        if (!f && !noSplit) {
          const k = nameKey(d.name);
          const cands = final.filter((x) => nameKey(x.name).startsWith(k + " "));
          if (cands.length === 1) {
            f = cands[0];
            const rest = nameKey(f.name).slice(k.length).trim();
            if (rest) fullName = d.name.trim() + " - " + rest.toUpperCase();
          }
        }
        // Parejas: el PDF a veces escribe distinto el nombre de uno de los dos en la clasificación final
        // ("LUISA SOBRAL" en el FINAL y "MELISSA SOBRAL" en el detalle). Si no casa por nombre completo,
        // se casa por la pareja (el otro patinador) cuando es único y no está ya usado por otra pareja.
        if (!f && !noSplit) {
          const [a1, b1] = splitTeam(d.name);
          if (b1) {
            // En el FINAL el nombre de la pareja viene sin separador ("LUISA SOBRAL FRANCISCO ANDRADE").
            const kA = nameKey(a1), kB = nameKey(b1);
            const used = new Set(details.map((x) => nameKey(x.name)));
            const cands = final.filter((x) => { const k = nameKey(x.name); return !used.has(k) && (k.endsWith(" " + kB) || k.startsWith(kA + " ")); });
            if (cands.length === 1) f = cands[0];
          }
        }
        // "( OPEN )" no es parte del nombre. Equipos (Show/Quartets/Precision): el club es la ficha y el
        // nombre del grupo "{ARIA}" se quita, salvo que dos grupos del mismo club compitan en esta prueba.
        const stripOpen = (n) => n.replace(/\s*\(\s*OPEN\s*\)/gi, "").replace(/\s+/g, " ").trim();
        // En Show/Precision/Quartets el título del programa va tras el club entre comillas ("CPA TONA 'ETERNAL DATA'",
        // 'ROLLER DREAMS "DESDE EL CORAZON..."'): no es parte del nombre del equipo.
        const isTeam = ["Show", "Precision", "Quartets"].includes(info.discipline);
        const teamBase = (n) => { const b = stripOpen(n).replace(/\s*\{[^}]*\}?\s*$/, "").trim(); return (isTeam ? stripTeamTitle(b) : b).trim(); };
        const sameClub = details.filter((x) => teamBase(x.name) === teamBase(d.name)).length;
        const [nameA, nameB] = noSplit ? [sameClub > 1 ? stripOpen(d.name) : teamBase(d.name)] : splitTeam(stripOpen(fullName));
        const { person, how } = await resolvePerson(db, nameA, t.country || opt.country || null);
        let partner = null;
        if (nameB) {
          const r2 = await resolvePerson(db, nameB, t.country || opt.country || null);
          partner = r2.person;
          countPerson(r2.how, nameB);
        }
        countPerson(how, nameA);
        const entryData = {
          partnerId: partner ? partner.id : undefined,
          country: t.country || undefined,
          club: t.club || undefined,
          // Solo la clasificación oficial del acta ("FINAL RESULT"). Si no hay, la web la calcula
          // sumando los segmentos; así un acta de un solo segmento no pisa el total de la prueba.
          finalRank: f ? f.rank : undefined,
          points: f ? f.points : undefined,
        };
        const entry = await db.entry.upsert({
          where: { eventId_personId: { eventId: event.id, personId: person.id } },
          create: { eventId: event.id, personId: person.id, ...entryData },
          update: entryData,
        });
        if (f && f.segRanks && Object.keys(f.segRanks).length) pendingRanks.push({ eventId: event.id, disc: info.discipline, row: { entry, segRanks: f.segRanks, points: f.points } });
        const res = { rank: t.rank ?? (derivedRank ? derivedRank.get(d.name) ?? null : null), tes: d.tes, pcs: d.pcs, ded: d.ded, total: d.total, detail: d };
        await db.segmentResult.upsert({
          where: { entryId_segmentId: { entryId: entry.id, segmentId: segment.id } },
          create: { entryId: entry.id, segmentId: segment.id, ...res },
          update: res,
        });
      }
      console.log(`OK ${path.basename(p.file)}: ${details.length} resultados en ${header.eventName} · ${header.segmentName}`);
    }
    // Puesto de programas sin acta (p. ej. corto no publicado) que traen las clasificaciones finales dentro de las actas.
    const byEv = new Map();
    for (const x of pendingRanks) { const k = x.eventId; byEv.set(k, byEv.get(k) || { disc: x.disc, rows: [] }); byEv.get(k).rows.push(x.row); }
    let nRanks = 0;
    for (const [eid, v] of byEv) nRanks += await saveMissingRanks(db, eid, v.disc, v.rows);
    if (nRanks) console.log(`\nPuestos de programas sin acta guardados: ${nRanks}`);
    await applyFinals(db, finals);
  } finally {
    await db.$disconnect();
  }
  console.log(`\nPersonas: ${people.matched} reconocidas, ${people.created} nuevas.`);
  if (people.homonym.length) console.log("REVISAR (mismo nombre, otro país, se creó otra persona):", people.homonym.join(", "));
  if (people.ambiguous.length) console.log("REVISAR (varios con el mismo nombre, se usó el primero):", people.ambiguous.join(", "));
  // Uniones por nombre parcial ("Pau Garcia" -> "Pau Sorroche Garcia"): ya son la misma ficha, así que
  // find-duplicates NO las enseña. Se listan aquí y se guardan en scores/parecidos.log para revisarlas luego
  // (si una está mal: split-person.mjs).
  const par = [...new Set(globalThis.__parecidos || [])];
  if (par.length) {
    console.log(`REVISAR (unidos por nombre parcial, ${par.length}):\n   ` + par.join("\n   "));
    try {
      fs.appendFileSync(new URL("./parecidos.log", import.meta.url), `# ${new Date().toISOString()} · ${opt.competition}\n` + par.join("\n") + "\n");
      console.log("   (guardado en scores/parecidos.log)");
    } catch {}
  }
}

const parsed = [];
const skipped = [];
const finals = [];
for (const f of files) {
  let r;
  try {
    r = await readAny(f);
  } catch (e) {
    console.error(`\nERROR en ${path.basename(f)}: ${e.message}`);
    process.exitCode = 1;
    continue;
  }
  if (r.kind === "final") {
    // Acta solo de "FINAL RESULT" (campeonatos antiguos): fija puesto y puntos finales de la prueba.
    const fo = r.final;
    finals.push(fo);
    console.log(`\n== ${path.basename(f)}\n   clasificación final: ${fo.header.eventName} · ${fo.rows.length} filas${fo.revised ? " · REVISED" : ""} · ${fo.nseg} programa(s)`);
  } else if (r.kind === "skip") {
    // PDFs que no son actas de resultados (inscripciones, horarios, órdenes de salida...): se saltan sin más.
    skipped.push(f);
  } else {
    for (const one of r.actas) {
      parsed.push(one);
      summarize(one);
    }
  }
}
// Campeonatos con grupos A y B de la misma categoría ("... - CADETTI A (F)" / "... - CADETTI B (F)"): las dos pruebas
// se llaman igual en el acta ("Free Skating Ladies Cadets"), así que se mezclarían en una sola. Si dentro de esta
// competición un mismo nombre de prueba trae más de una letra, se añade la letra al nombre ("... Cadets A").
{
  const letterOf = (h) => { const m = /([A-Za-zÀ-ÿ]{4,})\s+([AB])\s*(?:\([FM]\))?\s*$/.exec(h.titleHint || ""); return m ? m[2].toUpperCase() : null; };
  const heads = [...parsed.map((x) => x.header), ...finals.map((x) => x.header)];
  const seen = new Map();
  for (const h of heads) { const l = letterOf(h); if (l) { const set = seen.get(h.eventName) || new Set(); set.add(l); seen.set(h.eventName, set); } }
  for (const h of heads) {
    const l = letterOf(h);
    if (l && seen.get(h.eventName)?.size > 1) h.eventName = `${h.eventName} ${l}`;
  }
  const grupos = [...new Set(heads.filter((h) => /\s[AB]$/.test(h.eventName) && letterOf(h)).map((h) => h.eventName))].sort();
  if (grupos.length) console.log(`\nGrupos A/B separados en pruebas distintas: ${grupos.join(" | ")}`);
}
if (!parsed.length) process.exit(1);
if (!opt.season) opt.season = String(parsed[0].header.date?.getUTCFullYear() ?? new Date().getFullYear());
console.log(`\nCompetición: "${opt.competition}" · temporada ${opt.season} · ${parsed.length} acta(s) con resultados detallados`);
if (skipped.length) console.log(`Saltados (no son resultados detallados): ${skipped.length}\n   ` + skipped.map((f) => path.relative(process.cwd(), f)).join("\n   "));
if (finals.length) console.log(`Clasificaciones finales sueltas: ${finals.length} (se aplican a las pruebas ya importadas; la versión REVISED manda)`);
if (opt.apply) await apply(parsed, finals);
else console.log("\n(Simulación: no se ha escrito nada. Añade --apply para guardar en la base de datos.)");
