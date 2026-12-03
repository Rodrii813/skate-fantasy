// Descarga los PDFs de resultados de una competición de la web de la federación española (fep.es).
// Lista las competiciones de patinaje artístico de un año (cada una es un desplegable en la web),
// eliges el número y baja los PDFs de su apartado "Documentación" (los resultados).
//
//   node scores/fetch-fep.mjs --out "C:\Users\admin\Desktop\base de datos\2026"
//   node scores/fetch-fep.mjs --year 2025 --out "C:\Users\admin\Desktop\base de datos\2025"
//
// Opciones:
//   --year 2025     año a listar (por defecto, el actual de la web)
//   --pick 3        no preguntes: baja la competición nº 3 (puedes poner varias: --pick 3,5,8)
//   --name "Texto"  nombre de la carpeta (por defecto, el título de la web, limpio)
//   --all           baja TODOS los PDFs (también convocatorias, horarios, órdenes de salida...)
// Por defecto se queda solo con los de resultados, mirando el nombre del enlace (en "Documentación" y también
// en "Información general", donde a veces cuelgan un "RESULTADO FINAL ...").
// Es seguro repetirlo: no vuelve a bajar los PDFs que ya existen.
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline/promises";

const BASE = "https://fep.es";
const argv = process.argv.slice(2);
const flag = (n) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : null; };
const out = flag("--out");
const year = flag("--year");
const pick = flag("--pick");
const nameOpt = flag("--name");
const all = argv.includes("--all");
const incluir = /(resultad|results|final|^res\b)/i; // "RESULTADO" (singular) también: los Style Dance se llaman así
const excluir = /(orden|skating_order|^qr|convocatoria|horarios|plazas|cir\d|cartel|bulletin|brochure|dossier|saludo|maillot|circular)/i;
const esResultado = (d) => incluir.test(d.label) && !excluir.test(d.label);
if (!out) { console.error('Falta --out "carpeta donde guardar" (p.ej. la carpeta del año).'); process.exit(1); }

const decode = (s) => s.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#039;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/\s+/g, " ").trim();
const safe = (s) => s.replace(/[\\/:*?"<>|]/g, "-").replace(/\s+/g, " ").trim().slice(0, 90);

async function listCompetitions() {
  const url = `${BASE}/competiciones/patinaje-artistico`;
  const res = year
    ? await fetch(url, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: `any=${encodeURIComponent(year)}` })
    : await fetch(url);
  if (!res.ok) throw new Error(`La web respondió ${res.status}`);
  const html = await res.text();
  const rows = [];
  const re = /<div id="(\d+)" class="row [^"]*rowHighlighted[^"]*">([\s\S]*?)<\/div>\s*<\/div>\s*<div class="col-6 mt-4[\s\S]*?<p[^>]*>([\s\S]*?)<\/p>/g;
  let m;
  while ((m = re.exec(html))) {
    const block = m[2];
    const date = decode((block.match(/<\/i>\s*([^<]+)/) || [])[1] || "");
    const title = decode((block.match(/txtGris">([\s\S]*)$/) || [])[1] || "");
    rows.push({ id: m[1], date, title, place: decode(m[3].replace(/<[^>]+>/g, "")) });
  }
  return rows;
}

async function documents(id) {
  const res = await fetch(`${BASE}/ajax/competicions-resultats-ajax.php`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8" },
    body: `id=${id}`,
  });
  const html = await res.text();
  const sections = html.split(/<h6[^>]*>/i).slice(1);
  const docs = [];
  for (const sec of sections) {
    const head = decode(sec.split("</h6>")[0]).toLowerCase();
    const kind = head.startsWith("documentaci") ? "doc" : "info";
    for (const m of sec.matchAll(/<a [^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)) {
      if (!/\.pdf(\?|$)/i.test(m[1])) continue;
      docs.push({ kind, href: m[1], label: decode(m[2].replace(/<[^>]+>/g, "")) });
    }
  }
  return docs;
}

const rows = await listCompetitions();
if (!rows.length) { console.error("No he encontrado competiciones en la web."); process.exit(1); }
console.log(`\nCompeticiones${year ? " de " + year : ""} (patinaje artístico):\n`);
rows.forEach((r, i) => console.log(`${String(i + 1).padStart(3)}. ${r.date}  ${r.title}\n       ${r.place}`));

let chosen = pick;
if (!chosen) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  chosen = await rl.question("\nNúmero de la competición (varios separados por comas): ");
  rl.close();
}
const idx = chosen.split(",").map((x) => Number(x.trim()) - 1).filter((i) => rows[i]);
if (!idx.length) { console.error("No he entendido el número."); process.exit(1); }

for (const i of idx) {
  const r = rows[i];
  const docs = (await documents(r.id)).filter((d) => all || esResultado(d));
  const folder = path.join(out, safe(idx.length === 1 && nameOpt ? nameOpt : r.title));
  console.log(`\n== ${r.title}\n   ${docs.length} PDF(s) → ${folder}`);
  if (!docs.length) { console.log("   (sin documentos de resultados todavía)"); continue; }
  fs.mkdirSync(folder, { recursive: true });
  for (const d of docs) {
    const file = path.join(folder, safe(decodeURIComponent(d.href.split("/").pop().split("?")[0])));
    if (fs.existsSync(file)) { console.log(`   ya existe: ${path.basename(file)}`); continue; }
    const res = await fetch(new URL(d.href, BASE));
    if (!res.ok) { console.log(`   ERROR ${res.status}: ${d.label}`); continue; }
    fs.writeFileSync(file, Buffer.from(await res.arrayBuffer()));
    console.log(`   OK  ${path.basename(file)}   (${d.label})`);
  }
}
console.log("\nListo. Ahora importa la carpeta con import-pdf.mjs (primero sin --apply).");
