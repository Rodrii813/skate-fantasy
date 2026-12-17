// Revisa que el nombre normalizado (normName) de cada ficha coincida con su nombre, y lo corrige.
// Un normName mal puesto hace que el importador confunda fichas (p. ej. dos fichas con el mismo normName).
//   node --import tsx scores/fix-normnames.mjs            (simula: solo lista)
//   node --import tsx scores/fix-normnames.mjs --apply    (corrige)
import { PrismaClient } from "./generated/client/index.js";
import { normalizeName } from "../src/lib/normalizeName.ts";

// OJO: normName es la CLAVE CORTA con la que el importador reconoce a la persona; es normal que sea mas corta
// que el nombre visible. NO se corrige en masa. Solo se cambian las fichas indicadas con --ids.
//   node --import tsx scores/fix-normnames.mjs --apply --ids id1,id2
const apply = process.argv.includes("--apply");
const idsArg = process.argv.indexOf("--ids");
const only = new Set(idsArg >= 0 ? (process.argv[idsArg + 1] || "").split(",").map((s) => s.replace(/^id:/, "").trim()).filter(Boolean) : []);
if (apply && !only.size) { console.error("Con --apply hay que indicar las fichas: --ids id1,id2 (no se corrige en masa)."); process.exit(1); }
const db = new PrismaClient();
try {
  const people = await db.person.findMany();
  const bad = people.filter((p) => p.normName !== normalizeName(p.name));
  console.log(`Fichas: ${people.length}. Con normName incorrecto: ${bad.length}\n`);

  // normNames que quedarian tras corregir, para detectar choques con otra ficha del mismo pais.
  const future = new Map();
  for (const p of people) {
    const nn = bad.includes(p) ? normalizeName(p.name) : p.normName;
    const k = `${nn}|${p.country ?? ""}`;
    future.set(k, [...(future.get(k) || []), p]);
  }

  let fixed = 0, skipped = 0;
  for (const p of bad) {
    const nn = normalizeName(p.name);
    const clash = (future.get(`${nn}|${p.country ?? ""}`) || []).filter((x) => x.id !== p.id);
    const tag = clash.length ? `  !! CHOCA con ${clash.map((c) => `${c.name} id:${c.id}`).join(", ")}` : "";
    console.log(`${p.name} [${p.country ?? "?"}] id:${p.id}\n   normName guardado: "${p.normName}"  ->  correcto: "${nn}"${tag}`);
    if (clash.length) { skipped++; continue; }
    if (apply && only.has(p.id)) { await db.person.update({ where: { id: p.id }, data: { normName: nn } }); fixed++; }
  }
  console.log(`\n${apply ? `Corregidas: ${fixed}.` : "Simulacion: no se ha cambiado nada. Añade --apply para corregir."}${skipped ? ` Sin tocar por choque (revisar a mano con merge-people): ${skipped}.` : ""}`);
} finally {
  await db.$disconnect();
}
