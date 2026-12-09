// Descarga los PDFs internacionales de la federación alemana (rollkunstlauf-driv.de)
// y los parte en un PDF por prueba y programa, listos para import-pdf.mjs.
//
// Uso:
//   npm i pdf-lib            (una sola vez, si no lo tienes)
//   node scores/fetch-driv.mjs --list                       lista las competiciones
//   node scores/fetch-driv.mjs --like Trieste --out "C:\...\base de datos\_driv"
//   node scores/fetch-driv.mjs --like "Ibagu" --out ... --programs "SHORT PROGRAM,STYLE DANCE"
//   node scores/fetch-driv.mjs --split fichero.pdf [fichero2.pdf ...] --out carpeta   (solo partir)
//
// Opciones:
//   --like texto      filtra por título (sin acentos ni mayúsculas); varias separadas por "|"
//   --year 2024       filtra por año del título/fecha
//   --out carpeta     destino (por defecto ./driv-out). Crea <out>/<año>/<competición>/
//   --programs a,b    programas a guardar (por defecto SHORT PROGRAM, STYLE DANCE, COMPULSORY DANCE:
//                     los libres ya los tienes de los PDF "FINAL")
//   --all             guarda todos los programas (también FREE PROGRAM / FREE DANCE)
//   --keep-final      guarda también los "FINAL" (normalmente ya los tienes)
//   --raw             guarda además el PDF original de la web en <out>/_raw/ (para revisar PDFs que mezclan competiciones)
//   --url https://...  descarga solo esa competición (la URL la da compare-driv.mjs)
//   --list            solo lista, no descarga
import fs from "node:fs";
import path from "node:path";
import { PDFDocument } from "pdf-lib";
import { getDocumentProxy } from "unpdf";

const BASE = "https://www.rollkunstlauf-driv.de";
const LIST = `${BASE}/ergebnisse/category/internationale-veranstaltung`;

const args = process.argv.slice(2);
const opt = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const has = (k) => args.includes(k);
const norm = (s) => (s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const out = opt("--out") || "driv-out";
const wantProg = opt("--programs") ? opt("--programs").split(",").map((s) => s.trim().toUpperCase())
  : has("--all") ? null : ["SHORT PROGRAM", "STYLE DANCE", "COMPULSORY DANCE"];
const keepFinal = has("--keep-final");

const safe = (s) => s.replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim();
const decode = (s) => s.replace(/&amp;/g, "&").replace(/&#039;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&nbsp;/g, " ")
  .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n)).replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();

async function get(url, bin = false) {
  for (let t = 0; t < 4; t++) {
    try {
      const r = await fetch(url, { headers: { "user-agent": "Mozilla/5.0 RollartScores" } });
      if (r.ok) return bin ? Buffer.from(await r.arrayBuffer()) : await r.text();
      if (r.status < 500) throw new Error(`HTTP ${r.status}`);
    } catch (e) { if (t === 3) throw e; }
    await new Promise((r) => setTimeout(r, 1500 * (t + 1)));
  }
}

// ── listado de competiciones ───────────────────────────────────────────────
async function listEvents() {
  const html = await get(LIST);
  const ev = [];
  const re = /<a[^>]+href="([^"]*\/termine\/detail-1\/news\/[^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
  let m; const seen = new Set();
  while ((m = re.exec(html))) {
    const url = new URL(m[1], BASE).href;
    if (seen.has(url)) continue; seen.add(url);
    ev.push({ url, slug: url.split("/").pop() });
  }
  return ev;
}

async function eventInfo(e) {
  const html = await get(e.url);
  const h1 = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
  e.title = h1 ? decode(h1[1]) : e.slug;
  const d = html.match(/(\d{2})\.(\d{2})\.(\d{4})\s*-\s*(\d{2})\.(\d{2})\.(\d{4})/) || html.match(/(\d{2})\.(\d{2})\.(\d{4})/);
  e.year = d ? d[3] : (e.title.match(/20\d\d/) || [""])[0] || "sin-año";
  e.pdfs = [...html.matchAll(/<a[^>]+href="([^"]+\.pdf)"[^>]*>([\s\S]*?)<\/a>/gi)]
    .map((x) => ({ url: new URL(decode(x[1]), BASE).href, label: decode(x[2]) }))
    .filter((p, i, a) => a.findIndex((q) => q.url === p.url) === i);
  return e;
}

// ── partir un PDF multi-prueba ─────────────────────────────────────────────
const EVENT_RE = /((?:Inline Free Skating|Free Skating|Solo Dance|Couple Dance|Pairs Promotional|Pairs|Precision|Quartets|Show)(?:\s+(?:Ladies|Men))?(?:\s+(?:Seniores|Juniores|Cadets|Youth|Infantil|Juvenil|Alevin|Benjamin|Large Groups|Small Groups|Groups|[A-Za-z]+))?(?:\s+(?:Intermediate|Basic|Advanced|Elite))?)/;
const KINDS = ["Short Program", "Free Program", "Style Dance", "Free Dance", "Compulsory Dance"];

async function pageTexts(buf) {
  const pdf = await getDocumentProxy(new Uint8Array(buf));
  const res = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    const p = await pdf.getPage(i);
    const tc = await p.getTextContent();
    res.push(tc.items.map((x) => x.str).join(" ").replace(/\s+/g, " "));
  }
  return res;
}

// Si el PDF mezcla varias competiciones, el título de cada página lo dice (p. ej. "ASWC 2022 - 1° semi final - ..." o "Trofeo Sedmak - ...").
const COMP_RES = [
  [/Trofeo\s+Sedmak/i, () => "Trofeo Sedmak"],
  [/International German Cup/i, () => "International German Cup"],
  [/Ranglistenwettbewerb/i, () => "Ranglistenwettbewerb"],
  [/Artistic World Cup\s+(\d)\s+Semifinal[\s\S]{0,0}/i, (m, head) => `ASWC ${(head.match(/\d\d\/\d\d\/(\d{4})/) || [])[1] || ""} - ${m[1]} semifinal`.replace("  ", " ")],
  [/ASWC\s+(\d{4})\s*-\s*(\d)\S*\s*semi\s*final/i, (m) => `ASWC ${m[1]} - ${m[2]} semifinal`],
  [/AWC\s+(\d{4})[^|]{0,40}?semi\s*final/i, (m) => `AWC ${m[1]} semifinal`],
];
const normEv = (s) => s.replace(/\bSenior\b/g, "Seniores").replace(/\bJunior\b/g, "Juniores");

export async function splitPdf(buf) {
  const texts = await pageTexts(buf);
  const src = await PDFDocument.load(buf);
  let cur = null, comp = ""; const groups = new Map();
  texts.forEach((t, i) => {
    const head = t.slice(0, 500);
    for (const [re, f] of COMP_RES) { const mm = head.match(re); if (mm) { comp = f(mm, head); break; } }
    // el nombre de la competición puede contener "Pairs"/"Solo Dance" (p. ej. "Cup of Europe Free & Pairs Roccaraso", "PULA Solo Dance"):
    // el evento real viene después de la fecha
    const dm = head.match(/\d{2}\/\d{2}\/\d{4}(?:\s+\d\d:\d\d(?::\d\d)?)?\s*/);
    const m = (dm ? head.slice(dm.index + dm[0].length) : head).match(EVENT_RE);
    if (!m && cur && /FINAL RESULT/i.test(head)) cur = { ev: cur.ev, kind: "FINAL" };
    else if (!m && cur && /Pl\.\s*Name\s+CD 1/i.test(head)) cur = { ev: cur.ev, kind: "?" };
    if (m) {
      const ev = normEv(m[1].replace(/\s+/g, " ").trim());
      const k = KINDS.find((x) => new RegExp(x, "i").test(head));
      const kind = k ? k.toUpperCase() : /FINAL RESULT/i.test(head) ? "FINAL" : cur ? cur.kind : "?";
      cur = { ev, kind };
    }
    if (!cur) return;
    const key = `${comp}|${cur.kind} ${cur.ev}`;
    if (!groups.has(key)) groups.set(key, { ...cur, comp, pages: [] });
    groups.get(key).pages.push(i);
  });
  const files = [];
  for (const [key, g] of groups) {
    const doc = await PDFDocument.create();
    (await doc.copyPages(src, g.pages)).forEach((p) => doc.addPage(p));
    files.push({ name: `${safe(`${g.kind} ${g.ev}`)}.pdf`, kind: g.kind, ev: g.ev, comp: g.comp, pages: g.pages.length, bytes: await doc.save() });
  }
  return files;
}

function saveSplit(files, dir0) {
  let n = 0;
  const comps = new Set(files.filter((f) => f.comp).map((f) => f.comp));
  if (comps.size) console.log(`   (competiciones detectadas en el PDF: ${[...comps].join(" + ")}; cada una en su subcarpeta)`);
  for (const f of files) {
    const dir = f.comp ? path.join(dir0, safe(f.comp)) : dir0;
    fs.mkdirSync(dir, { recursive: true });
    if (f.kind === "FINAL" && !keepFinal) continue;
    if (f.kind === "?") continue;
    if (wantProg && !wantProg.includes(f.kind)) continue;
    fs.writeFileSync(path.join(dir, f.name), f.bytes);
    n++; console.log(`   + ${f.name} (${f.pages} pág.)`);
  }
  return n;
}

// ── main ───────────────────────────────────────────────────────────────────
if (has("--split")) {
  const i = args.indexOf("--split");
  const fl = args.slice(i + 1).filter((a) => /\.pdf$/i.test(a));
  for (const f of fl) {
    console.log(`\n${f}`);
    saveSplit(await splitPdf(fs.readFileSync(f)), out);
  }
  process.exit(0);
}

const one = opt("--url");
let events = one ? [{ url: one, slug: one.split("/").pop() }] : await listEvents();
console.log(`${events.length} competiciones en el listado`);
const likes = (opt("--like") || "").split("|").map(norm).filter(Boolean);
const year = opt("--year");
const info = [];
for (const e of events) {
  // filtro rápido por slug antes de pedir la página
  if (likes.length && !likes.some((l) => norm(e.slug).includes(l.replace(/\s+/g, "-")) || norm(e.slug).includes(l))) {
    try { await eventInfo(e); } catch { continue; }
    if (!likes.some((l) => norm(e.title).includes(l))) continue;
  } else { try { await eventInfo(e); } catch (err) { console.log("  ✗", e.url, err.message); continue; } }
  if (year && e.year !== year) continue;
  info.push(e);
}
console.log(`${info.length} coinciden\n`);
for (const e of info) console.log(`• ${e.year}  ${e.title}  [${e.pdfs.length} PDF]`);
if (has("--list")) process.exit(0);

let total = 0;
for (const e of info) {
  console.log(`\n=== ${e.year} ${e.title}`);
  const dir = path.join(out, e.year, safe(e.title));
  for (const p of e.pdfs) {
    try {
      console.log(`  ↓ ${p.label || path.basename(p.url)}`);
      const buf = await get(p.url, true);
      if (has("--raw")) { const rd = path.join(out, "_raw", e.year, safe(e.title)); fs.mkdirSync(rd, { recursive: true }); fs.writeFileSync(path.join(rd, path.basename(new URL(p.url).pathname)), buf); }
      const files = await splitPdf(buf);
      if (!files.length) { console.log("   (sin pruebas reconocidas)"); continue; }
      // secciones con competición propia en la web (p. ej. "Last Chance") → su propia carpeta, para no pisar los PDFs de la Finale
      const lc = /last\s*chance/i.test(p.label || "");
      total += saveSplit(files, lc ? `${dir} - Last Chance` : dir);
    } catch (err) { console.log("   ✗", err.message); }
  }
}
console.log(`\nListo: ${total} PDFs en ${path.resolve(out)}`);
console.log("Importa con: node --env-file=.env.scores --import tsx scores/import-pdf.mjs \"<carpeta>\" --circuit \"World Skate\" --season <año> --apply");
