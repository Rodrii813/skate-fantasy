// Auditoría de FICHAS MEZCLADAS: vuelve a leer los PDFs (con el mismo lector que el importador) y comprueba, resultado
// a resultado, que el nombre escrito en el PDF es compatible con la persona a la que quedó unido en la base de datos.
// No escribe nada en la base de datos.
//
//   node --import tsx scores/audit-names.mjs "C:\Users\admin\Desktop\base de datos"
//   node --import tsx scores/audit-names.mjs "C:\Users\admin\Desktop\base de datos" --only "Trieste"      (solo competiciones que contengan ese texto)
//   node --import tsx scores/audit-names.mjs "C:\Users\admin\Desktop\base de datos" --only "Portugal|Nacional"   (varias, con |)
//
// Estructura esperada: <carpeta>/<año>/<competición>/…pdf (la carpeta de la competición es su nombre en la base de datos).
// Escribe scores/audit/names-AAAA-MM-DD.txt con dos listas:
//   [A] RESULTADOS con el nombre del PDF distinto de la ficha (p. ej. PDF "MARIA RITA GONÇALVES" unido a "MARIA INÊS GONÇALVES").
//   [B] FICHAS con varias grafías incompatibles entre sí en sus PDFs (señal de dos personas fundidas en una).
import fs from "node:fs";
import path from "node:path";
// Avisos inofensivos de pdf.js ("Warning: TT: undefined function: 32"): fuentes con instrucciones raras; no afectan al texto.
for (const k of ["log", "warn", "info"]) { const f = console[k].bind(console); console[k] = (...a) => { if (typeof a[0] === "string" && /^(Warning|Info): /.test(a[0])) return; f(...a); }; }
import { PrismaClient } from "./generated/client/index.js";
import { readAny } from "./readActa.mjs";
import { deriveEventInfo, splitTeam } from "./pdfMeta.mjs";
import { fixGrave } from "./personMatch.mjs";

const args = process.argv.slice(2);
const root = args.find((a, i) => !a.startsWith("--") && args[i - 1] !== "--only")?.replace(/["\\\s]+$/, "");
const oi = args.indexOf("--only");
const only = oi >= 0 ? new RegExp(args[oi + 1], "i") : null;
if (!root || !fs.existsSync(root)) { console.error('Uso: audit-names.mjs "carpeta base de datos" [--only "texto|texto"]'); process.exit(1); }

const STOP = new Set(["de", "da", "do", "dos", "das", "e", "del", "la", "y"]);
const norm = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const strip = (s) => String(s).replace(/^\s*(?:\d{3,}\s*-\s*)*\d{3,}\s+/, "").replace(/\s*\(\s*OPEN\s*\)/gi, "").replace(/\s*\{[^}]*\}?\s*$/, "").trim();
const toks = (s) => norm(strip(s)).replace(/[^a-z ]/g, " ").split(/\s+/).filter((t) => t && !STOP.has(t));
// Distancia de edición con transposiciones ("NIEVA" ~ "NEIVA" = 1).
function lev(a, b) {
  const m = a.length, n = b.length;
  const d = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) d[i][0] = i;
  for (let j = 0; j <= n; j++) d[0][j] = j;
  for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
  }
  return d[m][n];
}
const same = (x, y) => x === y || (Math.min(x.length, y.length) >= 5 && lev(x, y) <= 1) || (Math.min(x.length, y.length) >= 9 && lev(x, y) <= 2);
// small contenido en big (cada palabra casa con una distinta; admite erratas de 1 letra e iniciales)
function contained(small, big) {
  if (!small.length || !big.length) return false;
  const used = new Set();
  for (const t of small) {
    let k = big.findIndex((u, i) => !used.has(i) && same(t, u));
    if (k < 0) k = big.findIndex((u, i) => !used.has(i) && t.length === 1 && u[0] === t);
    if (k < 0) k = big.findIndex((u, i) => !used.has(i) && u.length === 1 && t[0] === u);
    if (k < 0) return false;
    used.add(k);
  }
  return true;
}
const compat = (a, b) => (a.length <= b.length ? contained(a, b) : contained(b, a));

function walkPdfs(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    if (e.name.startsWith("_")) continue;
    const full = path.join(dir, e.name);
    if (e.isDirectory()) walkPdfs(full, out);
    else if (/\.pdf$/i.test(e.name)) out.push(full);
  }
  return out;
}

const db = new PrismaClient();
const A = []; // resultados con nombre incompatible
const byPerson = new Map(); // personId -> { name, id, variants: Map(nombrePDF -> [dónde]) }
let rows = 0, noMatch = 0, compsMissing = [], compsDone = 0;
const noMatchBy = new Map();
try {
  for (const yearDir of fs.readdirSync(root, { withFileTypes: true }).filter((d) => d.isDirectory() && /^\d{4}$/.test(d.name))) {
    for (const compDir of fs.readdirSync(path.join(root, yearDir.name), { withFileTypes: true }).filter((d) => d.isDirectory() && !d.name.startsWith("_"))) {
      if (only && !only.test(compDir.name)) continue;
      const comp = (await db.competition.findFirst({ where: { name: compDir.name, season: yearDir.name } })) ?? (await db.competition.findFirst({ where: { name: compDir.name } }));
      if (!comp) { compsMissing.push(`${yearDir.name}/${compDir.name}`); continue; }
      const entries = await db.entry.findMany({ where: { event: { competitionId: comp.id } }, include: { person: true, partner: true, event: true, results: { include: { segment: true } } } });
      const ids = [...new Set(entries.flatMap((e) => [e.personId, e.partnerId].filter(Boolean)))];
      const aliasBy = new Map();
      for (const a of await db.personAlias.findMany({ where: { personId: { in: ids } } })) aliasBy.set(a.personId, [...(aliasBy.get(a.personId) || []), a.alias]);
      const variants = (p) => (p ? [p.name, ...(aliasBy.get(p.id) || [])].map(toks) : []);
      const byEvent = new Map();
      for (const e of entries) byEvent.set(e.event.name, [...(byEvent.get(e.event.name) || []), e]);

      console.error(`… ${yearDir.name}/${compDir.name}`);
      compsDone++;
      for (const file of walkPdfs(path.join(root, yearDir.name, compDir.name))) {
        let r;
        try { r = await readAny(file); } catch { continue; }
        if (r.kind === "final" || r.kind === "skip" || !r.actas) continue;
        for (const p of r.actas) {
          const { header, details, table } = p;
          const info = deriveEventInfo(header.eventName);
          if (["Show", "Precision", "Quartets"].includes(info.discipline)) continue; // equipos: no son personas
          const noSplit = p.noSplit || ["Free Skating", "Inline Free Skating", "Solo Dance"].includes(info.discipline);
          const evEntries = byEvent.get(header.eventName) || [];
          for (const d of details) {
            rows++;
            const t = table.get(d.name) || {};
            const nm = strip(fixGrave(d.name, t.country));
            const [nameA, nameB] = noSplit ? [nm] : splitTeam(nm);
            const hit = evEntries.filter((e) => e.results.some((x) => x.segment.name === header.segmentName && Math.abs((x.total ?? -99) - d.total) < 0.006));
            const where = `${comp.name} · ${header.eventName} · ${header.segmentName} · puesto ${t.rank ?? "?"} · ${d.total}`;
            if (!hit.length) {
              noMatch++;
              const k = comp.name; if (!noMatchBy.has(k)) noMatchBy.set(k, []);
              noMatchBy.get(k).push(`${header.eventName} · ${header.segmentName} · ${nm} · ${d.total}`);
              continue;
            }
            // Si hay varias participaciones con esa nota, vale con que alguna sea compatible.
            const ta = toks(nameA), tb = nameB ? toks(nameB) : null;
            let ok = false, best = hit[0];
            for (const e of hit) {
              const vp = variants(e.person), vq = variants(e.partner);
              const a1 = vp.some((v) => compat(ta, v));
              const okE = tb ? (a1 && vq.some((v) => compat(tb, v))) || (vq.some((v) => compat(ta, v)) && vp.some((v) => compat(tb, v))) : a1;
              if (okE) { ok = true; best = e; break; }
            }
            const reg = (person, nameStr, side) => {
              if (!person) return;
              let g = byPerson.get(person.id);
              if (!g) byPerson.set(person.id, (g = { id: person.id, name: person.name, country: person.country, variants: new Map() }));
              const key = toks(nameStr).join(" ");
              if (!g.variants.has(key)) g.variants.set(key, { shown: strip(nameStr), where: [], refs: [] });
              const v = g.variants.get(key);
              v.where.push(where);
              if (!v.refs.some((r) => r.entryId === best.id && r.side === side)) v.refs.push({ entryId: best.id, side });
            };
            if (!ok) {
              A.push({ person: best.person, pdf: nm, where });
              // Un resultado "serio" (no un compulsory de 5 puntos que empata por casualidad) cuenta como grafía de esa ficha.
              if (d.total >= 20) reg(best.person, nameA, "person");
            } else if (tb) {
              // reparto de cada nombre con su persona
              const vp = variants(best.person);
              if (vp.some((v) => compat(ta, v))) { reg(best.person, nameA, "person"); reg(best.partner, nameB, "partner"); } else { reg(best.person, nameB, "person"); reg(best.partner, nameA, "partner"); }
            } else reg(best.person, nameA, "person");
          }
        }
      }
    }
  }
} finally {
  await db.$disconnect();
}

// [B] fichas con grafías incompatibles entre sí
const B = [];
for (const g of byPerson.values()) {
  const keys = [...g.variants.keys()];
  const bad = [];
  for (let i = 0; i < keys.length; i++) for (let j = i + 1; j < keys.length; j++) if (!compat(keys[i].split(" "), keys[j].split(" "))) bad.push([keys[i], keys[j]]);
  if (bad.length) B.push({ g, bad });
}

const out = [];
out.push(`AUDITORÍA DE NOMBRES · ${new Date().toISOString().slice(0, 10)} · competiciones leídas: ${compsDone} · filas de PDF: ${rows} · sin resultado equivalente en la BD: ${noMatch}`);
if (compsMissing.length) out.push(`Carpetas sin competición con ese nombre en la BD (${compsMissing.length}): ${compsMissing.join(" | ")}`);
out.push(`\n[B] FICHAS CON VARIAS PERSONAS FUNDIDAS (grafías incompatibles en sus propios PDFs): ${B.length}`);
for (const { g, bad } of B.sort((a, b) => (a.g.country || "").localeCompare(b.g.country || ""))) {
  out.push(`\n  ${g.name} [${g.country ?? "?"}] id:${g.id}`);
  for (const [k, v] of g.variants) out.push(`      "${v.shown}" ×${v.where.length}  p. ej. ${v.where[0]}`);
}
out.push(`\n[A] RESULTADOS CUYO NOMBRE EN EL PDF NO ENCAJA CON LA FICHA: ${A.length}`);
for (const x of A) out.push(`  PDF "${x.pdf}"  ->  ficha "${x.person.name}" [${x.person.country ?? "?"}] id:${x.person.id}\n      ${x.where}`);
out.push(`\n[C] FILAS DEL PDF SIN RESULTADO EQUIVALENTE EN LA BD (posible pisado/ausente), por competición:`);
for (const [c, l] of [...noMatchBy].sort((a, b) => b[1].length - a[1].length)) out.push(`  ${String(l.length).padStart(4)}  ${c}${l.length <= 6 ? "\n        " + l.join("\n        ") : "\n        " + l.slice(0, 4).join("\n        ") + "\n        …"}`);
fs.mkdirSync(new URL("./audit/", import.meta.url), { recursive: true });
// Para split-by-variant.mjs: por cada ficha mezclada, qué participaciones corresponden a cada grafía del PDF.
fs.writeFileSync(new URL("./audit/names-groups.json", import.meta.url), JSON.stringify(B.map(({ g }) => ({ id: g.id, name: g.name, country: g.country, variants: [...g.variants].map(([key, v]) => ({ key, shown: v.shown, refs: v.refs })) })), null, 1), "utf8");
const file = new URL(`./audit/names-${new Date().toISOString().slice(0, 10)}.txt`, import.meta.url);
fs.writeFileSync(file, out.join("\n"), "utf8");
console.log(out.slice(0, 1).join("\n"));
console.log(`Fichas mezcladas [B]: ${B.length} · Resultados con nombre distinto [A]: ${A.length}`);
console.log(`Informe: scores/audit/names-${new Date().toISOString().slice(0, 10)}.txt`);
