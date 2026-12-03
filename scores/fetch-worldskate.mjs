// Descarga los PDFs de resultados de una competición de la web de World Skate
// (https://www.worldskate.org/artistic/results.html). Lista las competiciones con un número, eliges
// una (o varias) y baja todos los PDFs de su página a una carpeta.
//
//   node scores/fetch-worldskate.mjs --out "C:\Users\admin\Desktop\base de datos\2025"
//
// Opciones:
//   --year 2025      solo lista las competiciones cuyo nombre contiene ese año
//   --pick 8         no preguntes: baja la nº 8 (varias: --pick 3,5,8)
//   --name "Texto"   nombre de la carpeta (por defecto, el título de la web, limpio)
//   --match "final"  solo baja los PDFs cuyo nombre contiene ese texto
//   --all            baja también los "skating order"/horarios (por defecto se saltan)
// Entra en las subcarpetas de cada competición (GROUPS, PRECISION, FREE SKATING...).
// Es seguro repetirlo: no vuelve a bajar los PDFs que ya existen.
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline/promises";

const BASE = "https://www.worldskate.org";
const argv = process.argv.slice(2);
const flag = (n) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : null; };
const out = flag("--out");
const year = flag("--year");
const pick = flag("--pick");
const nameOpt = flag("--name");
const match = flag("--match");
const all = argv.includes("--all");
if (!out) { console.error('Falta --out "carpeta donde guardar" (p.ej. la carpeta del año).'); process.exit(1); }

const decode = (s) => s.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/\s+/g, " ").trim();
const safe = (s) => s.replace(/[\\/:*?"<>|]/g, "-").replace(/\s+/g, " ").trim().slice(0, 90);
const get = (url) => fetch(url, { headers: { "User-Agent": "Mozilla/5.0 (RollartScores importer)" } });

const html = await (await get(`${BASE}/artistic/results.html`)).text();
let comps = [];
const seen = new Set();
for (const m of html.matchAll(/<a [^>]*href="([^"]*\/artistic\/results\/category\/[^"?#]+\.html)"[^>]*>([\s\S]*?)<\/a>/gi)) {
  const href = new URL(decode(m[1]), BASE).href;
  const title = decode(m[2].replace(/<[^>]+>/g, ""));
  if (!title || seen.has(href)) continue;
  seen.add(href);
  comps.push({ href, title });
}
if (year) comps = comps.filter((c) => c.title.includes(year));
if (!comps.length) { console.error("No he encontrado competiciones."); process.exit(1); }
console.log("\nCompeticiones de World Skate (artistic):\n");
comps.forEach((c, i) => console.log(`${String(i + 1).padStart(3)}. ${c.title}`));

let chosen = pick;
if (!chosen) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  chosen = await rl.question("\nNúmero de la competición (varios separados por comas): ");
  rl.close();
}
const idx = chosen.split(",").map((x) => Number(x.trim()) - 1).filter((i) => comps[i]);
if (!idx.length) { console.error("No he entendido el número."); process.exit(1); }

const compHrefs = new Set(comps.map((c) => c.href));
const EXCLUDE = /skating order|starting order|start order|order of go|schedule/i;

// Recorre la página de la competición y sus subcarpetas (GROUPS, PRECISION, ...) y junta los PDFs.
async function crawl(url, depth, visited, docs, trail) {
  if (visited.has(url) || visited.size > 60) return;
  visited.add(url);
  const page = await (await get(url)).text();
  for (const m of page.matchAll(/<a [^>]*href="([^"]*[?&]download=[^"]+)"[^>]*>([\s\S]*?)<\/a>/gi)) {
    const href = new URL(decode(m[1]), BASE).href;
    if (docs.some((d) => d.href === href)) continue;
    docs.push({ href, label: decode(m[2].replace(/<[^>]+>/g, "")), trail });
  }
  if (depth >= 3) return;
  for (const m of page.matchAll(/<a [^>]*href="([^"]*\/artistic\/results\/category\/[^"?#]+\.html)"[^>]*>([\s\S]*?)<\/a>/gi)) {
    const href = new URL(decode(m[1]), BASE).href;
    if (visited.has(href) || compHrefs.has(href)) continue;
    const title = decode(m[2].replace(/<[^>]+>/g, "")) || "sub";
    console.log(`   ↳ subcarpeta: ${title}`);
    await crawl(href, depth + 1, visited, docs, [...trail, title]);
  }
}

for (const i of idx) {
  const c = comps[i];
  const docs = [];
  console.log(`\n== ${c.title}`);
  await crawl(c.href, 0, new Set(), docs, []);
  const sel = match ? docs.filter((d) => d.label.toLowerCase().includes(match.toLowerCase())) : docs;
  const folder = path.join(out, safe(idx.length === 1 && nameOpt ? nameOpt : c.title));
  console.log(`   ${sel.length} PDF(s) → ${folder}`);
  if (!sel.length) continue;
  fs.mkdirSync(folder, { recursive: true });
  for (const d of sel) {
    const res = await get(d.href);
    if (!res.ok) { console.log(`   ERROR ${res.status}: ${d.label}`); continue; }
    const cd = res.headers.get("content-disposition") || "";
    const fn = (cd.match(/filename\*?=(?:UTF-8'')?"?([^";]+)"?/i) || [])[1];
    const base = fn ? decodeURIComponent(fn) : `${d.label}.pdf`;
    if (!all && (EXCLUDE.test(base) || EXCLUDE.test(d.label))) { console.log(`   salto (no es de resultados): ${base}`); continue; }
    // Si dos subcarpetas tienen un PDF con el mismo nombre, antepone la subcarpeta.
    let name = safe(base);
    if (!/\.pdf$/i.test(name)) name += ".pdf";
    let file = path.join(folder, name);
    if (fs.existsSync(file) && d.trail.length) file = path.join(folder, safe(`${d.trail.join(" - ")} - ${name}`));
    if (fs.existsSync(file)) { console.log(`   ya existe: ${path.basename(file)}`); continue; }
    fs.writeFileSync(file, Buffer.from(await res.arrayBuffer()));
    console.log(`   OK  ${path.basename(file)}`);
  }
}
console.log("\nListo. Ahora importa la carpeta con import-pdf.mjs (primero sin --apply).");
