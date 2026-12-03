// Revisa TODOS los PDFs de una carpeta con el mismo lector que el importador y te dice, uno por uno, si se
// leen bien, si no valen para nada o si fallan. No toca la base de datos.
//
//   node --import tsx scores/audit-pdfs.mjs "C:\Users\admin\Desktop\base de datos"            (solo informa)
//   node --import tsx scores/audit-pdfs.mjs "C:\Users\admin\Desktop\base de datos" --move     (mueve los inútiles)
//   node --import tsx scores/audit-pdfs.mjs "…\base de datos\2022" --only "World Skate"      (solo una parte)
//
// Escribe audit-report.csv dentro de la carpeta. --move NO borra nada: los PDFs que no sirven (órdenes de salida,
// horarios, figuras obligatorias, inscripciones y copias idénticas) pasan a "_no_validos", con su misma ruta, por
// si quieres recuperarlos. Lo que no se reconoce o da error NUNCA se mueve: te lo lista para revisarlo.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { readAny } from "./readActa.mjs";
import { nameKey } from "./pdfMeta.mjs";

const args = process.argv.slice(2);
const root = args.find((a, i) => !a.startsWith("--") && args[i - 1] !== "--only")?.replace(/["\\\s]+$/, "");
const move = args.includes("--move");
const oi = args.indexOf("--only");
const only = oi >= 0 ? args[oi + 1].toLowerCase() : null;
if (!root || !fs.existsSync(root)) { console.error('Uso: audit-pdfs.mjs "carpeta" [--move] [--only "texto"]'); process.exit(1); }

const JUNK = "_no_validos";
function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    if (e.name === JUNK) continue;
    const full = path.join(dir, e.name);
    if (e.isDirectory()) walk(full, out);
    else if (/\.pdf$/i.test(e.name)) out.push(full);
  }
  return out;
}
let files = walk(root);
if (only) files = files.filter((f) => path.relative(root, f).toLowerCase().includes(only));
console.log(`${files.length} PDFs en ${root}${only ? ` (filtro "${only}")` : ""}\n`);

const compOf = (f) => path.dirname(path.relative(root, f));
const rows = [];
const seen = new Map(); // carpeta|hash -> primer archivo
const t0 = Date.now();
let n = 0;
for (const f of files) {
  n++;
  if (n % 25 === 0) console.log(`  … ${n}/${files.length} (${Math.round((Date.now() - t0) / 1000)} s)`);
  const rel = path.relative(root, f);
  const row = { carpeta: compOf(f), archivo: path.basename(f), estado: "", detalle: "", aviso: "", mover: false };
  try {
    const hash = crypto.createHash("sha256").update(fs.readFileSync(f)).digest("hex");
    const k = compOf(f) + "|" + hash;
    if (seen.has(k)) {
      row.estado = "duplicado"; row.detalle = "idéntico a " + path.basename(seen.get(k)); row.mover = true;
      rows.push(row); continue;
    }
    seen.set(k, f);
    row.hash = hash;
    const r = await readAny(f);
    if (r.kind === "skip") {
      row.estado = r.useless ? "inútil" : (r.support || /live results/.test(r.reason)) ? "apoyo (se ignora)" : "no reconocido"; row.detalle = r.reason; row.mover = r.useless;
    } else if (r.kind === "final") {
      row.hint = (r.final.header.titleHint || "").trim();
      row.date = r.final.header.date ? new Date(r.final.header.date) : null;
      row.estado = "clasificación final"; row.detalle = `${r.final.header.eventName} · ${r.final.rows.length} filas${r.final.revised ? " · REVISED" : ""}`;
    } else {
      row.estado = "acta";
      row.hint = (r.actas[0]?.header?.titleHint || "").trim();
      row.date = r.actas[0]?.header?.date ? new Date(r.actas[0].header.date) : null;
      row.keys = r.actas.map((a) => `${a.header.eventName}|${a.header.segmentName}`);
      const warns = [];
      row.detalle = r.actas.map((a) => {
        const d = a.details.length;
        const ranks = [...a.table.values()].map((v) => v.rank).filter((x) => x != null);
        if (new Set(ranks).size < ranks.length) warns.push(`${a.header.eventName}: puestos repetidos`);
        if (a.final.length) {
          const base = (n) => (/Show|Quartet|Precision/i.test(a.header.eventName) ? n.replace(/\s+['"‘“´`].*$/, "").replace(/\s+-\s+.*$/, "") : n);
          const fk = new Set(a.final.map((x) => nameKey(base(x.name))));
          const miss = a.details.filter((x) => !fk.has(nameKey(base(x.name)))).length;
          if (miss) warns.push(`${a.header.eventName}: ${miss} sin clasificación final`);
        }
        if (!a.header.date) warns.push(`${a.header.eventName}: sin fecha`);
        return `${a.header.eventName} · ${a.header.segmentName} (${d})`;
      }).join(" | ");
      row.aviso = [...new Set(warns)].join("; ");
    }
  } catch (e) {
    row.estado = "ERROR"; row.detalle = String(e.message || e).slice(0, 160);
  }
  rows.push(row);
}

// ---- resumen por carpeta
const byDir = new Map();
for (const r of rows) {
  const d = byDir.get(r.carpeta) || { total: 0 };
  d.total++;
  d[r.estado] = (d[r.estado] || 0) + 1;
  if (r.aviso) d.avisos = (d.avisos || 0) + 1;
  byDir.set(r.carpeta, d);
}
console.log("\nRESUMEN POR CARPETA");
for (const [d, v] of [...byDir].sort((a, b) => a[0].localeCompare(b[0]))) {
  const { total, avisos, ...rest } = v;
  console.log(`  ${d || "."}: ${total} PDFs · ` + Object.entries(rest).map(([k, x]) => `${x} ${k}`).join(", ") + (avisos ? ` · ${avisos} con aviso` : ""));
}

// ---- lo que hay que mirar
const problems = rows.filter((r) => r.estado === "ERROR" || r.estado === "no reconocido");
if (problems.length) {
  console.log(`\nPARA REVISAR (${problems.length}): no se han podido leer o no se reconocen`);
  for (const r of problems.slice(0, 60)) console.log(`  [${r.estado}] ${r.carpeta}\\${r.archivo}${r.detalle ? " — " + r.detalle : ""}`);
  if (problems.length > 60) console.log(`  … y ${problems.length - 60} más (están todos en audit-report.csv)`);
}
const warned = rows.filter((r) => r.aviso);
if (warned.length) {
  console.log(`\nAVISOS (${warned.length}):`);
  for (const r of warned.slice(0, 40)) console.log(`  ${r.carpeta}\\${r.archivo} — ${r.aviso}`);
  if (warned.length > 40) console.log(`  … y ${warned.length - 40} más (en audit-report.csv)`);
}

// ---- el mismo PDF en carpetas de competiciones distintas, y fechas que no cuadran con su carpeta
// (p. ej. un PDF de Buenos Aires, 05/04, dentro de la carpeta de Reggio Emilia, junio): falsea la fecha de la competición.
const DAY = 86400000;
const medianDate = (d) => {
  const ts = rows.filter((r) => r.carpeta === d && r.date).map((r) => r.date.getTime()).sort((a, b) => a - b);
  return ts.length ? ts[Math.floor(ts.length / 2)] : null;
};
const byHash = new Map();
for (const r of rows) if (r.hash && r.estado !== "duplicado") byHash.set(r.hash, [...(byHash.get(r.hash) || []), r]);
for (const g of byHash.values()) {
  const dirsOf = new Set(g.map((r) => r.carpeta));
  if (dirsOf.size < 2) continue;
  // el que no es de su carpeta: el más alejado de la mediana de fechas de su carpeta
  const scored = g.map((r) => ({ r, off: r.date && medianDate(r.carpeta) != null ? Math.abs(r.date.getTime() - medianDate(r.carpeta)) / DAY : 0 }));
  scored.sort((a, b) => b.off - a.off);
  const wrong = scored[0];
  console.log(`\nMISMO PDF EN VARIAS CARPETAS: ${g.map((r) => r.carpeta + "\\" + r.archivo).join("  /  ")}`);
  if (wrong.off > 30) {
    console.log(`   -> el de "${wrong.r.carpeta}" tiene una fecha ${Math.round(wrong.off)} días fuera de su carpeta: sobra ahí.`);
    wrong.r.estado = "fuera de su carpeta"; wrong.r.detalle = "mismo PDF que el de otra competición, con fecha que no encaja"; wrong.r.mover = true;
  } else console.log("   (no sé cuál sobra: revísalo a mano)");
}
for (const r of rows) {
  if (!r.date || r.mover || r.estado === "duplicado") continue;
  const m = medianDate(r.carpeta);
  if (m != null && Math.abs(r.date.getTime() - m) / DAY > 45) console.log(`\nFECHA ATÍPICA: ${r.carpeta}\\${r.archivo} (${r.date.toISOString().slice(0, 10)}) está a más de 45 días del resto de su carpeta`);
}

// ---- dos competiciones mezcladas en una carpeta (p. ej. "World Cup Final" y "World Cup Final - Last Chance")
// Señal: la misma prueba y programa sale en dos PDFs distintos de la misma carpeta. Al importarlas juntas,
// la segunda pisa a la primera (mismo patinador, mismo programa).
const splitPlan = []; // { carpeta, hint, suffix, files:[row] }
const dirs = new Set(rows.map((r) => r.carpeta));
for (const d of dirs) {
  const inDir = rows.filter((r) => r.carpeta === d && r.estado !== "duplicado");
  const byKey = new Map();
  for (const r of inDir) for (const k of r.keys || []) byKey.set(k, [...(byKey.get(k) || []), r]);
  // Choque real: mismo programa en PDFs distintos Y con títulos de competición distintos. Un PDF por patinador
  // (Taça de Portugal, Dança...) repite prueba y título, y no es un choque.
  const clash = [...byKey.entries()].filter(([, v]) => new Set(v.map((x) => x.archivo)).size > 1 && new Set(v.map((x) => (x.hint || "").toLowerCase()).filter(Boolean)).size > 1);
  if (!clash.length) continue;
  const hints = new Map();
  for (const r of inDir) if (r.hint) hints.set(r.hint.toLowerCase(), (hints.get(r.hint.toLowerCase()) || 0) + 1);
  const modal = [...hints.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || "";
  const minority = new Set();
  for (const [, v] of clash) for (const r of v) if (r.hint && r.hint.toLowerCase() !== modal) minority.add(r.hint.toLowerCase());
  console.log(`\nCOLISIÓN en ${d}: ${clash.length} pruebas/programas aparecen en 2 PDFs (dos competiciones mezcladas, una pisa a la otra).`);
  for (const [k, v] of clash.slice(0, 5)) console.log(`   ${k.replace("|", " · ")}: ${v.map((x) => x.archivo + " [" + (x.hint || "?") + "]").join("  /  ")}`);
  for (const h of minority) {
    // Solo se separa de forma automática cuando el título extra se limita a ampliar el principal
    // ("World Cup Final" -> "World Cup Final - Last Chance"). Títulos distintos (categorías A/B de un mismo
    // campeonato, o dos campeonatos con nombres sin relación) se dejan a mano.
    if (!modal || !h.startsWith(modal)) { console.log(`   (títulos distintos sin relación: "${h}" — revísalo a mano, no se separa solo)`); continue; }
    const orig = inDir.find((r) => (r.hint || "").toLowerCase() === h)?.hint || h;
    const suffix = (h.startsWith(modal) ? orig.slice(modal.length) : orig).replace(/^[\s\-–:]+/, "").replace(/[\\/:*?"<>|]/g, "").trim() || "otra";
    const files = inDir.filter((r) => (r.hint || "").toLowerCase() === h);
    splitPlan.push({ carpeta: d, suffix, files });
    console.log(`   -> los ${files.length} PDFs con el título "${h}" pasarían a la carpeta "${path.basename(d)} - ${suffix}"`);
  }
}
if (splitPlan.length && !args.includes("--split")) console.log("\nPara separarlos añade --split (mueve los PDFs a una carpeta hermana; no borra nada).");
if (splitPlan.length && args.includes("--split")) {
  for (const sp of splitPlan) {
    const dest = path.join(root, path.dirname(sp.carpeta), `${path.basename(sp.carpeta)} - ${sp.suffix}`);
    fs.mkdirSync(dest, { recursive: true });
    for (const r of sp.files) {
      try { fs.renameSync(path.join(root, r.carpeta, r.archivo), path.join(dest, r.archivo)); } catch (e) { console.log(`  no se pudo mover ${r.archivo}: ${e.message}`); }
    }
    console.log(`  Separados ${sp.files.length} PDFs en ${dest}`);
  }
}

// ---- mover inútiles
const junk = rows.filter((r) => r.mover);
console.log(`\nInútiles (órdenes de salida, horarios, figuras, inscripciones, duplicados): ${junk.length}`);
if (junk.length && !move) console.log("  Para apartarlos a la carpeta _no_validos añade --move (no borra nada).");
if (move) {
  let moved = 0;
  for (const r of junk) {
    const from = path.join(root, r.carpeta, r.archivo);
    const to = path.join(root, JUNK, r.carpeta, r.archivo);
    try { fs.mkdirSync(path.dirname(to), { recursive: true }); fs.renameSync(from, to); moved++; } catch (e) { console.log(`  no se pudo mover ${r.archivo}: ${e.message}`); }
  }
  console.log(`  Movidos ${moved} a ${path.join(root, JUNK)}`);
}

// ---- CSV
const q = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
const csv = ["carpeta,archivo,estado,detalle,aviso", ...rows.map((r) => [r.carpeta, r.archivo, r.estado, r.detalle, r.aviso].map(q).join(","))].join("\n");
fs.writeFileSync(path.join(root, "audit-report.csv"), "\uFEFF" + csv);
console.log(`\nInforme completo: ${path.join(root, "audit-report.csv")} (ábrelo con Excel)`);
console.log(`Hecho en ${Math.round((Date.now() - t0) / 1000)} s.`);
process.exit(0);
