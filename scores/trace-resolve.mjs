// Simula (SOLO LECTURA) como el importador busca la ficha de un nombre: no crea ni cambia nada.
//   node --import tsx scores/trace-resolve.mjs "Maria Rita Gonçalves" POR
import { PrismaClient } from "./generated/client/index.js";
import { normalizeName } from "../src/lib/normalizeName.ts";

const [rawName, country] = process.argv.slice(2);
if (!rawName) { console.error('Uso: trace-resolve.mjs "Nombre" [PAIS]'); process.exit(1); }
const tokenKey = (norm) => norm.replace(/[^a-z0-9]+/g, " ").trim().split(" ").filter(Boolean).sort().join(" ");
const show = (p) => `${p.name} [${p.country ?? "?"}] id:${p.id}`;

const db = new PrismaClient();
try {
  const norm = normalizeName(rawName);
  console.log(`nombre normalizado: "${norm}"   pais: ${country ?? "(ninguno)"}\n`);

  const alias = await db.personAlias.findUnique({ where: { alias: norm } });
  if (alias) {
    const p = await db.person.findUnique({ where: { id: alias.personId } });
    console.log(`1) ALIAS exacto -> ${p ? show(p) : "(ficha borrada)"}   <-- el importador usaria esta`);
  } else console.log("1) alias exacto: ninguno");

  const exact = await db.person.findMany({ where: { normName: norm } });
  console.log(`2) normName exacto: ${exact.length ? "" : "ninguno"}`);
  exact.forEach((p) => console.log("     " + show(p)));

  const all = await db.person.findMany();
  const tk = tokenKey(norm);
  const byTok = all.filter((p) => tokenKey(p.normName) === tk);
  console.log(`3) mismas palabras en otro orden: ${byTok.length ? "" : "ninguno"}`);
  byTok.forEach((p) => console.log("     " + show(p)));

  if (country) {
    const mine = tk.split(" ");
    const hits = all.filter((p) => {
      if (p.country !== country) return false;
      const theirs = tokenKey(p.normName).split(" ");
      const [small, big] = mine.length <= theirs.length ? [mine, theirs] : [theirs, mine];
      return small.length >= 2 && small.every((t) => big.includes(t));
    });
    console.log(`4) nombre parcial del mismo pais: ${hits.length} candidato(s)${hits.length === 1 ? "   <-- se uniria a esta" : hits.length > 1 ? "   (varios: se crearia ficha nueva)" : ""}`);
    hits.forEach((p) => console.log("     " + show(p)));
  }
} finally {
  await db.$disconnect();
}
