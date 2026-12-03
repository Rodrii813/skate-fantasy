// Busca equipos (Show, Quartets, Precision) cuyo nombre lleva el título del programa pegado
// ("ARIA - ARTISTIC SKATING CUNIT"). Para cada uno sugiere el club y, si ya existe una ficha con
// ese nombre, el comando para unirlos.
//   node --import tsx scores/find-team-titles.mjs
import { PrismaClient } from "./generated/client/index.js";

const TEAM = ["Show", "Quartets", "Precision"];
const norm = (v) => v.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim().toLowerCase();
const db = new PrismaClient();
try {
  const people = await db.person.findMany({ include: { entries: { include: { event: { include: { competition: true } } } } } });
  const byNorm = new Map();
  for (const p of people) byNorm.set(p.normName, [...(byNorm.get(p.normName) ?? []), p]);
  let n = 0;
  for (const p of people) {
    if (!p.name.includes(" - ") || !p.entries.length) continue;
    if (!p.entries.every((e) => TEAM.includes(e.event.discipline))) continue;
    n++;
    const parts = p.name.split(/\s+-\s+/);
    console.log(`\n"${p.name}" [${p.country ?? "?"}]  ·  ${p.entries.map((e) => e.event.competition.name).join(" | ")}`);
    for (const guess of [parts[parts.length - 1], parts[0]]) {
      const same = (byNorm.get(norm(guess)) ?? []).filter((x) => x.id !== p.id);
      if (same.length) console.log(`   club probable "${guess}" ya existe: node --import tsx scores/merge-people.mjs "id:${same[0].id}" "id:${p.id}" --yes`);
    }
    if (!parts.slice(0).some((g) => (byNorm.get(norm(g)) ?? []).some((x) => x.id !== p.id))) console.log("   no hay otra ficha con ese club: déjala o dime cómo se llama el club para renombrarla.");
  }
  console.log(n ? `\n${n} equipos con título en el nombre.` : "No hay equipos con título en el nombre.");
} finally {
  await db.$disconnect();
}
