// Arregla los patinadores/equipos de campeonatos de España que se guardaron con la COMUNIDAD como país
// (CAT, CNT, MDR, GAL...) en vez de ESP, y une los duplicados que eso creó (mismo nombre exacto, sin tener en cuenta
// acentos, puntos, el orden de las palabras ni el título entre llaves de los equipos: "CPA TONA {AGAIN}" = "CPA TONA"). Usa merge-people.mjs, que se niega a unir a dos personas que compiten en el
// mismo programa de la misma prueba. Lo que no es seguro (varias fichas ESP con el mismo nombre) solo lo lista.
//   node --import tsx scores/fix-regional-country.mjs          (simula)
//   node --import tsx scores/fix-regional-country.mjs --yes    (aplica)
import { PrismaClient } from "./generated/client/index.js";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const yes = process.argv.includes("--yes");
const REG = ["CAT", "MDR", "GAL", "CNT", "CVA", "CLE", "IBA", "ARA", "PVA", "CNR", "NAV", "ANL", "AST", "MUR", "EXT", "RIO", "CLM", "CEU", "MEL"];
const isReg = (c) => REG.includes(c);
const tk = (n) => n.replace(/\{[^}]*\}/g, " ").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().split(" ").filter(Boolean).sort().join(" ");
const mergeScript = fileURLToPath(new URL("./merge-people.mjs", import.meta.url));

const db = new PrismaClient();
try {
  const people = await db.person.findMany();
  const byKey = new Map();
  for (const p of people) if (isReg(p.country) || p.country === "ESP") { const k = tk(p.name); byKey.set(k, [...(byKey.get(k) || []), p]); }
  const plan = [], review = [];
  for (const group of byKey.values()) {
    if (!group.some((p) => isReg(p.country))) continue;
    const esp = group.filter((p) => p.country === "ESP");
    if (esp.length > 1) { review.push(`${group[0].name}: ${esp.length} fichas ESP + ${group.length - esp.length} con comunidad → ${group.map((p) => `id:${p.id}[${p.country}]`).join(" ")}`); continue; }
    const main = esp[0] || group[0];
    for (const p of group) if (p.id !== main.id) plan.push({ main, drop: p });
  }
  const onlyCountry = people.filter((p) => isReg(p.country)).length;
  console.log(`Personas con comunidad como país: ${onlyCountry}`);
  console.log(`Uniones seguras (mismo nombre): ${plan.length}`);
  for (const x of plan.slice(0, 40)) console.log(`   ${x.drop.name} [${x.drop.country}] -> ${x.main.name} [${x.main.country}]`);
  if (plan.length > 40) console.log(`   … y ${plan.length - 40} más`);
  if (review.length) { console.log(`\nPara revisar a mano (${review.length}):`); review.forEach((r) => console.log("   " + r)); }
  if (!yes) { console.log("\n(Simulación: no se ha cambiado nada. Añade --yes.)"); }
  else {
    let ok = 0;
    for (const x of plan) {
      try {
        execFileSync(process.execPath, ["--import", "tsx", mergeScript, `id:${x.main.id}`, `id:${x.drop.id}`, "--yes"], { stdio: "pipe" });
        ok++;
      } catch (e) {
        const msg = String(e.stderr || e.stdout || e.message).trim().split("\n").pop();
        console.log(`   NO unida: ${x.drop.name} [${x.drop.country}] -> ${x.main.name}: ${msg}`);
      }
    }
    console.log(`\nUnidas: ${ok}/${plan.length}`);
    const pc = await db.person.updateMany({ where: { country: { in: REG } }, data: { country: "ESP" } });
    let ec = 0;
    for (const c of REG) {
      await db.entry.updateMany({ where: { country: c, club: null }, data: { club: c } });
      ec += (await db.entry.updateMany({ where: { country: c }, data: { country: "ESP" } })).count;
    }
    console.log(`País cambiado a ESP: ${pc.count} personas, ${ec} participaciones.`);
  }
} finally {
  await db.$disconnect();
}
