// Compara las competiciones internacionales de la web alemana (rollkunstlauf-driv.de) con tu base de datos
// y las clasifica:
//   NUEVA        no está en la base de datos            -> descargar con --all (corto + libre) e importar de cero
//   INCOMPLETA   está pero faltan cortos / style dances -> descargar (por defecto) y reimportar en su carpeta
//   COMPLETA     está y no le falta nada que se sepa
// Uso:  node --env-file=.env.local --import tsx scores/compare-driv.mjs
// Escribe scores/audit/compare-driv-AAAA-MM-DD.txt con los comandos listos para cada una.
// El emparejamiento es por fechas (solapan ±3 días) o, si la BD no tiene fechas, por año + palabras del nombre/ciudad.
// REVISA los emparejamientos dudosos (marcados con "?") antes de fiarte.
import fs from "node:fs";
import path from "node:path";
import { PrismaClient } from "./generated/client/index.js";

const BASE = "https://www.rollkunstlauf-driv.de";
const LIST = `${BASE}/ergebnisse/category/internationale-veranstaltung`;
const norm = (s) => (s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const decode = (s) => s.replace(/&amp;/g, "&").replace(/&#039;|&apos;/g, "'").replace(/&nbsp;/g, " ").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n)).replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
async function get(url) {
  for (let t = 0; t < 4; t++) {
    try { const r = await fetch(url, { headers: { "user-agent": "Mozilla/5.0 RollartScores" } }); if (r.ok) return await r.text(); if (r.status < 500) throw new Error("HTTP " + r.status); } catch (e) { if (t === 3) throw e; }
    await new Promise((r) => setTimeout(r, 1500 * (t + 1)));
  }
}
const toDate = (d, m, y) => new Date(Date.UTC(+y, +m - 1, +d));

// ── web alemana ──
const html = await get(LIST);
const links = [...new Set([...html.matchAll(/<a[^>]+href="([^"]*\/termine\/detail-1\/news\/[^"]+)"/gi)].map((m) => new URL(m[1], BASE).href))];
const driv = [];
for (const url of links) {
  try {
    const h = await get(url);
    const t = decode((h.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i) || [, url])[1]);
    const d = h.match(/(\d{2})\.(\d{2})\.(\d{4})\s*-\s*(\d{2})\.(\d{2})\.(\d{4})/) || h.match(/(\d{2})\.(\d{2})\.(\d{4})/);
    const start = d ? toDate(d[1], d[2], d[3]) : null;
    const end = d && d[6] ? toDate(d[4], d[5], d[6]) : start;
    const pdfs = [...h.matchAll(/<a[^>]+href="([^"]+\.pdf)"/gi)].length;
    driv.push({ url, title: t, start, end, year: start ? start.getUTCFullYear() : null, pdfs, slug: url.split("/").pop() });
  } catch { /* página caída */ }
}
console.log(`${driv.length} competiciones en la web alemana`);

// ── base de datos ──
const db = new PrismaClient();
const comps = await db.competition.findMany({
  include: { events: { include: { segments: { select: { name: true } }, entries: { select: { segRanks: true } } } } },
});
const SMALL = /espoir|minis|tots/i; // categorías con un solo programa: su "corto" no existe
function missingPrograms(c) {
  let n = 0;
  for (const ev of c.events) {
    if (SMALL.test(ev.name)) continue;
    const have = new Set(ev.segments.map((s) => norm(s.name)));
    const want = new Set();
    for (const e of ev.entries) if (e.segRanks && typeof e.segRanks === "object") for (const k of Object.keys(e.segRanks)) want.add(norm(k));
    if ([...want].some((k) => !have.has(k))) n++;
  }
  return n;
}
const KEY = [["europameisterschaft", "european"], ["europameisterschaft", "campeonato de europa"], ["cup of europe", "cup of europe"], ["europacup", "cup of europe"], ["weltmeisterschaft", "world championships"], ["europacup", "cup of europe"], ["europa cup", "europe cup"],
  ["artistic international series", "ais"], ["world skate games", "world skate games"], ["world cup", "world cup"], ["interland", "interland"], ["crystal tulip", "tulip"], ["burgundy", "burgundy"]];
const city = (t) => norm(t).replace(/\([a-z]{3}\)/g, "").split(/\s-\s/).pop().replace(/[^a-z ]/g, " ").trim();
const isShow = (t) => /show|precision|quartet|group/.test(norm(t));
const isCompulsory = (t) => /pflicht|compulsory/.test(norm(t));
function match(d) {
  // Un emparejamiento exige MISMA TEMPORADA + coincidir el nombre (ciudad o tipo de campeonato); las fechas solo suman confianza.
  const res = [];
  for (const c of comps) {
    if (String(c.season) !== String(d.year)) continue;
    const cn = norm(c.name), tn = norm(d.title), ct = city(d.title);
    if (isShow(d.title) !== isShow(c.name)) continue;
    if (isCompulsory(d.title) !== isCompulsory(c.name)) continue;
    // la ciudad debe aparecer en el nombre de la BD (completa, o la primera palabra si es larga)
    const first = (ct || "").split(" ")[0];
    const cityHit = !!ct && (cn.includes(ct) || (first.length > 3 && cn.includes(first)));
    // campeonatos "únicos por temporada": basta el tipo (no hace falta la ciudad)
    let typeHit = false;
    for (const [de, en] of KEY) if (tn.includes(de) && cn.includes(en)) { typeHit = true; break; }
    const serie = /artistic international|world cup|weltcup|interland|crystal|deutschland/.test(tn);
    const nameHit = serie ? cityHit : (cityHit || typeHit);
    if (!nameHit) continue;
    let dates = false;
    const cs = c.startDate, ce = c.endDate || c.startDate;
    if (cs && d.start) { const pad = 3 * 864e5; dates = cs.getTime() <= d.end.getTime() + pad && ce.getTime() >= d.start.getTime() - pad; }
    res.push({ c, dates });
  }
  // varias competiciones de la BD pueden cubrir una de la web (p. ej. AIS Reggio Emilia + Last Chance)
  if (!res.length) return null;
  // si hay varias del mismo tipo (p. ej. dos "European Championships") y fechas conocidas, quedarse con las que coinciden en fecha
  const withDates = res.filter((r) => r.dates);
  const list = withDates.length ? withDates : res;
  return { list, doubt: !withDates.length };
}

const groups = { NUEVA: [], INCOMPLETA: [], COMPLETA: [] };
for (const d of driv) {
  const m = match(d);
  if (!m) { groups.NUEVA.push({ d }); continue; }
  const miss = m.list.reduce((n, r) => n + missingPrograms(r.c), 0);
  (miss ? groups.INCOMPLETA : groups.COMPLETA).push({ d, m, miss });
}
const fmt = (d) => `${d.start ? d.start.toISOString().slice(0, 10) : "?"}  ${d.title}  [${d.pdfs} PDF]${isCompulsory(d.title) ? "  (OBLIGATORIOS)" : isShow(d.title) ? "  (SHOW/PRECISION)" : ""}`;
const cmd = (d, all) => `node scores/fetch-driv.mjs --url "${d.url}"${all ? " --all" : ""} --out "C:\\Users\\admin\\Desktop\\base de datos\\_driv"`;
const out = [`COMPARACIÓN WEB ALEMANA vs BASE DE DATOS (${new Date().toISOString().slice(0, 10)})`, ""];
out.push(`## NUEVAS: no están en la base de datos (${groups.NUEVA.length}). Descargar con --all e importar de cero`);
for (const { d } of groups.NUEVA) out.push(`  - ${fmt(d)}`, `      ${cmd(d, true)}`);
out.push("", `## INCOMPLETAS: están pero faltan cortos/style dances (${groups.INCOMPLETA.length}). Descargar y reimportar en su carpeta`);
for (const { d, m, miss } of groups.INCOMPLETA) out.push(`  - ${fmt(d)}`, `      en BD: ${m.list.map((r) => `"${r.c.name}"`).join(" + ")}${m.doubt ? "  ? sin coincidencia de fechas, revisa" : ""} · ${miss} pruebas con programa por añadir`, `      ${cmd(d, false)}`);
out.push("", `## COMPLETAS (${groups.COMPLETA.length})`);
for (const { d, m } of groups.COMPLETA) out.push(`  - ${fmt(d)}  ->  ${m.list.map((r) => `"${r.c.name}"`).join(" + ")}${m.doubt ? "  ? sin coincidencia de fechas" : ""}`);
const dir = path.join(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")), "audit");
fs.mkdirSync(dir, { recursive: true });
const file = path.join(dir, `compare-driv-${new Date().toISOString().slice(0, 10)}.txt`);
fs.writeFileSync(file, out.join("\n"));
console.log(`\nNUEVAS: ${groups.NUEVA.length} · INCOMPLETAS: ${groups.INCOMPLETA.length} · COMPLETAS: ${groups.COMPLETA.length}`);
console.log(out.join("\n"));
console.log(`\nInforme: ${file}`);
await db.$disconnect();
