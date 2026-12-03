// Actas de SHOW (grupos): no tienen elementos, solo los 4 componentes por juez
// (Skating Skills, Group Technique, Performance/Execution, Idea and Choreography).
// Devuelve el mismo formato que el resto de actas (detalle sin elementos).
const clean = (s) => s.replace(/\s+/g, " ").trim();

export function isShowActa(text) {
  return /FINAL RESULT\s*-\s*SHOW/i.test(text);
}

export function parseShowActa(text) {
  const lines = text.split("\n").map((l) => l.trim());
  // Cabecera: "<lugar> - dd/mm/aaaa" y, justo debajo, el nombre de la prueba.
  const di = lines.findIndex((l) => /\s-\s\d{2}\/\d{2}\/\d{4}$/.test(l));
  if (di < 0 || !lines[di + 1]) return null;
  const dm = lines[di].match(/^(.*?)\s*-\s*(\d{2})\/(\d{2})\/(\d{4})$/);
  const header = {
    location: dm ? clean(dm[1]) : null,
    date: dm ? new Date(Date.UTC(+dm[4], +dm[3] - 1, +dm[2])) : null,
    eventName: clean(lines[di + 1]),
    segmentName: "Show",
    titleHint: lines[di - 1] ? clean(lines[di - 1]) : null,
  };

  const heads = [];
  lines.forEach((l, i) => {
    if (/^Rank Group Name(?: Nation)?$/i.test(l)) heads.push(i);
  });
  const details = [];
  const table = new Map();
  const final = [];
  for (let h = 0; h < heads.length; h++) {
    const from = heads[h];
    const to = h + 1 < heads.length ? heads[h + 1] - 1 : lines.length;
    // El título "GRUPO - PROGRAMA" puede ocupar varias líneas: se recoge hacia atrás
    // hasta el nombre de la prueba (que se repite arriba en cada página) o la fecha.
    const stop = (l) => !l || /^Verified/i.test(l) || l.toLowerCase() === header.eventName.toLowerCase() || l === lines[di];
    const parts = [];
    for (let k = from - 1; k >= 0 && !stop(lines[k]) && parts.length < 4; k--) parts.unshift(lines[k]);
    const heading = clean(parts.join(" "));
    const cut = heading.indexOf(" - ");
    const name = clean(cut > 0 ? heading.slice(0, cut) : heading).replace(/\\+$/, "").trim();
    const program = cut > 0 ? clean(heading.slice(cut + 3)) : null;
    const chunk = lines.slice(from, to);
    const joined = chunk.join("\n");
    const rn = joined.match(/Deductions(\d+)(?:\s+([A-Z]{3})\b)?/);
    const tt = joined.match(/(\d+\.\d\d)\s+(-?\d+\.\d\d)\s+(\d+\.\d\d)/);
    if (!rn || !tt) continue;
    const components = [];
    let judgeCount = 0;
    for (const l of chunk) {
      const m = l.match(/^((?:\d+\.\d\d\s+)+)(\d+\.\d\d)([A-Za-z][A-Za-z\/ ]*?)\s+(\d+(?:\.\d+)?)$/);
      if (!m) continue;
      const judges = m[1].trim().split(/\s+/).map(Number);
      judgeCount = Math.max(judgeCount, judges.length);
      components.push({ name: clean(m[3]), factor: Number(m[4]), judges, score: Number(m[2]) });
    }
    if (!components.length) continue;
    const pcs = Number(tt[1]);
    const ded = Number(tt[2]);
    const total = Number(tt[3]);
    details.push({
      name,
      program,
      judgeCount,
      elements: [],
      baseTotal: 0,
      qoeTotal: 0,
      components,
      tes: 0,
      pcs,
      ded,
      total,
    });
    table.set(name, { rank: Number(rn[1]), country: rn[2] || "ESP", club: null });
    final.push({ rank: Number(rn[1]), points: total, name, origin: rn[2] || "ESP" });
  }
  return { header, details, table, final };
}
