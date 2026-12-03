// Descarga los PDFs de una página que lista archivos (p.ej. la "Pasta de Apoio" de partistico.pt).
//   node scores/fetch-pdf-folder.mjs "<URL de la lista>" --out "<carpeta>" [--match "Campeonato"]
// --match: solo baja los PDFs cuyo nombre contiene ese texto (sin distinguir mayúsculas).
// Es seguro repetirlo: no vuelve a bajar los que ya existen.
import fs from "node:fs";
import path from "node:path";

const argv = process.argv.slice(2);
const url = argv.find((a) => /^https?:/.test(a));
const flag = (n) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : null; };
const out = flag("--out");
const match = flag("--match");
if (!url || !out) {
  console.error('Uso: fetch-pdf-folder.mjs "<URL de la lista>" --out "<carpeta>" [--match "texto"]');
  process.exit(1);
}
const get = async (u, binary) => {
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(u, { headers: { "User-Agent": "Mozilla/5.0 (RollartScores importer)" } });
      if (!r.ok) throw new Error("HTTP " + r.status);
      return binary ? new Uint8Array(await r.arrayBuffer()) : await r.text();
    } catch (e) {
      if (i === 2) throw new Error(`${u}: ${e.message}`);
      await new Promise((r) => setTimeout(r, 800 * (i + 1)));
    }
  }
};

const html = await get(url);
const links = new Map();
for (const m of html.matchAll(/href=["']([^"']+\.pdf)["']/gi)) {
  const href = new URL(m[1].replace(/&amp;/g, "&"), url).href;
  const name = decodeURIComponent(path.basename(new URL(href).pathname));
  links.set(href, name);
}
let list = [...links].map(([href, name]) => ({ href, name }));
console.log(`PDFs en la página: ${list.length}`);
if (!list.length) {
  console.error("No he encontrado ningún PDF en esa página. Comprueba que la URL es exactamente la de la barra de direcciones (sin cambiar '+' por '%2B') y que la lista se ve sin iniciar sesión.");
  process.exit(1);
}
if (match) {
  list = list.filter((f) => f.name.toLowerCase().includes(match.toLowerCase()));
  console.log(`Con "${match}" en el nombre: ${list.length}`);
}
fs.mkdirSync(out, { recursive: true });
let got = 0, had = 0;
for (const f of list) {
  const file = path.join(out, f.name);
  if (fs.existsSync(file)) { had++; continue; }
  fs.writeFileSync(file, await get(f.href, true));
  got++;
  console.log(`  descargado: ${f.name}`);
  await new Promise((r) => setTimeout(r, 150));
}
console.log(`\nListo: ${got} descargados, ${had} ya estaban, en ${out}`);
const onDisk = list.filter((f) => fs.existsSync(path.join(out, f.name))).length;
console.log(onDisk === list.length ? "Todo descargado." : `Faltan ${list.length - onDisk}: repite el comando.`);
