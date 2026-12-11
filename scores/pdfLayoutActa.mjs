// Lector de actas RollArt v5.2.x (campeonatos de 2025): con extractText el texto sale desordenado
// (notas pegadas, columnas mezcladas), así que aquí se lee por coordenadas: cada fila del PDF es una
// lista de celdas. Devuelve la misma forma que el resto de lectores: detalle por patinador (elementos,
// notas de cada juez, componentes), tabla de puesto/nación, clasificación final y panel de jueces.
import { layoutLines } from "./layout.mjs";
import { parseHeader } from "./pdfMeta.mjs";

const isInt = (s) => /^\d+$/.test(s);
const isDec = (s) => /^-?\d+\.\d+$/.test(s);
const isJ = (s) => /^[+-]?\d$/.test(s);
const isNation = (s) => /^[A-Z]{3}$/.test(s);
const num = (s) => Number(s);
const clean = (s) => s.replace(/\s+/g, " ").trim();
// Algunos PDFs separan el signo de la cifra ("- 1.00" en vez de "-1.00"): se vuelve a juntar.
const fixMinus = (r) => { const o = []; for (let k = 0; k < r.length; k++) { if (r[k] === "-" && isDec(r[k + 1] || "")) { o.push("-" + r[k + 1]); k++; } else o.push(r[k]); } return o; };
// Cabecera de la tabla del patinador: "Rank" (World Skate) o "Prov.rank Name" (PDFs de la federación portuguesa).
const isRankHead = (s) => s === "Rank" || /^Prov\.?\s*rank\b/i.test(s || "");

function parseElementRow(t, judgeCount) {
  let n = null;
  let type = null;
  let rest = t;
  if (isInt(t[0]) && t.length > 1 && !isDec(t[1])) {
    n = Number(t[0]);
    type = t[1];
    rest = t.slice(2);
  }
  // Cabecera de pirueta combinada: solo las notas del elemento ("2 | ComboSpin | +1 | +1 | ...")
  if (n !== null && rest.length && rest.every(isJ)) {
    return { n, type, header: true, judges: rest.map(num) };
  }
  let code = "";
  let name = "";
  const bi = rest.findIndex((x) => isDec(x));
  if (bi < 0) return null;
  const pre = rest.slice(0, bi);
  code = pre[0] || "";
  name = clean(pre.slice(1).join(" "));
  const base = num(rest[bi]);
  const after = rest.slice(bi + 1);
  if (!after.length) return null;
  const score = isDec(after[after.length - 1]) ? num(after[after.length - 1]) : null;
  const mid = after.slice(0, -1);
  const qi = mid.findIndex((x) => isDec(x));
  const info = (qi < 0 ? [] : mid.slice(0, qi)).filter((x) => !/^[YN]+$/.test(x)).join("");
  const qoe = qi < 0 ? null : num(mid[qi]);
  const judges = (qi < 0 ? [] : mid.slice(qi + 1)).filter(isJ).map(num);
  const marks = (info.match(/<{1,3}|\*|!|e|T|B|H/g) || []).join("");
  const flags = (info.match(/[%+]/g) || []).join("");
  const ok = judges.length === 0 || judges.length === judgeCount;
  return { n, type, header: false, ok, row: { code, name, marks: marks.replace(/T/g, ""), flags: flags + (marks.includes("T") ? "T" : ""), base, qoe, score, judges } };
}

function parseSkaterPage(rows) {
  // Cabecera: fila "Rank | Name | Nation | ..." (o "Group Name")
  const h = rows.findIndex((r) => isRankHead(r[0]));
  if (h < 0) return null;
  let i = h + 1;
  while (i < rows.length && !isInt(rows[i][0])) i++;
  if (i >= rows.length) return null;
  const nameTokens = [];
  let rank = null;
  let nation = null;
  for (; i < rows.length; i++) {
    const r = fixMinus(rows[i]);
    if (r.every(isDec)) break;
    let toks = r;
    if (rank === null && isInt(toks[0])) { rank = Number(toks[0]); toks = toks.slice(1); }
    if (toks.length && isNation(toks[toks.length - 1]) && toks.length > 0) { nation = toks[toks.length - 1]; toks = toks.slice(0, -1); }
    nameTokens.push(...toks);
  }
  if (i >= rows.length) return null;
  // Actas con la cabecera pegada al nombre ("MANUELA MUNCHEN BRA score score (factored) Deductions score"):
  // se quitan esas palabras del final y, si justo antes hay una nación de 3 letras, es la del patinador.
  {
    const joined = nameTokens.join(" ");
    const stripped = joined.replace(/(?:\s+(?:score|\(factored\)|Deductions|Total|Tot|Element|Components?))+\s*$/, "");
    if (stripped !== joined) {
      const m = stripped.match(/^(.*\S)\s+([A-Z]{3})$/);
      nameTokens.length = 0;
      if (m) { nameTokens.push(m[1]); if (!nation) nation = m[2]; }
      else nameTokens.push(stripped);
    }
  }
  const totals = fixMinus(rows[i]).map(num);
  i++;
  // Parejas: el nombre del segundo patinador puede caer en la fila siguiente a los totales.
  while (i < rows.length && rows[i].length === 1 && /^[\p{Lu}'.\- ]+$/u.test(rows[i][0]) && !/^(Base|QOE|Value|Panel|Info)$/.test(rows[i][0])) {
    nameTokens.push(rows[i][0]);
    i++;
  }
  const name = clean(nameTokens.join(" ")).replace(/\s+-\s+/g, " - ");
  // Nº de jueces: de la cabecera "J1 J2 ..."
  const jh = rows.find((r) => r.includes("J1"));
  const judgeCount = jh ? jh.filter((x) => /^J\d+$/.test(x)).length : 0;
  const elements = [];
  let cur = null;
  let baseTotal = null;
  let panelTotal = null;
  const hasEls = rows.some((r) => r[0] === "#" || r.includes("Executed Element"));
  if (hasEls) {
    for (; i < rows.length; i++) {
      const r = rows[i];
      if (r[0] === "Program Components") break;
      if (r.length === 2 && r.every(isDec)) { baseTotal = num(r[0]); panelTotal = num(r[1]); continue; }
      if (!r.length || r[0] === "#" || r[0] === "Base" || r[0] === "QOE" || r[0] === "Value" || r[0] === "Info") continue;
      if (r.some((x) => /^J\d+$/.test(x))) continue;
      const p = parseElementRow(r, judgeCount);
      if (!p) continue;
      if (p.n !== null) {
        cur = { n: p.n, type: p.type, judges: p.header ? p.judges : [], rows: [] };
        elements.push(cur);
        if (p.header) continue;
      }
      if (!cur) continue;
      cur.rows.push(p.row);
    }
  } else {
    while (i < rows.length && rows[i][0] !== "Program Components") i++;
  }
  const components = [];
  for (i++; i < rows.length; i++) {
    const r = rows[i];
    if (/^Judges Total/.test(r[0]) || (r.length === 1 && isDec(r[0]))) continue;
    if (/^Deductions/.test(r[0]) || /^Falls/.test(r[0]) || /^(Event Manager|Referee|Judge|Specialist)/.test(r[0])) break;
    if (r.length >= 4 && !isDec(r[0]) && /^\d+(\.\d+)?$/.test(r[1])) {
      components.push({ name: r[0], factor: num(r[1]), judges: r.slice(2, -1).map(num), score: num(r[r.length - 1]) });
    }
  }
  const tes = totals.length === 4 ? totals[0] : 0; // show: sin elementos (como en pdfShow.mjs)
  const pcs = totals.length === 4 ? totals[1] : totals[0];
  const ded = totals.length === 4 ? totals[2] : totals[1];
  const total = totals[totals.length - 1];
  const jc = judgeCount || Math.max(0, ...components.map((c) => c.judges.length));
  return {
    rank, nation,
    detail: {
      name, judgeCount: jc, elements,
      baseTotal, qoeTotal: baseTotal !== null && tes !== null ? Math.round((tes - baseTotal) * 100) / 100 : null,
      components, tes, pcs, ded, total,
    },
  };
}

// Panel de jueces: celdas "Judge 3 | AUS | BRIONY BECKETT" (pueden ir dos por fila) y "Referee | WS | NOMBRE".
function parsePanel(allRows) {
  const out = [];
  const seen = new Set();
  for (const r of allRows) {
    for (let k = 0; k < r.length - 1; k++) {
      const m = r[k].match(/^(?:Judge (\d+)|Referee)$/);
      if (!m) continue;
      const n = m[1] ? Number(m[1]) : 0;
      if (seen.has(n)) continue;
      // Con nación ("Judge 3 | AUS | NOMBRE") o sin ella ("Judge 3 | NOMBRE", PDFs de la federación portuguesa).
      const withCountry = r.length > k + 2 && /^[A-Z]{2,3}$/.test(r[k + 1]);
      if (!withCountry && r.length > k + 2 && !/^(Judge \d+|Referee)$/.test(r[k + 2])) continue;
      seen.add(n);
      out.push({ n, role: n ? "Judge" : "Referee", country: withCountry ? r[k + 1] : "", name: clean(withCountry ? r[k + 2] : r[k + 1]) });
    }
  }
  return out.sort((a, b) => a.n - b.n);
}

export async function parseLayoutActa(buf) {
  const pages = await layoutLines(buf);
  const flat = pages.map((pg) => pg.map((r) => r.map((c) => c.s)));
  const all = flat.flat();
  const isShow = all.some((r) => isRankHead(r[0]) && r.includes("Group Name"));
  const details = [];
  const table = new Map();
  const final = [];
  let headerPage = null;
  for (const rows of flat) {
    if (!rows.some((r) => isRankHead(r[0]))) continue;
    const p = parseSkaterPage(rows);
    if (!p || !p.detail.name) continue;
    if (!headerPage) headerPage = rows;
    details.push(p.detail);
    table.set(p.detail.name, { rank: p.rank, country: p.nation, club: null });
  }
  if (!details.length) return null;
  // Clasificación final: filas "Pl | Nombre | Nación | Puntos ..." de la página FINAL RESULT.
  for (const rows of flat) {
    if (!rows.some((r) => r[0] === "Pl.")) continue;
    const fin = rows.some((r) => r.includes("Points") && r[0] === "Pl.");
    // Códigos de programa tras "Points" ("SP LP", "SD FD"): el puesto en cada uno va en las celdas siguientes.
    const hdr = rows.find((r) => r[0] === "Pl." && r.includes("Points"));
    const hp = hdr ? hdr.findIndex((c) => /^Points$/i.test(c)) : -1;
    const codes = hp >= 0 ? hdr.slice(hp + 1).filter((c) => /^[A-Z]{2}$/.test(c)) : [];
    for (let ri = 0; ri < rows.length; ri++) {
      const r = rows[ri];
      if (!isInt(r[0]) || r.length < 4) continue;
      const ni = r.findIndex((x, ix) => ix > 0 && isNation(x));
      if (ni < 1) continue;
      let nm = clean(r.slice(1, ni).join(" "));
      const nx = rows[ri + 1];
      if (nx && nx.length === 1 && /^[\p{Lu}'.\- ]+$/u.test(nx[0]) && !/^(Pl\.|Verified)/.test(nx[0])) nm = `${nm} - ${clean(nx[0])}`;
      const pts = r.slice(ni + 1).filter(isDec).map(num);
      if (!nm || !pts.length) continue;
      if (fin) {
        const segRanks = {};
        if (!isShow) { const cells = r.slice(ni + 2); codes.forEach((c, k) => { if (/^\d{1,3}$/.test(cells[k] || "")) segRanks[c] = Number(cells[k]); }); }
        final.push({ rank: Number(r[0]), points: isShow ? pts[pts.length - 1] : pts[0], name: nm, origin: r[ni], segRanks });
      }
    }
  }
  // Cabecera de la prueba desde la primera página de detalle.
  const top = headerPage.slice(0, 5).map((r) => r.join(" "));
  let header = null;
  // La línea de fecha es la 2.ª; si el título ocupa dos filas (PDFs de la FPP: "... - Junior -" / "F"), es la 3.ª.
  const di = top.findIndex((l, k) => k >= 1 && /\d{2}\/\d{2}\/\d{4}\s*$/.test(l));
  if (di >= 1 && top[di + 1]) {
    const title = clean(top.slice(0, di).join(" "));
    header = parseHeader(`${title}\n${top[di]}\n${top[di + 1]}\nJUDGES DETAILS PER SKATER`);
    if (isShow && header) header.segmentName = "Show";
    if (header) header.titleHint = title;
  }
  // Equipos (Quartets, Show, Precision, Grupos): la línea de debajo del nombre es el TÍTULO DEL PROGRAMA
  // ("CRSG" / "TIARNA"), no una pareja. Se había pegado al nombre ("CRSG - TIARNA") y ese equipo no
  // casaba con su detalle (quedaba último y sin clasificación). Se deja solo el nombre del equipo.
  if (header && /quartet|show|precision|group/i.test(header.eventName)) {
    const known = new Set(details.map((d) => d.name));
    for (const f of final) {
      const cut = f.name.indexOf(" - ");
      if (cut > 0 && !known.has(f.name) && known.has(f.name.slice(0, cut))) f.name = f.name.slice(0, cut);
    }
  }
  return { header, details, table, final, judges: parsePanel(all), noSplit: isShow || undefined };
}

// ---------------------------------------------------------------------------------------------
// PDF con VARIAS pruebas juntas (p.ej. "Clasificaciones ... Elite Libre", impreso desde Word): cada prueba
// tiene su página "RESULTS DETAILS" (tabla limpia con puesto, nombre, club/nación, TES, PCS, DED, Total).
// El detalle por elemento de esos PDFs sale roto (nombres y signos partidos), así que aquí solo se importan
// las tablas de resultados: puesto y puntuación de cada patinador en cada prueba, sin desglose.
import { normClub } from "./pdfMeta.mjs";

export async function parseMultiEventResults(buf) {
  const pages = (await layoutLines(buf)).map((pg) => pg.map((r) => r.map((c) => c.s)));
  const groups = new Map(); // "prueba|segmento|fecha" -> acta
  let cur = null;
  for (const rows of pages) {
    const hasTable = rows.some((r) => /^RESULTS DETAILS$/i.test(r.join(" ")));
    const hasOther = rows.some((r) => /^(JUDGES DETAILS PER SKATER|FINAL RESULT)/i.test(r.join(" ")));
    if (hasTable) {
      const title = clean(rows[0].join(" "));
      const locDate = clean(rows[1].join(" ")).replace(/\s*-\s*(?=\d{2}\/)/, " - ");
      const evSeg = clean(rows[2].join(" "));
      const header = parseHeader(`${title}\n${locDate}\n${evSeg}\nRESULTS DETAILS`);
      if (!header) { cur = null; continue; }
      header.titleHint = title;
      const key = `${header.eventName}|${header.segmentName}|${header.date?.toISOString()}`;
      if (!groups.has(key)) groups.set(key, { header, details: [], table: new Map(), final: [], judges: [] });
      cur = groups.get(key);
    } else if (hasOther || !cur) {
      cur = hasOther ? null : cur;
      continue;
    }
    if (!cur) continue;
    for (const r of rows) {
      if (!isInt(r[0]) || r.length < 6) continue;
      const tail = r.slice(-4);
      if (!tail.every(isDec)) continue;
      const mid = r.slice(1, -4);
      let oi = mid.findIndex((x) => /\)$/.test(x) || isNation(x));
      if (oi < 0) oi = mid.length - 1;
      const name = clean(mid.slice(0, oi).join(" "));
      const origin = clean(mid.slice(oi).join(" "));
      if (!name) continue;
      const [tes, pcs, ded, total] = tail.map(num);
      const nat = isNation(origin) && origin !== "CLU";
      const nc = origin && !nat ? normClub(origin) : null;
      if (cur.table.has(name)) continue;
      cur.details.push({ name, judgeCount: 0, elements: [], baseTotal: null, qoeTotal: null, components: [], tes, pcs, ded, total });
      cur.table.set(name, { rank: Number(r[0]), country: nat ? origin : nc?.spanish ? "ESP" : null, club: nc ? nc.club : null });
      cur.final.push({ rank: Number(r[0]), points: total, name, origin: nat ? origin : nc ? nc.club : "" });
    }
    if (!cur.judges.length) cur.judges = parsePanel(rows);
  }
  const actas = [...groups.values()].filter((a) => a.details.length);
  // Si una prueba tiene varios segmentos en el PDF no se guarda "final" (la web suma los segmentos).
  const segs = new Map();
  for (const a of actas) segs.set(a.header.eventName, (segs.get(a.header.eventName) || 0) + 1);
  for (const a of actas) if (segs.get(a.header.eventName) > 1) a.final = [];
  return actas;
}

// ¿El PDF junta varias pruebas distintas? (más de una prueba con su propia tabla "RESULTS DETAILS")
export async function countEvents(buf) {
  const pages = (await layoutLines(buf)).map((pg) => pg.map((r) => r.map((c) => c.s)));
  const evs = new Set();
  for (const rows of pages) {
    if (rows.some((r) => /^RESULTS DETAILS$/i.test(r.join(" ")))) evs.add(clean((rows[2] || []).join(" ")).replace(/\s+-\s+[^-]+$/, ""));
  }
  return evs.size;
}

// ---------------------------------------------------------------------------------------------
// Acta SOLO de "FINAL RESULT" (sin detalle de jueces), típica de campeonatos antiguos: "Pl. Name Club Nation
// Points SP FP". No crea resultados por programa; sirve para fijar el puesto y los puntos finales de las
// participaciones que ya existen (desempates incluidos). "REVISED" marca la versión corregida.
export async function parseFinalOnly(buf) {
  const pages = (await layoutLines(buf)).map((pg) => pg.map((r) => r.map((c) => c.s)));
  const rows0 = pages[0] || [];
  const fi = rows0.findIndex((r) => /^FINAL RESULT\b/i.test(r.join(" ")));
  if (fi < 3) return null;
  const title = clean(rows0[fi - 3].join(" "));
  const locDate = clean(rows0[fi - 2].join(" ")).replace(/\s*-\s*(?=\d{2}\/)/, " - ");
  const evSeg = clean(rows0[fi - 1].join(" "));
  const header = parseHeader(`${title}\n${locDate}\n${evSeg}\nRESULTS DETAILS`);
  if (!header) return null;
  // "Free Skating Men cat. Seniores" == "Free Skating Men Seniores" (nombre de la prueba en las actas de detalle)
  header.eventName = clean(header.eventName.replace(/\bcat\.?\s+/i, ""));
  header.titleHint = title;
  const revised = /\bREVISED\b/i.test(rows0[fi].join(" "));
  const rows = [];
  let nseg = 0;
  let segCodes = [];
  for (const pg of pages) {
    let inTable = pg === pages[0] ? false : true;
    let last = null;
    for (const r of pg) {
      const line = r.join(" ");
      if (!inTable) {
        if (/^Pl\.\s+Name/i.test(line)) {
          inTable = true;
          const pi = r.findIndex((c) => /^Points$/i.test(c));
          if (pi >= 0) segCodes = r.slice(pi + 1).filter((c) => /^[A-Z]{2}$/.test(c));
        }
        continue;
      }
      if (/^Pl\.\s+Name/i.test(line)) {
        const pi = r.findIndex((c) => /^Points$/i.test(c));
        if (pi >= 0 && !segCodes.length) segCodes = r.slice(pi + 1).filter((c) => /^[A-Z]{2}$/.test(c));
        continue;
      }
      if (/WORLDSKATE|Verified|RollArt|^\d{2}\/\d{2}\/\d{4}/i.test(line)) { last = null; continue; }
      const ni = r.findIndex((c, i) => i > 1 && /^[A-Z]{3}$/.test(c) && /^\d{1,3}\.\d{1,2}$/.test(r[i + 1] || ""));
      if (/^\d{1,3}$/.test(r[0]) && ni > 1) {
        const tail = r.slice(ni + 2).filter((c) => /^\d{1,3}$/.test(c));
        nseg = Math.max(nseg, tail.length);
        // Puesto en cada programa ("SP", "FP", "SD", "FD"): columnas tras "Points", en el orden de la cabecera.
        const cells = r.slice(ni + 2);
        const segRanks = {};
        segCodes.forEach((code, k) => { if (/^\d{1,3}$/.test(cells[k] || "")) segRanks[code] = Number(cells[k]); });
        last = { rank: Number(r[0]), name: clean(r.slice(1, ni).join(" ")), nation: r[ni], points: Number(r[ni + 1]), segRanks };
        rows.push(last);
      } else if (last && r.length === 1 && /^[\p{Lu}0-9"'.\-/&()\s]+$/u.test(r[0])) {
        last.name = clean(last.name + " " + r[0]);
      }
    }
  }
  if (!rows.length) return null;
  return { header, rows, revised, nseg };
}

// ---------------------------------------------------------------------------------------------
// Actas de Show/Quartets del sistema ANTIGUO por ordinales (2021-2022): "LARGE GROUP • Result Long Programme /
// Resultado Programa Largo" con columnas Name, Nation, Points, M.V., Rule y la posición de cada juez (1..7).
// No hay TES/PCS: la puntuación es el total ("Points") y el puesto sale de los ordinales, no de los puntos
// (por eso una nota mayor puede quedar por detrás). Se guarda puesto y total; los ordinales no se guardan.
export async function parseOrdinalShow(buf) {
  const pages = (await layoutLines(buf)).map((pg) => pg.map((r) => r.map((c) => c.s)));
  const rows0 = pages[0] || [];
  const ti = rows0.findIndex((r) => /•\s*Result\s+\S*\s*Programme/i.test(r.join(" ")));
  if (ti < 0) return null;
  const cat = clean(rows0[ti].join(" ").split("•")[0]);
  let eventName;
  if (/large/i.test(cat)) eventName = "Show Large Groups";
  else if (/small/i.test(cat)) eventName = "Show Small Groups";
  else if (/quartet/i.test(cat)) eventName = /junior/i.test(cat) ? "Quartets Juniores" : "Quartets Seniores";
  else return null;
  const isQuartet = /quartet/i.test(eventName);
  // Fecha y lugar (solo los traen las actas de 2022): "Buenos Aires – ARGENTINA" y "25/10/2022 – 06/11/2022".
  let date = null, location = null;
  for (const r of rows0.slice(0, ti)) {
    const line = r.join(" ");
    const dm = line.match(/(\d{2})\/(\d{2})\/(\d{4})/);
    if (dm && !date) date = new Date(Date.UTC(+dm[3], +dm[2] - 1, +dm[1]));
    else if (/\s[–-]\s*[A-ZÁÉÍÓÚ]{3,}/.test(line) && !/\d{2}\/\d{2}\/\d{4}/.test(line) && !location) location = clean(line.split(/\s[–-]\s/)[0]);
  }
  const details = [], table = new Map(), final = [];
  for (const pg of pages) {
    for (const r of pg) {
      const ni = r.findIndex((c, i) => i > 0 && /^[A-Z]{3}$/.test(c) && /^\d{1,3}\.\d{1,3}$/.test(r[i + 1] || ""));
      if (!/^\d{1,2}$/.test(r[0]) || ni < 1) continue;
      const name = clean(r.slice(1, ni).join(" "));
      const points = Number(r[ni + 1]);
      if (!name || table.has(name)) continue;
      const rank = Number(r[0]);
      details.push({ name, judgeCount: 0, elements: [], baseTotal: null, qoeTotal: null, components: [], tes: 0, pcs: 0, ded: 0, total: points });
      table.set(name, { rank, country: r[ni], club: null });
      final.push({ rank, points, name, origin: r[ni] });
    }
  }
  if (!details.length) return null;
  const header = { location, date, eventName, segmentName: isQuartet ? "Quartets" : "Show", titleHint: cat };
  return { header, details, table, final, judges: [], noSplit: true };
}
