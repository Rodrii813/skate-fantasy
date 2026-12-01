// Asigna el bloque ("circuito") de la portada de Scores a competiciones ya importadas.
//   node --import tsx scores/set-circuit.mjs "España" "Campeonato de España" "Copa de España"
// El primer argumento es el circuito; los demás, textos que deben aparecer en el nombre
// de la competición (sin distinguir mayúsculas). Sin textos, solo LISTA las competiciones.
import fs from "node:fs";
if (!process.env.SCORES_DATABASE_URL) {
  try {
    for (const line of fs.readFileSync(new URL("./.env", import.meta.url), "utf8").split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Z_]+)\s*=\s*"?([^"\r\n]*)"?\s*$/);
      if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
    }
  } catch {}
}
if (!process.env.SCORES_DATABASE_URL) {
  console.error("Falta SCORES_DATABASE_URL (scores/.env o $env:SCORES_DATABASE_URL).");
  process.exit(1);
}
const [circuit, ...needles] = process.argv.slice(2);
const { PrismaClient } = await import("./generated/client/index.js");
const db = new PrismaClient();
try {
  const all = await db.competition.findMany({ orderBy: [{ season: "desc" }, { name: "asc" }] });
  if (!circuit || !needles.length) {
    for (const c of all) console.log(`${c.season}  [${c.circuit ?? "—"}]  ${c.name}`);
  } else {
    const hit = all.filter((c) => needles.some((n) => c.name.toLowerCase().includes(n.toLowerCase())));
    for (const c of hit) await db.competition.update({ where: { id: c.id }, data: { circuit } });
    console.log(`${hit.length} competición(es) → "${circuit}":`);
    for (const c of hit) console.log("  ", c.season, c.name);
  }
} finally {
  await db.$disconnect();
}
