// Busca posibles patinadores duplicados (misma persona escrita de dos formas).
//   node --import tsx scores/find-duplicates.mjs                 (lista)
//   node --import tsx scores/find-duplicates.mjs --interactive   (te pregunta de uno en uno y une al momento)
// En el modo interactivo: 1 = une y se queda la ficha 1, 2 = une y se queda la ficha 2,
// n = no son la misma (no vuelve a preguntar), Enter = saltar, q = salir.
// Los "no" se guardan en scores/duplicates-ignored.json.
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

const db = new PrismaClient();
try {
  const people = await db.person.findMany({ include: { _count: { select: { entries: true, partnerEntries: true } } } });
  const byCountry = new Map();
  for (const p of people) byCountry.set(p.country ?? "?", [...(byCountry.get(p.country ?? "?") ?? []), p]);
  let n = 0;
  const pairs = [];
  const c = (p) => p._count.entries + p._count.partnerEntries;
  for (const [country, list] of byCountry) {
    for (let i = 0; i < list.length; i++)
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i], b = list[j];
        const ta = tokenKey(a.normName), tb = tokenKey(b.normName);
        const [small, big] = ta.length <= tb.length ? [ta, tb] : [tb, ta];
        const subset = small.length >= 2 && small.every((t) => big.includes(t));
        const close = Math.min(a.normName.length, b.normName.length) >= 8 && lev(a.normName, b.normName) <= 2;
        if (!subset && !close) continue;
        if (ignored.has(pairKey(a, b))) continue;
        n++;
        pairs.push({ country, a, b });
        if (!interactive) console.log(`[${country}] "${a.name}" (${c(a)})  <->  "${b.name}" (${c(b)})`);
      }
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
      console.log(`\n(${i}/${pairs.length}) [${country}]`);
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
