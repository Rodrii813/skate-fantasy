// Busca posibles patinadores duplicados (misma persona escrita de dos formas).
//   node --import tsx scores/find-duplicates.mjs                 (lista)
//   node --import tsx scores/find-duplicates.mjs --interactive   (te pregunta de uno en uno y une al momento)
//   --include-ignored: vuelve a enseñar también los pares que marcaste con "n".
// Las siglas de comunidad (CNT, CAT...) cuentan como ESP,.
// En el modo interactivo: 1 = une y se queda la ficha 1, 2 = une y se queda la ficha 2,
// n = no son la misma (no vuelve a preguntar), Enter = saltar, q = salir.
// Los "no" se guardan en scores/duplicates-ignored.json.
// --auto: une SOLO los pares seguros (nombre contenido en el otro, país compatible, nunca coinciden en
//   una misma prueba y cada ficha sale en un único par) y lista los demás para revisar a mano.
// País desconocido ("?") es compatible con cualquiera. Iniciales ("F") y erratas de 1 letra cuentan.
// Muestra pares con el mismo país y nombres casi iguales (mínimo 2 palabras contenidas en el otro
// o ≤2 letras de diferencia). Para unir uno: scores/merge-people.mjs
import fs from "node:fs";
import readline from "node:readline/promises";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { PrismaClient } from "./generated/client/index.js";

const interactive = process.argv.includes("--interactive");
const IGN = new URL("./duplicates-ignored.json", import.meta.url);
const ignored = new Set(fs.existsSync(IGN) ? JSON.parse(fs.readFileSync(IGN, "utf8")) : []);
const pairKey = (a, b) => [a.id, b.id].sort().join("|");
const includeIgnored = process.argv.includes("--include-ignored");
const auto = process.argv.includes("--auto");
// Siglas de comunidad española que a veces quedan como "país": cuentan como ESP / COL.
const REG = new Set(["CAT","MDR","GAL","CNT","CVA","CLE","IBA","ARA","PVA","CNR","NAV","ANL","AST","MUR","EXT","RIO","CLM","CEU","MEL"]);
const normCountry = (c) => (!c ? "?" : REG.has(c) ? "ESP" : c);

const tokenKey = (n) => n.replace(/[^a-z0-9]+/g, " ").trim().split(" ").filter(Boolean).sort();
function lev(a, b) {
  if (a === b) return 0;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length];
}

// Dos palabras "iguales": idénticas, con 1 letra de diferencia (≥5 letras) o una inicial.
const tokEq = (x, y) => x === y || (Math.min(x.length, y.length) >= 5 && lev(x, y) <= 1);
const isInit = (x, y) => (x.length === 1 && y[0] === x) || (y.length === 1 && x[0] === y);
// small está contenido en big (cada palabra de small casa con una distinta de big).
function contained(small, big) {
  const used = new Set();
  let strong = 0;
  for (const t of small) {
    let k = big.findIndex((u, i) => !used.has(i) && tokEq(t, u));
    if (k >= 0) { strong++; used.add(k); continue; }
    k = big.findIndex((u, i) => !used.has(i) && isInit(t, u));
    if (k < 0) return false;
    used.add(k);
  }
  return strong >= 2;
}

const db = new PrismaClient();
try {
  const people = await db.person.findMany({ include: { _count: { select: { entries: true, partnerEntries: true } } } });
  const c = (p) => p._count.entries + p._count.partnerEntries;
  const byCountry = new Map();
  for (const p of people) { const k = normCountry(p.country); byCountry.set(k, [...(byCountry.get(k) ?? []), p]); }
  const unknown = byCountry.get("?") ?? [];
  const groups = [...byCountry].filter(([k]) => k !== "?").map(([k, l]) => [k, l]);
  groups.push(["?", unknown]);
  const cands = []; // pares [country, a, b]
  for (const [country, list] of groups) {
    for (let i = 0; i < list.length; i++)
      for (let j = i + 1; j < list.length; j++) cands.push([country, list[i], list[j]]);
  }
  // país desconocido frente a todos los demás
  for (const u of unknown) for (const [k, l] of groups) if (k !== "?") for (const p of l) cands.push([k, u, p]);
  let n = 0;
  const pairs = [];
  for (const [country, a, b] of cands) {
    const ta = tokenKey(a.normName), tb = tokenKey(b.normName);
    const [small, big] = ta.length <= tb.length ? [ta, tb] : [tb, ta];
    const subset = small.length >= 2 && contained(small, big);
    const close = Math.min(a.normName.length, b.normName.length) >= 8 && lev(a.normName, b.normName) <= 2;
    if (!subset && !close) continue;
    if (!includeIgnored && ignored.has(pairKey(a, b))) continue;
    n++;
    const exact = small.filter((t) => big.includes(t)).length;
    pairs.push({ country, a, b, subset, exact, close });
    const real = `${a.country ?? "?"}/${b.country ?? "?"}`;
    if (!interactive && !auto) console.log(`[${country}${a.country !== b.country ? " · " + real : ""}] "${a.name}" (${c(a)})  <->  "${b.name}" (${c(b)})  ids ${a.id} ${b.id}`);
  }
  if (auto) {
    const times = new Map();
    for (const { a, b } of pairs) for (const p of [a, b]) times.set(p.id, (times.get(p.id) ?? 0) + 1);
    const evs = async (p) => new Set((await db.entry.findMany({ where: { OR: [{ personId: p.id }, { partnerId: p.id }] }, select: { eventId: true } })).map((e) => e.eventId));
    let merged = 0;
    const manual = [];
    for (const { a, b, subset, close } of pairs) {
      // Seguro: nombre contenido en el otro (con erratas de 1 letra) o casi idéntico (≤2 letras),
      // mismo país conocido, y cada ficha sale en un único par.
      const sameCountry = !!a.country && a.country === b.country;
      const multi = times.get(a.id) > 1 || times.get(b.id) > 1;
      const safe = (subset || close) && sameCountry && !multi;
      if (safe) {
        const ea = await evs(a), eb = await evs(b);
        if ([...ea].some((x) => eb.has(x))) { manual.push([a, b, "coinciden en una prueba"]); continue; }
      } else { manual.push([a, b, multi ? "ficha en varios pares" : !sameCountry ? "país distinto o desconocido" : "solo nombres parecidos"]); continue; }
      const [keep, drop] = c(a) >= c(b) ? [a, b] : [b, a];
      console.log(`UNE: "${drop.name}" -> "${keep.name}"`);
      spawnSync(process.execPath, ["--import", "tsx", fileURLToPath(new URL("./merge-people.mjs", import.meta.url)), `id:${keep.id}`, `id:${drop.id}`, "--yes"], { stdio: "inherit" });
      merged++;
    }
    console.log(`\nUnidos automáticamente: ${merged}. Para revisar a mano: ${manual.length}`);
    for (const [a, b, why] of manual) console.log(`  [${why}] "${a.name}" (${c(a)}) <-> "${b.name}" (${c(b)})  id:${a.id} id:${b.id}`);
    await db.$disconnect();
    process.exit(0);
  }
  if (!interactive) console.log(n ? `\n${n} posibles duplicados. Usa --interactive para revisarlos y unirlos de uno en uno.` : "No he encontrado duplicados probables.");
  else {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    const where = async (p) => {
      const es = await db.entry.findMany({ where: { OR: [{ personId: p.id }, { partnerId: p.id }] }, include: { event: { include: { competition: true } } }, take: 4 });
      return es.map((e) => `${e.event.competition.name} · ${e.event.name}`).join("\n      ") || "(sin participaciones)";
    };
    let i = 0;
    for (const { country, a, b } of pairs) {
      i++;
      if (!(await db.person.findUnique({ where: { id: a.id } })) || !(await db.person.findUnique({ where: { id: b.id } }))) continue; // ya unido
      console.log(`\n(${i}/${pairs.length}) [${country}${a.country !== b.country ? " · " + (a.country ?? "?") + "/" + (b.country ?? "?") : ""}]`);
      console.log(`  1) ${a.name} (${c(a)})\n      ${await where(a)}`);
      console.log(`  2) ${b.name} (${c(b)})\n      ${await where(b)}`);
      const ans = (await rl.question("  1 = unir y quedarme con la 1 · 2 = unir y quedarme con la 2 · n = no son la misma · Enter = saltar · q = salir > ")).trim().toLowerCase();
      if (ans === "q") break;
      if (ans === "n") { ignored.add(pairKey(a, b)); fs.writeFileSync(IGN, JSON.stringify([...ignored], null, 1)); }
      else if (ans === "1" || ans === "2") {
        const [keep, drop] = ans === "1" ? [a, b] : [b, a];
        spawnSync(process.execPath, ["--import", "tsx", fileURLToPath(new URL("./merge-people.mjs", import.meta.url)), `id:${keep.id}`, `id:${drop.id}`, "--yes"], { stdio: "inherit" });
      }
    }
    rl.close();
  }
} finally {
  await db.$disconnect();
}
