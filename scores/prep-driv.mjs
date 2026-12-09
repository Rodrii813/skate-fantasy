// Organiza los PDFs descargados con fetch-driv.mjs: copia cada competición a su carpeta final
//   <base>\<año>\<Nombre limpio>\   y te imprime el comando de importación (simulación y --apply).
//
//   node scores/prep-driv.mjs --base "C:\Users\admin\Desktop\base de datos" --list      (qué encuentra, sin copiar)
//   node scores/prep-driv.mjs --base "..." --only 3                                      (copia solo la nº 3)
//   node scores/prep-driv.mjs --base "..."                                               (copia todas)
// Busca las fuentes en las carpetas <base>\_driv*; si hay varias descargas de la misma competición usa la más reciente.
import fs from "node:fs";
import path from "node:path";

const args = process.argv.slice(2);
const opt = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const base = opt("--base") || ".";
const only = opt("--only");
const listOnly = args.includes("--list");
// no se copian: niveles Basic/Intermediate y Promotional (el Inline SÍ se importa; y lo que pases con --skip "Tots,Minis")
const skipExtra = (opt("--skip") || "").split(",").map((x) => x.trim()).filter(Boolean);
const EXCLUDE = new RegExp(["Promotional", "Intermediate", "Basic", ...skipExtra].join("|"), "i");
const norm = (s) => (s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

// year = año de la carpeta, key = texto del nombre de la carpeta de origen, sub = subcarpeta (si hay varias competiciones en el mismo PDF)
const COMPS = [
  { year: 2022, key: "Trieste",       sub: "ASWC 2022",              name: "AWC 2022 - 1st Semifinal Trieste",        circuit: "World Skate" },
  { year: 2022, key: "Series Finale", sub: "",                       name: "AIS Final Göttingen 2022",                circuit: "World Skate" },
  { year: 2022, key: "Roccaraso",     sub: "",                       name: "Cup of Europe 2022 - Roccaraso",          circuit: "World Skate Europe" },
  { year: 2022, key: "Bergen op Zoom",sub: "",                       name: "Cup of Europe Dance 2022 - Bergen op Zoom", circuit: "World Skate Europe" },
  { year: 2022, key: "Andorra",       sub: "",                       name: "European Championships 2022 - Andorra",   circuit: "World Skate Europe" },
  { year: 2023, key: "Mierlo",        sub: "",                       name: "Interland Cup 2023 - Mierlo",             circuit: "International" },
  { year: 2023, key: "Pula",          sub: "",                       name: "Cup of Europe 2023 - Pula",               circuit: "World Skate Europe" },
  { year: 2024, key: "Brasilia",      sub: "",                       name: "AIS Brasilia 2024",                       circuit: "World Skate" },
  { year: 2024, key: "Moerkapelle",   sub: "",                       name: "Crystal Tulip Cup 2024 - Moerkapelle",    circuit: "International" },
  { year: 2024, key: "Bonn",          sub: "",                       name: "Interland Cup 2024 - Bonn",               circuit: "International" },
  { year: 2025, key: "Moerkapelle",   sub: "",                       name: "Crystal Tulip Cup 2025 - Moerkapelle",    circuit: "International" },
  { year: 2025, key: "Zurich",        sub: "",                       name: "Interland Cup 2025 - Zürich",             circuit: "International" },
  { year: 2025, key: "Deutschland-Pokal", sub: "International German Cup", name: "International German Cup 2025 - Göttingen", circuit: "International" },
];

// todas las carpetas con PDFs directamente dentro, bajo <base>\_driv*
function dirsWithPdfs(root) {
  const out = [];
  const walk = (d, depth) => {
    let ents; try { ents = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
    const pdfs = ents.filter((e) => e.isFile() && /\.pdf$/i.test(e.name));
    if (pdfs.length) out.push({ dir: d, pdfs: pdfs.map((e) => path.join(d, e.name)) });
    if (depth < 5) ents.filter((e) => e.isDirectory()).forEach((e) => walk(path.join(d, e.name), depth + 1));
  };
  walk(root, 0);
  return out;
}
const roots = fs.readdirSync(base, { withFileTypes: true }).filter((e) => e.isDirectory() && /^_driv/i.test(e.name) && !/^_raw$/i.test(e.name)).map((e) => path.join(base, e.name));
const all = roots.flatMap(dirsWithPdfs).filter((d) => !d.dir.includes(`${path.sep}_raw${path.sep}`));
const mtime = (d) => Math.max(...d.pdfs.map((f) => fs.statSync(f).mtimeMs));

COMPS.forEach((c, i) => {
  if (only && +only !== i + 1) return;
  const cands = all.filter((d) => {
    const p = norm(d.dir);
    if (!p.includes(`${path.sep}${c.year}${path.sep}`)) return false;
    if (!p.includes(norm(c.key))) return false;
    const leaf = norm(path.basename(d.dir));
    if (c.sub) return leaf.startsWith(norm(c.sub));
    return !/(aswc|sedmak|international german cup|ranglistenwettbewerb)/.test(leaf);   // la carpeta "madre" sin subcarpeta
  });
  console.log(`\n${String(i + 1).padStart(2)}. ${c.name}${c.optional ? "  (opcional)" : ""}`);
  if (!cands.length) { console.log("    ✗ no encuentro la carpeta de origen (¿falta descargarla?)"); return; }
  cands.sort((a, b) => mtime(b) - mtime(a));
  const src = cands[0];
  const skipped = src.pdfs.filter((f) => EXCLUDE.test(path.basename(f)));
  src.pdfs = src.pdfs.filter((f) => !EXCLUDE.test(path.basename(f)));
  if (skipped.length) console.log(`    (descartados ${skipped.length}: ${skipped.map((f) => path.basename(f, ".pdf")).join(", ")})`);
  const dest = path.join(base, String(c.year), c.name);
  console.log(`    origen: ${src.dir}  (${src.pdfs.length} PDF)`);
  console.log(`    destino: ${dest}`);
  if (listOnly) return;
  fs.mkdirSync(dest, { recursive: true });
  for (const f of src.pdfs) fs.copyFileSync(f, path.join(dest, path.basename(f)));
  console.log(`    ✓ copiados ${src.pdfs.length} PDFs`);
  console.log(`    simulación: node --env-file=.env.local --import tsx scores/import-pdf.mjs "${dest}" --circuit "${c.circuit}" --season ${c.year}`);
  console.log(`    aplicar:    añade --apply al mismo comando`);
});
