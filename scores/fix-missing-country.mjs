// Pone el país a las personas que no lo tienen. Orden de fiabilidad:
//   1) el país que traen SUS PROPIOS resultados (Entry.country) si es siempre el mismo (o ≥80 %);
//   2) si no hay país en los resultados: el país del campeonato (Campeonato Nacional -> POR, Campeonato de España -> ESP,
//      Campionato Italiano -> ITA, Nacional Colombia -> COL), solo si todos sus resultados apuntan al mismo.
// El resto (equipos, sin pistas, o con varios países) se lista para revisar a mano con set-person-country.mjs.
//   node --import tsx scores/fix-missing-country.mjs            (solo informa)
//   node --import tsx scores/fix-missing-country.mjs --apply    (guarda)
import fs from "node:fs";
import { PrismaClient } from "./generated/client/index.js";

const apply = process.argv.includes("--apply");
const REG = new Set(["CAT","MDR","GAL","CNT","CVA","CLE","IBA","ARA","PVA","CNR","NAV","ANL","AST","MUR","EXT","RIO","CLM","CEU","MEL"]);
const nc = (c) => (!c ? null : REG.has(c) ? "ESP" : c);
const HINTS = [
  [/Colombia/i, "COL"],
  [/Campeonato Nacional|Taça de Portugal|Taca de Portugal|CN Livres/i, "POR"],
  [/Campeonato de Espa|Trofeo Nacional|Open de Espa/i, "ESP"],
  [/Campionato Italiano/i, "ITA"],
];
const hint = (name) => HINTS.find(([re]) => re.test(name))?.[1] ?? null;
const TEAM = new Set(["Show", "Precision", "Quartets"]);

const db = new PrismaClient();
const byEntry = [], byComp = [], unresolved = [];
let teams = 0, total = 0;
try {
  const people = await db.person.findMany({
    where: { OR: [{ country: null }, { country: "" }] },
    include: {
      entries: { include: { event: { include: { competition: true } } } },
      partnerEntries: { include: { event: { include: { competition: true } } } },
    },
  });
  for (const p of people) {
    total++;
    const all = [...p.entries, ...p.partnerEntries];
    if (!all.length) { unresolved.push({ p, why: "sin participaciones", comps: [] }); continue; }
    if (all.every((e) => TEAM.has(e.event.discipline))) { teams++; continue; }
    const cnt = new Map();
    for (const e of all) { const c = nc(e.country); if (c) cnt.set(c, (cnt.get(c) || 0) + 1); }
    const comps = [...new Set(all.map((e) => e.event.competition.name))];
    const top = [...cnt].sort((a, b) => b[1] - a[1])[0];
    if (top && top[1] / [...cnt.values()].reduce((a, b) => a + b, 0) >= 0.8) { byEntry.push({ p, country: top[0], n: all.length }); continue; }
    const hs = new Set(all.map((e) => hint(e.event.competition.name)));
    if (!cnt.size && hs.size === 1 && !hs.has(null)) { byComp.push({ p, country: [...hs][0], comps }); continue; }
    unresolved.push({ p, why: cnt.size ? "varios países en sus resultados: " + [...cnt].map(([c, n]) => `${c}×${n}`).join(" ") : "sin país en los resultados ni pista en la competición", comps });
  }
  console.log(`Personas sin país: ${total} · equipos/shows (se ignoran): ${teams}`);
  console.log(`  Se pueden asignar por el país de sus resultados: ${byEntry.length}`);
  console.log(`  Se pueden asignar por el campeonato (nacional): ${byComp.length}`);
  console.log(`  Quedan para revisar a mano: ${unresolved.length}`);
  const lines = [];
  lines.push("== POR PAÍS DE SUS RESULTADOS", ...byEntry.map((x) => `${x.country}  ${x.p.name}  (${x.n})  id:${x.p.id}`));
  lines.push("", "== POR CAMPEONATO NACIONAL", ...byComp.map((x) => `${x.country}  ${x.p.name}  ${x.comps.slice(0, 2).join(" | ")}  id:${x.p.id}`));
  lines.push("", "== A MANO (node --import tsx scores/set-person-country.mjs \"id:XXXX\" PAÍS --yes)", ...unresolved.map((x) => `${x.p.name}  [${x.why}]  ${x.comps.slice(0, 2).join(" | ")}  id:${x.p.id}`));
  fs.mkdirSync(new URL("./audit/", import.meta.url), { recursive: true });
  const f = new URL(`./audit/sin-pais-${new Date().toISOString().slice(0, 10)}.txt`, import.meta.url);
  fs.writeFileSync(f, lines.join("\n"), "utf8");
  console.log(`Detalle: scores/audit/sin-pais-${new Date().toISOString().slice(0, 10)}.txt`);
  if (!apply) console.log("\n(Simulación: no se ha cambiado nada. Añade --apply.)");
  else {
    for (const x of [...byEntry, ...byComp]) await db.person.update({ where: { id: x.p.id }, data: { country: x.country } });
    console.log(`\nPaís asignado a ${byEntry.length + byComp.length} personas. Revalida la caché.`);
  }
} finally {
  await db.$disconnect();
}
