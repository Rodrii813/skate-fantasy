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
    const r = await readAny(f);
    if (r.kind === "skip") {
      row.estado = r.useless ? "inútil" : (r.support || /live results/.test(r.reason)) ? "apoyo (se ignora)" : "no reconocido"; row.detalle = r.reason; row.mover = r.useless;
    } else if (r.kind === "final") {
      row.estado = "clasificación final"; row.detalle = `${r.final.header.eventName} · ${r.final.rows.length} filas${r.final.revised ? " · REVISED" : ""}`;
    } else {
      row.estado = "acta";
      const warns = [];
      row.detalle = r.actas.map((a) => {
        const d = a.details.length;
        const ranks = [...a.table.values()].map((v) => v.rank).filter((x) => x != null);
        if (new Set(ranks).size < ranks.length) warns.push(`${a.header.eventName}: puestos repetidos`);
        if (a.final.length) {
          const fk = new Set(a.final.map((x) => nameKey(x.name)));
          const miss = a.details.filter((x) => !fk.has(nameKey(x.name))).length;
          if (miss) warns.push(`${a.header.eventName}: ${miss} sin clasificación final`);
        }
        if (a.details.some((x) => /\s-\s|['"]/.test(x.name) && /Show|Quartet|Precision/i.test(a.header.eventName))) warns.push(`${a.header.eventName}: equipo con título pegado`);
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
