// Solo LEE la base de Scores y resume qué hay en los elementos (marcas, QOE, códigos).
//   node --import tsx scores/inspect-elements.mjs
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
const inc = (m, k, by = 1) => m.set(k, (m.get(k) || 0) + by);
const top = (m, n) => [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => `${k}=${v}`).join("  ");
try {
  const rows = await db.segmentResult.findMany({ select: { detail: true } });
  const marks = new Map(), flags = new Map(), types = new Map();
  const qoeByType = {}; const codes = {};
  let els = 0, multi = 0;
  for (const r of rows) {
    for (const e of r.detail?.elements ?? []) {
      els++;
      const t = String(e.type || "?");
      inc(types, t);
      if (e.rows.length > 1) multi++;
      for (const x of e.rows) {
        if (x.marks) inc(marks, x.marks);
        if (x.flags) inc(flags, x.flags);
        const q = typeof x.qoe === "number" ? x.qoe : null;
        (qoeByType[t] ??= new Map());
        inc(qoeByType[t], q == null ? "null" : String(Math.round(q)));
        (codes[t] ??= new Map());
        inc(codes[t], x.code);
      }
    }
  }
  console.log(`Resultados: ${rows.length} · elementos: ${els} · con varias filas (combos): ${multi}`);
  console.log("\nTipos de elemento:", top(types, 20));
  console.log("\nMarcas (marks):", top(marks, 20) || "(ninguna)");
  console.log("Símbolos (flags):", top(flags, 20) || "(ninguno)");
  for (const t of Object.keys(qoeByType)) {
    const q = [...qoeByType[t].entries()].sort((a, b) => Number(a[0]) - Number(b[0])).map(([k, v]) => `${k}:${v}`).join("  ");
    console.log(`\n[${t}] QOE redondeado → ${q}`);
    console.log(`   códigos más frecuentes: ${top(codes[t], 25)}`);
  }
} finally { await db.$disconnect(); }
