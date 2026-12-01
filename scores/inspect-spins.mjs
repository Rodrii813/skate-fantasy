// Solo LEE la base de Scores: lista cada posición de pirueta con su valor base y
// las categorías en las que aparece, para poder poner nombre a las posiciones difíciles
// (Biellmann, split...) a partir del valor base.
//   node --import tsx scores/inspect-spins.mjs
import fs from "node:fs";
if (!process.env.SCORES_DATABASE_URL) {
  try {
    for (const line of fs.readFileSync(new URL("./.env", import.meta.url), "utf8").split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Z_]+)\s*=\s*"?([^"\r\n]*)"?\s*$/);
      if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
    }
  } catch {}
}
if (!process.env.SCORES_DATABASE_URL) { console.error("Falta SCORES_DATABASE_URL."); process.exit(1); }
const { PrismaClient } = await import("./generated/client/index.js");
const db = new PrismaClient();
try {
  const rows = await db.segmentResult.findMany({ select: { detail: true, entry: { select: { event: { select: { category: true, discipline: true } } } } } });
  const m = new Map();
  for (const r of rows) {
    const cat = r.entry.event.category || "?";
    for (const e of r.detail?.elements ?? []) {
      if (!/spin/i.test(String(e.type))) continue;
      for (const x of e.rows) {
        if (typeof x.base !== "number") continue;
        const code = String(x.code).split(" ")[0].replace(/^(No [Ll]evel)?NL/, "NL·");
        const key = `${code}|${x.base.toFixed(2)}|${(x.flags || "").trim()}`;
        const o = m.get(key) ?? { n: 0, cats: new Set() };
        o.n++; o.cats.add(cat);
        m.set(key, o);
      }
    }
  }
  const byCode = new Map();
  for (const [k, v] of m) { const [code, base, flags] = k.split("|"); (byCode.get(code) ?? byCode.set(code, []).get(code)).push({ base, flags, ...v }); }
  for (const [code, arr] of [...byCode.entries()].sort((a, b) => b[1].reduce((s, x) => s + x.n, 0) - a[1].reduce((s, x) => s + x.n, 0)).slice(0, 12)) {
    console.log(`\n${code}`);
    for (const x of arr.sort((a, b) => Number(b.base) - Number(a.base)).slice(0, 14))
      console.log(`   ${x.base}  ${x.flags.padEnd(4)} x${String(x.n).padStart(3)}  ${[...x.cats].slice(0, 4).join(", ")}`);
  }
} finally { await db.$disconnect(); }
