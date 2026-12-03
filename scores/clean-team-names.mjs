// Limpia los equipos (Show, Quartets, Precision) cuyo nombre lleva pegado el título del programa:
//   "ARTISTIC SKATING CUNIT 'NO ESSENCE'"  ->  "ARTISTIC SKATING CUNIT"
//   "AS CUNIT - WORLD AS ONE"              ->  "AS CUNIT"  (solo si ya existe una ficha con uno de los dos trozos)
// Si ya existe la ficha con el nombre limpio (mismo país) las une; si no, renombra la actual.
//   node --import tsx scores/clean-team-names.mjs          (simula)
//   node --import tsx scores/clean-team-names.mjs --yes    (aplica)
import { PrismaClient } from "./generated/client/index.js";
import { execFileSync } from "node:child_process";

const yes = process.argv.includes("--yes");
const TEAM = ["Show", "Quartets", "Precision"];
const norm = (v) => v.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim().toLowerCase();
const db = new PrismaClient();
const run = (script, a, b) => {
  try {
    execFileSync(process.execPath, ["--import", "tsx", `scores/${script}`, a, b, "--yes"], { stdio: "inherit" });
  } catch { console.log("   ⚠ falló, revísalo a mano"); }
};
try {
  const people = await db.person.findMany({ include: { entries: { include: { event: true } } } });
  const byNorm = new Map();
  for (const p of people) byNorm.set(p.normName, [...(byNorm.get(p.normName) ?? []), p]);
  const sameTeam = (p, q) => q.id !== p.id && (!p.country || !q.country || p.country === q.country);
  const isTeamOnly = (p) => p.entries.length && p.entries.every((e) => TEAM.includes(e.event.discipline));
  let done = 0, manual = 0;
  for (const p of people) {
    if (!isTeamOnly(p)) continue;
    let base = null;
    const q = p.name.match(/^(.*?)\s+['"‘“´`].*$/);
    if (q && q[1].trim().length >= 3) base = q[1].trim();
    let target = base ? (byNorm.get(norm(base)) ?? []).find((x) => sameTeam(p, x)) : null;
    if (!base && / - /.test(p.name)) {
      // "CLUB - Título del programa". Con prefijo de país ("TEAMNL - CLUB") el club es la segunda parte.
      const parts = p.name.split(/\s+-\s+/);
      base = (/^TEAM[A-Z]{2,3}$/i.test(parts[0].trim()) ? parts[1] : parts[0]).trim();
    }
    if (base) base = base.replace(/[!\s]+$/, "").trim();
    if (base && !target) target = (byNorm.get(norm(base)) ?? []).find((x) => sameTeam(p, x)) ?? null;
    if (!base) continue;
    done++;
    if (!target) byNorm.set(norm(base), [...(byNorm.get(norm(base)) ?? []), p]); // la próxima con el mismo club se une a esta
    console.log(`\n"${p.name}" [${p.country ?? "?"}] · ${p.entries.length} participaciones -> "${base}"${target ? " (se une a la ficha que ya existe)" : " (se renombra)"}`);
    if (yes) {
      if (target) run("merge-people.mjs", `id:${target.id}`, `id:${p.id}`);
      else run("rename-person.mjs", `id:${p.id}`, base);
    }
  }
  console.log(`\n${done} equipos a limpiar${manual ? `, ${manual} a mano` : ""}.${yes ? "" : " (Simulación: añade --yes para aplicar.)"}`);
} finally {
  await db.$disconnect();
}
