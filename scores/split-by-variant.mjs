// Separa de una ficha mezclada las participaciones cuyo PDF usa una grafía concreta (según audit-names.mjs).
// Ejemplo: la ficha "MARIA INÊS GONÇALVES" tiene resultados de "MARIA RITA GONÇALVES" -> se pasan a otra ficha.
//   1) node --import tsx scores/split-by-variant.mjs "id:FICHA"                                 (lista las grafías que tiene y cuántas participaciones)
//   2) node --import tsx scores/split-by-variant.mjs "id:FICHA" --variant rita --new "MARIA RITA GONÇALVES"          (simula)
//      node --import tsx scores/split-by-variant.mjs "id:FICHA" --variant rita --into id:OTRA_FICHA --yes           (aplica, pasándolas a una ficha que ya existe)
// --variant acepta varias palabras separadas por coma: se eligen las grafías que contienen TODAS ("pereira,americo"). Con --exact, solo la grafía que sea exactamente esas palabras ("diogo,silva").
// Las grafías movidas quedan como alias de la ficha destino, así los próximos imports caen en el sitio correcto.
// Necesita scores/audit/names-groups.json (lo crea audit-names.mjs).
import fs from "node:fs";
import { PrismaClient } from "./generated/client/index.js";
import { normalizeName } from "../src/lib/normalizeName.ts";

const args = process.argv.slice(2);
const flag = (n) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : null; };
const yes = args.includes("--yes");
const from = args.find((a, i) => !a.startsWith("--") && !["--variant", "--new", "--into"].includes(args[i - 1]));
if (!from) { console.error('Uso: split-by-variant.mjs "id:FICHA" [--variant palabra[,palabra]] [--new "Nombre" | --into id:OTRA] [--yes]'); process.exit(1); }
const file = new URL("./audit/names-groups.json", import.meta.url);
if (!fs.existsSync(file)) { console.error("Falta scores/audit/names-groups.json: ejecuta antes audit-names.mjs."); process.exit(1); }
const groups = JSON.parse(fs.readFileSync(file, "utf8"));
const id = from.replace(/^id:/, "").trim();
const g = groups.find((x) => x.id === id);
if (!g) { console.error(`La ficha ${id} no aparece como mezclada en la última auditoría.`); process.exit(1); }
const norm = (v) => v.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

console.log(`${g.name} [${g.country ?? "?"}] id:${g.id}`);
for (const v of g.variants) console.log(`   "${v.shown}"  ×${v.refs.length}`);
const vw = flag("--variant");
if (!vw) { console.log('\nPara separar: --variant palabra[,palabra] --new "Nombre" (o --into id:OTRA) [--yes]'); process.exit(0); }
const words = vw.split(",").map((w) => norm(w.trim())).filter(Boolean);
// --exact: la grafía tiene que ser EXACTAMENTE esas palabras (en ese orden); si no, basta con que las contenga.
const picked = g.variants.filter((v) => (args.includes("--exact") ? v.key === words.join(" ") : words.every((w) => v.key.split(" ").includes(w))));
if (!picked.length) { console.error(`Ninguna grafía contiene ${words.join(" + ")}.`); process.exit(1); }
const refs = [...new Map(picked.flatMap((v) => v.refs).map((r) => [r.entryId + r.side, r])).values()];
console.log(`\nSe mueven ${refs.length} participaciones (grafías: ${picked.map((v) => '"' + v.shown + '"').join(", ")}).`);

const db = new PrismaClient();
try {
  const entries = await db.entry.findMany({ where: { id: { in: refs.map((r) => r.entryId) } }, include: { event: { include: { competition: true } } } });
  const byId = new Map(entries.map((e) => [e.id, e]));
  for (const r of refs) { const e = byId.get(r.entryId); if (e) console.log(`   - ${e.event.competition.name} · ${e.event.name}${r.side === "partner" ? " (como pareja)" : ""}`); }
  let target = null;
  const into = flag("--into");
  const newName = flag("--new");
  if (into) {
    target = await db.person.findUnique({ where: { id: into.replace(/^id:/, "").trim() } });
    if (!target) { console.error("La ficha de destino no existe."); process.exit(1); }
    console.log(`\nDestino: ${target.name} [${target.country ?? "?"}] id:${target.id}`);
  } else if (newName) console.log(`\nDestino: ficha NUEVA "${newName}" [${g.country ?? "?"}]`);
  else { console.error("\nIndica --new \"Nombre\" o --into id:OTRA."); process.exit(1); }
  // Choques: el destino ya tiene participación en esa prueba.
  if (target) {
    for (const r of refs.filter((x) => x.side === "person")) {
      const e = byId.get(r.entryId);
      const c = e && (await db.entry.findUnique({ where: { eventId_personId: { eventId: e.eventId, personId: target.id } } }));
      if (c) { console.error(`\nChoque: ${target.name} ya tiene participación en ${e.event.competition.name} · ${e.event.name}. No se cambia nada.`); process.exit(1); }
    }
  }
  if (!yes) { console.log("\n(Simulación: no se ha cambiado nada. Añade --yes.)"); process.exit(0); }
  if (!target) {
    const src = await db.person.findUnique({ where: { id: g.id } });
    target = await db.person.create({ data: { name: newName, normName: normalizeName(newName), country: g.country ?? null, gender: src?.gender ?? null } });
  }
  for (const r of refs) {
    if (!byId.get(r.entryId)) continue;
    await db.entry.update({ where: { id: r.entryId }, data: r.side === "person" ? { personId: target.id } : { partnerId: target.id } });
  }
  for (const v of picked) {
    const alias = normalizeName(v.shown);
    if (alias && alias !== target.normName) await db.personAlias.upsert({ where: { alias }, create: { personId: target.id, alias }, update: { personId: target.id } });
  }
  console.log(`\nHecho. Destino id:${target.id}. Revalida la caché y vuelve a pasar la auditoría para comprobarlo.`);
} finally {
  await db.$disconnect();
}
