// Lectura de la cabecera y de las tablas-resumen del acta (nación/club, puesto,
// clasificación final). El detalle por patinador (elementos, jueces,
// componentes) lo sigue leyendo src/lib/pdfJudgesDetailTable.ts.
import { normalizeName } from "../src/lib/normalizeName.ts";

const clean = (s) => s.replace(/\s+/g, " ").trim();

export function parseHeader(text) {
  const lines = text.split("\n").map((l) => l.trim());
  let idx = lines.findIndex((l) => /^RESULTS DETAILS\b/i.test(l));
  // Actas "PANEL" (solo detalle por patinador): se ancla en su propio título.
  if (idx < 0) idx = lines.findIndex((l) => /^JUDGES DETAILS PER SKATER/i.test(l));
  if (idx < 0) return null;
  const head = lines.slice(Math.max(0, idx - 4), idx).filter(Boolean);
  // línea 1: "<lugar> - dd/mm/aaaa"; línea 2: "<prueba> - <segmento>"; línea 3: título libre
  const dateLine = head.find((l) => /\d{2}\/\d{2}\/\d{4}\s*$/.test(l));
  if (!dateLine) {
    // PDF recortado por arriba (sin lugar/fecha ni título de competición): solo queda "<prueba> - <segmento>".
    // La fecha y el lugar se completan con otro PDF de la misma carpeta (ver readActa.mjs).
    const only = head.length === 1 ? head[0] : null;
    if (!only || !/\s-\s/.test(only) || /\d/.test(only.replace(/\b(U\d+|\d+)\b/g, ""))) return null;
    const c2 = only.lastIndexOf(" - ");
    return { location: null, date: null, eventName: clean(only.slice(0, c2)), segmentName: clean(only.slice(c2 + 3)), titleHint: null };
  }
  const dm = dateLine.match(/^(.*?)\s*-\s*(\d{2})\/(\d{2})\/(\d{4})\s*$/);
  const location = dm ? clean(dm[1]) : null;
  // Algunas actas de la federación portuguesa traen el año mal escrito en el propio PDF ("19/06/2525", "17/06/2424"):
  // un año > 2100 se lee como 20 + las dos últimas cifras.
  const yr = dm ? (+dm[4] > 2100 ? 2000 + (+dm[4] % 100) : +dm[4]) : 0;
  const date = dm ? new Date(Date.UTC(yr, +dm[3] - 1, +dm[2])) : null;
  const di = head.indexOf(dateLine);
  const evLine = head[di + 1];
  if (!evLine) return null;
  const cut = evLine.lastIndexOf(" - ");
  // Pruebas de un solo segmento (p.ej. "Quartets Seniores") no llevan " - segmento".
  let eventName = clean(cut < 0 ? evLine : evLine.slice(0, cut));
  // Actas antiguas (2021-2022): el Inline Free Skating se llama igual que el Free Skating ("Free Skating Men
  // cat. Seniores") y solo se distingue en el título de la competición ("ASWC 2021 Senior Men's Inline").
  // Sin esto, los dos se mezclan en la misma prueba (dos primeros, patinadores de otra modalidad...).
  const dli = lines.slice(0, idx).lastIndexOf(dateLine);
  let compTitle = "";
  for (let k = dli - 1; k >= 0; k--) if (lines[k]) { compTitle = lines[k]; break; }
  if (/\bI?NLINE\b/i.test(compTitle) && /^Free Skating/i.test(eventName)) eventName = "Inline " + eventName;
  const segmentName = cut < 0 ? (/quartet/i.test(evLine) ? "Quartets" : "Final") : clean(evLine.slice(cut + 3));
  const titleHint = head[di + 2] ? clean(head[di + 2]) : null;
  // Europeo Andorra 2022: la prueba se llama "Free Skating ..." y solo el título del acta dice "... - INLINE"
  // (a veces con la I cortada: "NLINE"). Sin esto se mezcla con el Free Skating de quad.
  if (/\bI?NLINE\b/i.test(titleHint || "") && /^Free Skating/i.test(eventName)) eventName = "Inline " + eventName;
  return { location, date, eventName, segmentName, titleHint };
}

export function deriveEventInfo(eventName) {
  const n = eventName;
  const gender = /\b(Men|Male)\b/i.test(n) ? "MEN" : /\b(Ladies|Women|Female)\b/i.test(n) ? "LADIES" : null;
  const cat = n.match(/\b(Seniores|Juniores|Seniors?|Juniors?|Youth|Cadets?|Juvenil(?:es)?|Infantil(?:es)?|Cadetes?|Prejuvenil(?:es)?|Benjamin(?:es)?|Alevin(?:es)?|Master|Adult)\b/i);
  let discipline = null;
  if (/^Inline/i.test(n)) discipline = "Inline Free Skating";
  else if (/^Free Skating/i.test(n)) discipline = "Free Skating";
  else if (/Solo Dance/i.test(n)) discipline = "Solo Dance";
  else if (/Couple Dance|Pair Dance|Dance Couple/i.test(n)) discipline = "Couple Dance";
  else if (/Pairs/i.test(n)) discipline = "Pairs";
  else if (/Quartet/i.test(n)) discipline = "Quartets";
  else if (/Show/i.test(n)) discipline = "Show";
  else if (/Precision/i.test(n)) discipline = "Precision";
  return { gender, category: cat ? cat[1] : categoryFromName(n), discipline };
}

// Categorías que no están en la lista conocida (Espoir, Minis, Tots...): lo que queda del nombre de la
// prueba al quitar modalidad y género.
export function categoryFromName(name) {
  const rest = name
    .replace(/\b(Inline|Free Skating|Solo Dance|Couple Dance|Pair Dance|Dance Couple|Pairs|Quartets?|Show|Precision|Men|Male|Ladies|Women|Female|Free|Style|Dance|Skating|Group|Groups)\b/gi, " ")
    .replace(/[-–_/]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (rest.length < 2 || rest.length > 30) return null;
  return rest.replace(/\b\w/g, (c) => c.toUpperCase());
}

export function segmentOrder(name) {
  return /short|style|rhythm|original|compulsory/i.test(name) ? 1 : 2;
}

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Tabla "RESULTS DETAILS": una fila por patinador con TES PCS DED Total +
// (nación | club) + nombre + puesto. Se localiza cada nombre conocido (los de
// las tablas de detalle) para separar bien nación/club, nombre y puesto.
// Pies y cabeceras que se repiten al cambiar de página dentro de una tabla.
const PAGE_NOISE = /^(WORLDSKATE|Verif\w*\s*\[|Verified|Pl\.\s|\d{1,2}:\d\d:\d\d\s*[AP]\.?\s*M\.?$)/i;

// Clubes de campeonatos nacionales: "CATCPA TONA (CATALANA)". La sigla de la comunidad va pegada
// al nombre en algunas actas y en otras no; se quita para que el mismo club salga igual siempre, y
// se unifican las grafías de la comunidad ("BALEARES" = "ILLES BALEARS", "VASCA" = "PAÍS VASCO").
const REGION_ALIAS = { BALEARES: "ILLES BALEARS", VASCA: "PAÍS VASCO" };
const REGION_CODE = {
  CATALANA: "CAT", MADRILEÑA: "MDR", GALLEGA: "GAL", "CÁNTABRA": "CNT", "COMUNIDAD VALENCIANA": "CVA",
  "CASTELLANO-LEONESA": "CLE", "ILLES BALEARS": "IBA", ARAGONESA: "ARA", "PAÍS VASCO": "PVA",
  CANARIA: "CNR", NAVARRA: "NAV", ANDALUZA: "ANL", ASTURIANA: "AST",
};
const SPANISH_REGIONS = new Set([
  ...Object.keys(REGION_CODE), "REGIÓN DE MURCIA", "EXTREMEÑA", "RIOJANA", "CASTELLANO-MANCHEGA", "CEUTA", "MELILLA",
]);
export function normClub(origin) {
  const m = origin.match(/^(.*?)\s*\(([^)]+)\)\s*$/);
  if (!m) return { club: origin, spanish: false };
  const region = REGION_ALIAS[m[2].trim()] || m[2].trim();
  if (!SPANISH_REGIONS.has(region)) return { club: origin, spanish: false };
  let name = m[1].replace(/^-\s*/, "").trim();
  const code = REGION_CODE[region];
  // No se quita si el club empieza por una palabra real que casualmente comienza igual (ARAGÓN..., GALICIA...).
  const realWord = /^(ARAG[OÓ]N|NAVARR|ASTURI|GALICIA|GALLEG|CATALU|CATALAN|CANARI|ANDALU|CANTABR|CÁNTABR)/i;
  if (code && name.startsWith(code) && /^[A-ZÁÉÍÓÚÑ]/.test(name.slice(code.length)) && !realWord.test(name)) name = name.slice(code.length);
  return { club: name ? `${name} (${region})` : region, spanish: true };
}

export function parseResultsTable(text, names) {
  const lines = text.split("\n").map((l) => l.trim());
  // Sin "RESULTS DETAILS" (acta PANEL + "Live Results" añadido) se usa todo el texto.
  const start = lines.findIndex((l) => /^RESULTS DETAILS\b/i.test(l));
  let end = start < 0 ? -1 : lines.findIndex((l, i) => i > start && /^TECHNICAL PANEL/i.test(l));
  if (end < 0) end = lines.length;
  const body = lines.slice(start + 1, end);
  const recStart = /^\d+\.\d\d \d+\.\d\d -?\d+(?:\.\d+)? \d+\.\d\d/;
  const records = [];
  for (const l of body) {
    if (recStart.test(l)) records.push(l);
    else if (records.length && l && !PAGE_NOISE.test(l)) records[records.length - 1] += " " + l;
  }
  const out = new Map();
  for (const rec of records) {
    const m = rec.match(/^\d+\.\d\d \d+\.\d\d -?\d+(?:\.\d+)? \d+\.\d\d\s*(.*)$/);
    if (!m) continue;
    const rest = clean(m[1]);
    // Se prueban todos los nombres y se queda el más largo (un nombre puede ser prefijo de otro).
    // Tras el nombre puede venir el título del programa (grupos, cuartetos, precisión) antes del puesto.
    let best = null;
    for (const name of names) {
      // Parejas: en el acta el nombre va "A B" en dos líneas, en el detalle "A - B".
      const nm = clean(name).replace(/\s+-\s*|\s*\/\s*/g, " ");
      const r = rest.match(new RegExp("^(.*?)" + escapeRe(nm).replace(/ /g, "\\s+(?:-\\s*)?") + "(?:\\s+.+?)?\\s*(?<!\\d)(\\d+)\\s*R?$"));
      if (r && (!best || nm.length > best.len)) best = { name, len: nm.length, r };
    }
    if (best) {
      const origin = clean(best.r[1]);
      const isNation = /^[A-Z]{3}$/.test(origin) && origin !== "CLU"; // "CLU" = club sin nación, no es un país
      const nc = origin && !isNation ? normClub(origin) : null;
      // Club de una comunidad autónoma española => es de España aunque el acta no ponga nación.
      out.set(best.name, { rank: Number(best.r[2]), country: isNation ? origin : nc?.spanish ? "ESP" : null, club: nc ? nc.club : null });
    }
  }
  return out;
}

// Página "FINAL RESULT": Pl., puesto en cada segmento, nación/club, puntos, nombre.
export function parseFinalResult(text) {
  const lines = text.split("\n").map((l) => l.trim());
  const start = lines.findIndex((l) => /^FINAL RESULT$/i.test(l));
  if (start < 0) return [];
  // La tabla puede seguir en otra página: termina en la cabecera "lugar - fecha" de la página de
  // detalles (o en "RESULTS DETAILS"), no en el primer pie de página.
  let end = lines.findIndex((l, i) => i > start && (/\s-\s\d{2}\/\d{2}\/\d{4}$/.test(l) || /^RESULTS DETAILS/i.test(l)));
  if (end < 0) end = lines.findIndex((l, i) => i > start && /^WORLDSKATE/i.test(l));
  if (end < 0) end = lines.length;
  const body = lines.slice(start + 1, end).filter((l) => !PAGE_NOISE.test(l) && !/^\d{1,2}:\d{2}(:\d{2})?$/.test(l) && !/^\d{2}\/\d{2}\/\d{4}$/.test(l));
  const rows = [];
  let cur = null;
  const head = /^(\d{1,3}) (\d{1,3}|-) (\d{1,3}|-)(?=\S)(.*)$/;
  // Filas sin puestos por segmento (p.ej. quien no pasó a la 2ª parte, o la 2ª página de la tabla):
  // "21CLUB PATIN LAVA (CANARIA) 26.00NOMBRE". El nº pegado al club es el puesto; si no sigue la
  // secuencia se usa el siguiente al anterior.
  const tail = /^(\d{1,3})(?![\d.])(?=[A-ZÁÉÍÓÚÑ"'(])(.*)$/;
  for (const l of body) {
    const h = l.match(head);
    const t = !h && cur && l.match(tail);
    if (h) {
      if (cur) rows.push(cur);
      cur = { rank: Number(h[1]), text: h[4], s1: h[2], s2: h[3] };
    } else if (t && /[A-Za-zÁÉÍÓÚÑ]/.test(t[2])) {
      rows.push(cur);
      const n = Number(t[1]);
      cur = { rank: n === cur.rank + 1 ? n : cur.rank + 1, text: t[2] };
    } else if (cur && /\d{2,3}\.\d\d\S/.test(cur.text) && l.match(/^\d{1,2}(\d{3,4}) [A-ZÁÉÍÓÚÑ]/)) {
      // Fila sin puestos pegada a los nombres de la anterior: "8934 PATT.ART.TRIESTINO" = puesto 8 + club 934.
      rows.push(cur);
      cur = { rank: cur.rank + 1, text: l.replace(/^\d{1,2}(?=\d{3,4} )/, "") };
    } else if (cur && l) cur.text += " " + l;
  }
  if (cur) rows.push(cur);
  const out = [];
  for (const r of rows) {
    const m = clean(r.text).match(/^(.*?)\s*(\d{2,3}\.\d\d)\s*(\S.*)$/);
    if (!m) continue;
    const segRanks = {};
    if (/^\d+$/.test(r.s1 || "")) segRanks.S1 = Number(r.s1);
    if (/^\d+$/.test(r.s2 || "")) segRanks.S2 = Number(r.s2);
    out.push({ rank: r.rank, points: Number(m[2]), name: clean(m[3]), origin: clean(m[1]), segRanks });
  }
  return out;
}

// Clave para casar el nombre de la clasificación final con el del detalle
// (parejas: "A - B" en uno y "A B" en el otro).
export function nameKey(n) {
  return normalizeName(n).replace(/\s+-\s*|\s*\/\s*/g, " ").replace(/\s+/g, " ").trim();
}

// "A - B" -> ["A", "B"]; un nombre sin " - " es una sola persona.
export function splitTeam(name) {
  const parts = name.split(/\s+-\s*|\s*\/\s*/).map((x) => x.trim()).filter(Boolean);
  if (parts.length === 2) return parts;
  // Parejas escritas "NOMBRE APELLIDO-NOMBRE APELLIDO" (guion sin espacios): se separan solo si
  // cada lado tiene al menos 2 palabras, para no romper nombres como "YING-FAN CHEN".
  const hy = name.split("-").map((x) => x.trim()).filter(Boolean);
  if (hy.length === 2 && hy.every((x) => x.split(/\s+/).length >= 2)) return hy;
  return [name.trim()];
}

export { normalizeName };
