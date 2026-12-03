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
import { extractText } from "unpdf";
import { parseJudgesDetailTables } from "../src/lib/pdfJudgesDetailTable.ts";
import { parseHeader, deriveEventInfo, segmentOrder, parseResultsTable, parseFinalResult, nameKey, splitTeam } from "./pdfMeta.mjs";
import { isShowActa, parseShowActa } from "./pdfShow.mjs";
import { parseLayoutActa, parseMultiEventResults, countEvents } from "./pdfLayoutActa.mjs";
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

// Actas RollArt v5.2.x (2025): el texto sale desordenado y el lector normal no encuentra nada; se vuelve
// a leer por coordenadas (pdfLayoutActa.mjs). Las actas que ya se leían bien no cambian.
export async function readPdf(file) {
  try {
    return await readPdfText(file);
  } catch (e) {
    if (!/No encuentro la cabecera|No se han podido leer/.test(e.message)) throw e;
    const bytes = new Uint8Array(fs.readFileSync(file));
    // PDF con varias pruebas juntas (impreso desde Word): solo se leen las tablas de resultados de cada una.
    if ((await countEvents(bytes)) > 1) {
      const actas = await parseMultiEventResults(bytes);
      if (actas.length) return actas.map((a) => ({ file, ...a }));
    }
    const lay = await parseLayoutActa(bytes);
    if (!lay || !lay.header) throw e;
    return { file, ...lay };
  }
}

async function readPdfText(file) {
  const buf = new Uint8Array(fs.readFileSync(file));
  const { text } = await extractText(buf);
  let full = Array.isArray(text) ? text.join("\n") : text;
  // Actas de SHOW (grupos): solo componentes por juez, sin elementos.
  if (isShowActa(full)) {
    const sh = parseShowActa(full);
    if (!sh || !sh.details.length) throw new Error("No se han podido leer resultados detallados en " + path.basename(file));
    return { file, ...sh, judges: parseJudgesPanel(full), noSplit: true };
  }
  // Acta solo-PANEL: si hay un "Live Results" en la misma carpeta, se usa para puesto/nación.
  if (!/^RESULTS DETAILS/im.test(full)) {
    const dir = path.dirname(file);
    const live = fs.readdirSync(dir).find((f) => /live.?results/i.test(f) && /\.pdf$/i.test(f));
    if (live) {
      const t2 = (await extractText(new Uint8Array(fs.readFileSync(path.join(dir, live))))).text;
      full += "\n" + (Array.isArray(t2) ? t2.join("\n") : t2);
    }
  }
  const header = parseHeader(full);
  if (!header) throw new Error("No encuentro la cabecera (RESULTS DETAILS) en " + path.basename(file));
  const details = parseJudgesDetailTables(full);
  if (!details.length) throw new Error("No se han podido leer resultados detallados en " + path.basename(file));
  let table = parseResultsTable(full, details.map((d) => d.name));
  let final = parseFinalResult(full);
  const judges = parseJudgesPanel(full);
  // PDF individual de una federación que publica un PDF por patinador (p.ej. Portugal): junto al PDF,
  // "<archivo>.pdf.json" (lo crea scores/fetch-fpp.mjs) trae nombre, club, puesto y clasificación final.
  const side = file + ".json";
  if (details.length === 1 && fs.existsSync(side)) {
    const meta = JSON.parse(fs.readFileSync(side, "utf8"));
    details[0].name = meta.name;
    table = new Map([[meta.name, { rank: meta.rank ?? null, country: null, club: meta.club || null }]]);
    final = meta.finalRank ? [{ rank: meta.finalRank, points: meta.finalPoints ?? null, name: meta.name, origin: meta.club || "" }] : [];
  }
  return { file, header, details, table, final, judges };
}

// Panel de jueces del acta ("Judge 1 POR NOMBRE APELLIDO"); sale repetido en cada página.
export function parseJudgesPanel(full) {
  const out = [];
  const seen = new Set();
  const lines = [...full.matchAll(/^(Referee|Judge\s+(\d+))\s+([^\n]+)$/gm)];
  // ¿El panel indica país ("Judge 1 ITA NOMBRE", "Judge 1 RFEP NOMBRE")? Solo si TODAS las líneas lo
  // traen; en algunas actas de la federación española van sin país ("Judge 1 PILAR CASTRO").
  const hasCountry = lines.length > 0 && lines.every((m) => /^[A-Z]{2,4}\s+\S/.test(m[3]));
  const defCountry = opt.country || "ESP"; // acta sin país: jueces del país del campeonato (por defecto, España)
  for (const m of lines) {
    let country = defCountry;
    let rest = m[3];
    // Actas donde solo algunos jueces llevan el país ("Judge 2 POR CAROLINA COSTA"): se quita el prefijo.
    if (!hasCountry && opt.country && rest.startsWith(opt.country + " ")) rest = rest.slice(opt.country.length + 1);
    if (hasCountry) {
      const cm = rest.match(/^([A-Z]{2,4})\s+(.+)$/);
      country = cm[1] === "RFEP" ? "ESP" : cm[1];
      rest = cm[2];
    }
    const name = rest.replace(/(Event Manager|Technical Controller|Controller|Specialist|Assistant|Data Operator).*$/, "").replace(/[.\s]+$/, "").trim();
    const n = m[2] ? Number(m[2]) : 0;
    if (!name || seen.has(n)) continue;
    seen.add(n);
    out.push({ n, role: n ? "Judge" : "Referee", country, name });
  }
  return out.sort((a, b) => a.n - b.n);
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

async function apply(parsed) {
  const { PrismaClient } = await import("./generated/client/index.js");
  const db = new PrismaClient();
  const people = { matched: 0, created: 0, homonym: [], ambiguous: [] };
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
        // "( OPEN )" no es parte del nombre. Equipos (Show/Quartets/Precision): el club es la ficha y el
        // nombre del grupo "{ARIA}" se quita, salvo que dos grupos del mismo club compitan en esta prueba.
        const stripOpen = (n) => n.replace(/\s*\(\s*OPEN\s*\)/gi, "").replace(/\s+/g, " ").trim();
        const teamBase = (n) => stripOpen(n).replace(/\s*\{[^}]*\}?\s*$/, "").trim();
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
        const res = { rank: t.rank ?? null, tes: d.tes, pcs: d.pcs, ded: d.ded, total: d.total, detail: d };
        await db.segmentResult.upsert({
          where: { entryId_segmentId: { entryId: entry.id, segmentId: segment.id } },
          create: { entryId: entry.id, segmentId: segment.id, ...res },
          update: res,
        });
      }
      console.log(`OK ${path.basename(p.file)}: ${details.length} resultados en ${header.eventName} · ${header.segmentName}`);
    }
  } finally {
    await db.$disconnect();
  }
  console.log(`\nPersonas: ${people.matched} reconocidas, ${people.created} nuevas.`);
  if (people.homonym.length) console.log("REVISAR (mismo nombre, otro país, se creó otra persona):", people.homonym.join(", "));
  if (people.ambiguous.length) console.log("REVISAR (varios con el mismo nombre, se usó el primero):", people.ambiguous.join(", "));
}

const parsed = [];
const skipped = [];
for (const f of files) {
  let p;
  try {
    p = await readPdf(f);
  } catch (e) {
    // PDFs que no son actas de "resultados detallados" (inscripciones, horarios,
    // paneles de jueces...): se saltan sin más.
    if (/No encuentro la cabecera|No se han podido leer/.test(e.message)) {
      skipped.push(f);
      continue;
    }
    console.error(`\nERROR en ${path.basename(f)}: ${e.message}`);
    process.exitCode = 1;
    continue;
  }
  for (const one of [].concat(p)) {
    parsed.push(one);
    summarize(one);
  }
}
if (!parsed.length) process.exit(1);
if (!opt.season) opt.season = String(parsed[0].header.date?.getUTCFullYear() ?? new Date().getFullYear());
console.log(`\nCompetición: "${opt.competition}" · temporada ${opt.season} · ${parsed.length} acta(s) con resultados detallados`);
if (skipped.length) console.log(`Saltados (no son resultados detallados): ${skipped.length}\n   ` + skipped.map((f) => path.relative(process.cwd(), f)).join("\n   "));
if (opt.apply) await apply(parsed);
else console.log("\n(Simulación: no se ha escrito nada. Añade --apply para guardar en la base de datos.)");
