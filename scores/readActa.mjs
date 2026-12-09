// Lectura de un PDF de resultados (la usan import-pdf.mjs y audit-pdfs.mjs, para que lean EXACTAMENTE igual).
import fs from "node:fs";
import path from "node:path";
import { extractText } from "unpdf";
import { parseJudgesDetailTables } from "../src/lib/pdfJudgesDetailTable.ts";
import { parseHeader, parseResultsTable, parseFinalResult } from "./pdfMeta.mjs";
import { isShowActa, parseShowActa } from "./pdfShow.mjs";
import { parseLayoutActa, parseMultiEventResults, countEvents, parseFinalOnly, parseOrdinalShow } from "./pdfLayoutActa.mjs";
import { layoutLines } from "./layout.mjs";

// País del campeonato (--country): lo usa el panel de jueces cuando el acta no lo trae.
export const ctx = { country: null };

// Actas RollArt v5.2.x (2025): el texto sale desordenado y el lector normal no encuentra nada; se vuelve
// a leer por coordenadas (pdfLayoutActa.mjs). Las actas que ya se leían bien no cambian.
export async function readPdf(file) {
  try {
    return await readPdfText(file);
  } catch (e) {
    if (!/No encuentro la cabecera|No se han podido leer/.test(e.message)) throw e;
    const bytes = new Uint8Array(fs.readFileSync(file));
    // Show/Quartets del sistema antiguo por ordinales (2021-2022): puesto y total, sin TES/PCS.
    const ord = await parseOrdinalShow(bytes);
    if (ord) return { file, ...ord };
    // PDF con varias pruebas juntas (impreso desde Word): solo se leen las tablas de resultados de cada una.
    if ((await countEvents(bytes)) > 1) {
      const actas = await parseMultiEventResults(bytes);
      if (actas.length) return actas.map((a) => ({ file, ...a }));
    }
    const lay = await parseLayoutActa(bytes);
    if (!lay || !lay.header) throw e;
    // PDF individual de la federación portuguesa (un PDF por patinador, nombre con nº de licencia delante):
    // junto al PDF, "<archivo>.pdf.json" (lo crea scores/fetch-fpp.mjs) trae nombre, club, puesto y clasificación final.
    const side = file + ".json";
    if (lay.details.length === 1 && fs.existsSync(side)) {
      const meta = JSON.parse(fs.readFileSync(side, "utf8"));
      lay.details[0].name = meta.name;
      lay.table = new Map([[meta.name, { rank: meta.rank ?? null, country: null, club: meta.club || null }]]);
      lay.final = meta.finalRank ? [{ rank: meta.finalRank, points: meta.finalPoints ?? null, name: meta.name, origin: meta.club || "" }] : [];
    }
    // Jueces sin nación en el acta (federaciones nacionales): se usa la del campeonato (--country), si la hay.
    for (const j of lay.judges || []) if (!j.country) j.country = ctx.country || "";
    // Danza obligatoria leída por coordenadas: el PDF trae las hojas de "Compulsory 1" y "Compulsory 2" una detrás de otra
    // con el mismo título; sin separarlas, la 2.ª puntuación de cada patinador pisaría a la 1.ª. Cada vez que un nombre
    // se repite empieza la siguiente obligatoria (la 1.ª pasada de todos, luego la 2.ª...). El puesto de cada una sale de su puntuación.
    if (/compulsory/i.test(lay.header.segmentName || "") && lay.details.length > 1) {
      const rounds = [];
      for (const d of lay.details) {
        let r = rounds.find((x) => !x.names.has(d.name));
        if (!r) { r = { names: new Set(), ds: [] }; rounds.push(r); }
        r.names.add(d.name); r.ds.push(d);
      }
      if (rounds.length > 1) {
        return rounds.map((r, i) => ({
          file, ...lay,
          header: { ...lay.header, segmentName: "Compulsory " + (i + 1) },
          details: r.ds,
          table: new Map(r.ds.map((d) => [d.name, { ...(lay.table?.get?.(d.name) || {}), rank: null }])),
          final: [],
        }));
      }
    }
    return { file, ...lay };
  }
}

// Fecha y lugar de otro PDF de la misma carpeta (PDFs sueltos por patinador a los que les falta la cabecera).
const sibCache = new Map();
async function siblingHeader(dir, self) {
  if (sibCache.has(dir)) return sibCache.get(dir);
  let found = null;
  const names = fs.readdirSync(dir).filter((f) => /\.pdf$/i.test(f) && path.join(dir, f) !== self).slice(0, 25);
  for (const n of names) {
    try {
      const t = (await extractText(new Uint8Array(fs.readFileSync(path.join(dir, n))))).text;
      const h = parseHeader(Array.isArray(t) ? t.join("\n") : t);
      if (h && h.date) { found = { date: h.date, location: h.location, titleHint: h.titleHint }; break; }
    } catch { /* siguiente */ }
  }
  sibCache.set(dir, found);
  return found;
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
  if (!header.date) {
    const sib = await siblingHeader(path.dirname(file), file);
    if (sib) { header.date = sib.date; header.location = header.location || sib.location; header.titleHint = header.titleHint || sib.titleHint; }
  }
  const details = parseJudgesDetailTables(full);
  if (!details.length) throw new Error("No se han podido leer resultados detallados en " + path.basename(file));
  // Danza obligatoria: un solo PDF con la tabla resumen (CD 1, CD 2, Total) y las hojas de cada obligatoria.
  const cd = splitCompulsory(full, header, details, file);
  if (cd) return cd;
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

// Acta de danza obligatoria: el PDF trae "Pl. Name Nation CD 1 CD 2 Total" y, detrás, las hojas por patinador de
// "Compulsory 1" y de "Compulsory 2" bajo el mismo título "Compulsory Dance". Sin separarlas, cada patinador
// aparecería dos veces y la 2.ª puntuación pisaría a la 1.ª. Se devuelve un acta por obligatoria; el puesto
// de cada una sale de su puntuación y la nación, de la tabla resumen. Si no cuadra, falla antes de guardar mal.
function splitCompulsory(full, header, details, file) {
  const hm = full.match(/^Pl\.\s+Name\s+Nation((?:\s+CD\s*\d)+)\s+Total/m);
  if (!hm || !/compulsory/i.test(header.segmentName)) return null;
  const nCd = (hm[1].match(/CD\s*\d/g) || []).length;
  const chunks = full.split(/JUDGES DETAILS PER SKATER/i);
  if (chunks.length - 1 !== details.length) {
    throw new Error(`Danza obligatoria: ${details.length} hojas leídas de ${chunks.length - 1} en ${path.basename(file)}`);
  }
  const num = "\\d+\\.\\d\\d";
  const rowRe = new RegExp(`^((?:${num} ?){${nCd}})([A-Z]{3})(.+?)\\s+(${num})(\\d+)$`);
  const nation = new Map();
  for (const l of full.slice(full.indexOf(hm[0])).split("\n")) {
    const m = l.trim().match(rowRe);
    if (m) nation.set(m[3].trim(), m[2]);
  }
  const bySeg = new Map();
  details.forEach((d, i) => {
    const tail = chunks[i].slice(-300);
    const k = [...tail.matchAll(/Compulsory\s*(\d)/gi)].pop();
    if (!k) throw new Error("Danza obligatoria: no sé de qué obligatoria es una hoja en " + path.basename(file));
    if (!bySeg.has(k[1])) bySeg.set(k[1], []);
    bySeg.get(k[1]).push(d);
  });
  const judges = parseJudgesPanel(full);
  return [...bySeg.entries()].sort().map(([k, ds]) => ({
    file,
    header: { ...header, segmentName: "Compulsory " + k },
    details: ds,
    table: new Map(ds.map((d) => [d.name, { rank: null, country: nation.get(d.name) ?? null, club: null }])),
    final: [],
    judges,
  }));
}

// Panel de jueces del acta ("Judge 1 POR NOMBRE APELLIDO"); sale repetido en cada página.
export function parseJudgesPanel(full) {
  // Algunas actas ponen dos jueces en la misma línea ("Referee A Judge 1 B", "Judge 2 C Judge 3 D"): se separan.
  full = full.replace(/(\S)[ \t]+(?=Judge\s+\d+\s)/g, "$1\n");
  const out = [];
  const seen = new Set();
  const lines = [...full.matchAll(/^(Referee|Judge\s+(\d+))\s+([^\n]+)$/gm)];
  // ¿El panel indica país ("Judge 1 ITA NOMBRE", "Judge 1 RFEP NOMBRE")? Solo si TODAS las líneas lo
  // traen; en algunas actas de la federación española van sin país ("Judge 1 PILAR CASTRO").
  const hasCountry = lines.length > 0 && lines.every((m) => /^[A-Z]{2,4}\s+\S/.test(m[3]));
  // --country none: campeonato con jueces de varios países y el acta sin nación => jueces sin país (mejor que uno erróneo).
  const noCountry = ctx.country === "none";
  const defCountry = noCountry ? "" : ctx.country || "ESP"; // acta sin país: jueces del país del campeonato (por defecto, España)
  for (const m of lines) {
    let country = defCountry;
    let rest = m[3];
    // Actas donde solo algunos jueces llevan el país ("Judge 2 POR CAROLINA COSTA"): se quita el prefijo.
    if (!hasCountry && ctx.country && !noCountry && rest.startsWith(ctx.country + " ")) rest = rest.slice(ctx.country.length + 1);
    // Sin país en el acta pero algún juez lo lleva delante ("BRA ANA PAOLA OLIVEIRA"): se usa ese y se quita del nombre.
    if (!hasCountry && noCountry) {
      const pm = rest.match(/^(ARG|BRA|CHI|COL|ECU|MEX|PAR|PER|URU|USA|VEN|BOL|CAN|DOM|CUB|PAN|CRC|GUA|ESA|HON|NCA|PUR)\s+(\S.*)$/);
      if (pm) { country = pm[1]; rest = pm[2]; }
    }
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


// ¿Por qué un PDF no es un acta de resultados? (para el auditor y para saber cuáles estorban)
async function sniff(file) {
  let txt = "";
  try {
    const pages = await layoutLines(new Uint8Array(fs.readFileSync(file)));
    txt = (pages[0] || []).slice(0, 25).map((r) => r.map((c) => c.s).join(" ")).join("\n");
  } catch {}
  const t = (txt + " " + path.basename(file)).toLowerCase();
  if (/skating order|starting order|start order|order of go/.test(t)) return { reason: "orden de salida", useless: true };
  if (/shuttle|bus schedule|schedule|timetable|horario/.test(t)) return { reason: "horario", useless: true };
  if (/compulsory|figures/.test(t)) return { reason: "figuras obligatorias", useless: true };
  if (/entries|entry list|inscri|registration/.test(t)) return { reason: "inscripciones", useless: true };
  if (/results details/.test(t)) return { reason: "resumen TES/PCS sin detalle por juez (lo cubre el PANEL)", useless: false, support: true };
  if (/live.?results/.test(t)) return { reason: "live results (apoyo de actas PANEL)", useless: false };
  return { reason: "no reconocido", useless: false };
}

// Resultado de leer un PDF: { kind: "acta", actas:[...] } | { kind: "final", final } | { kind: "skip", reason, useless }
// Lanza error solo si el PDF parece un acta pero no se puede leer.
export async function readAny(file) {
  try {
    return { kind: "acta", actas: [].concat(await readPdf(file)) };
  } catch (e) {
    if (!/No encuentro la cabecera|No se han podido leer/.test(e.message)) throw e;
    try {
      const fo = await parseFinalOnly(new Uint8Array(fs.readFileSync(file)));
      if (fo) return { kind: "final", final: { file, ...fo } };
    } catch {}
    return { kind: "skip", ...(await sniff(file)) };
  }
}
