// Descarga los resultados de una competición de la federación portuguesa (pa.fpp.pt) para importarlos
// con import-pdf.mjs. La web da un PDF por patinador y una tabla HTML por programa; este script baja
// todos los PDFs y guarda junto a cada uno un "<archivo>.pdf.json" con nombre, club, puesto y
// clasificación final (que no vienen en el PDF).
//
//   (puedes pasar varias URLs: todas van a la misma carpeta, es decir, a la misma competición)
//   node scores/fetch-fpp.mjs https://pa.fpp.pt/Rollart/3619 --out "C:\\ruta\\base de datos\\2026\\CN Livres 2026"
//   node --import tsx scores/import-pdf.mjs "C:\\ruta\\base de datos\\2026\\CN Livres 2026" --season 2026 --circuit "Portugal" --country POR
//
// Es seguro repetirlo: no vuelve a descargar los PDFs que ya existen.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const decode = (s) =>
  s
    .replace(/<[^>]*>/g, " ")
    .replace(/&#0?39;|&rsquo;|&#8217;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&nbsp;/g, " ")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n))
    .replace(/\s+/g, " ")
    .trim();

// Filas de una página de resultados: { rank, pdf, name, club, total }
export function parseRows(html, baseUrl) {
  const rows = [];
  const parts = html.split(/<div class="player-row">/).slice(1);
  for (const part of parts) {
    const block = part.split(/<div (?:class="player-row|id="details-)/)[0];
    const spans = [...block.matchAll(/<span([^>]*)>([\s\S]*?)<\/span>/g)].map((m) => ({ attrs: m[1], inner: m[2], text: decode(m[2]) }));
    const rank = Number(spans[0]?.text);
    const nameSpan = spans.find((s) => /class="nome"/.test(s.attrs));
    const clubIdx = spans.findIndex((s) => /class="equipa"/.test(s.attrs));
    if (!rank || !nameSpan) continue;
    const total = spans.slice(clubIdx + 1).map((s) => s.text).find((t) => /^\d+(?:\.\d+)?$/.test(t));
    const href = block.match(/href="([^"]+\.pdf)"/);
    rows.push({
      rank,
      pdf: href ? new URL(href[1], baseUrl).href : null,
      name: nameSpan.text,
      club: clubIdx >= 0 ? spans[clubIdx].text : "",
      total: total != null ? Number(total) : null,
    });
  }
  return rows;
}

// Enlaces de la página de la competición: { cat, gender, seg: "1P" | "2P" | null, url }
export function parseLinks(html, baseUrl) {
  const out = new Map();
  for (const m of html.matchAll(/href="([^"]*\/Rollart\/\d+\/(\d+)\/([FM])(?:\/([12]P))?)"/g)) {
    const url = new URL(m[1], baseUrl).href;
    out.set(url, { cat: m[2], gender: m[3], seg: m[4] ?? null, url });
  }
  return [...out.values()];
}

const nameKey = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

async function main() {
  const argv = process.argv.slice(2);
  const urls = argv.filter((a) => /^https?:/.test(a));
  const oi = argv.indexOf("--out");
  const out = oi >= 0 ? argv[oi + 1] : null;
  if (!urls.length || !out) {
    console.error('Uso: fetch-fpp.mjs <https://pa.fpp.pt/Rollart/NNNN> --out "<carpeta de destino>"');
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
  for (const url of urls) await fetchOne(url, out, get);
}

async function fetchOne(url, out, get) {
  const compId = (url.match(/\/Rollart\/(\d+)/) || [])[1] ?? "x";
  const root = await get(url);
  const title = decode((root.match(/<h1[^>]*>([\s\S]*?)<\/h1>/) || [])[1] || "");
  console.log(`Competición: ${title}`);
  const links = parseLinks(root, url);
  const events = new Map();
  for (const l of links) events.set(`${l.cat}/${l.gender}`, [...(events.get(`${l.cat}/${l.gender}`) ?? []), l]);
  fs.mkdirSync(out, { recursive: true });
  let pdfs = 0, skipped = 0, missing = 0, bad = 0;
  for (const [key, ls] of events) {
    const fin = ls.find((l) => !l.seg);
    const finalMap = new Map();
    if (fin) {
      for (const r of parseRows(await get(fin.url), fin.url)) finalMap.set(nameKey(r.name), r);
    }
    for (const seg of ls.filter((l) => l.seg)) {
      const rows = parseRows(await get(seg.url), seg.url);
      const dir = path.join(out, `${compId}_${key.replace("/", "_")}_${seg.seg}`);
      fs.mkdirSync(dir, { recursive: true });
      let noPdf = 0;
      for (const r of rows) {
        if (!r.pdf) { missing++; noPdf++; continue; }
        const file = path.join(dir, path.basename(new URL(r.pdf).pathname));
        if (!fs.existsSync(file)) {
          fs.writeFileSync(file, await get(r.pdf, true));
          await new Promise((res) => setTimeout(res, 120));
          pdfs++;
        } else skipped++;
        const f = finalMap.get(nameKey(r.name));
        fs.writeFileSync(file + ".json", JSON.stringify({ name: r.name, club: r.club, rank: r.rank, total: r.total, finalRank: f?.rank ?? null, finalPoints: f?.total ?? null }));
      }
      const onDisk = fs.readdirSync(dir).filter((f) => /\.pdf$/i.test(f)).length;
      const ok = onDisk === rows.length - noPdf;
      console.log(`  ${ok ? "OK " : "REVISAR"} ${key} ${seg.seg}: ${rows.length} en la tabla, ${onDisk} PDFs en la carpeta${noPdf ? `, ${noPdf} sin PDF en la web` : ""}`);
      if (!ok) bad++;
    }
  }
  console.log(`\nDescargados ${pdfs} PDFs (${skipped} ya estaban, ${missing} filas sin PDF en la web) en ${out}`);
  console.log(bad ? `${bad} programas con diferencias: repite el comando para reintentar.` : "Todo descargado: en cada programa hay un PDF por cada fila de la tabla.");
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) await main();
