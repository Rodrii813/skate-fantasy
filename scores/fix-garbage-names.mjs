// Limpia fichas cuyo nombre arrastra datos del acta: un decimal dentro del nombre
// ("LARA ALVES PEREIRA 14.77 16.58 - 1.00 ... Base Scores ...") o un nº de licencia delante ("78081 JOANA ...").
// NO borra nada: renombra la ficha al nombre limpio. Si ya existe otra ficha con ese nombre limpio, no las une sola:
// te imprime el comando de merge-people (por si las dos compiten en la misma prueba, que lo rechazará).
//   node --env-file=.env.local --import tsx scores/fix-garbage-names.mjs          (simula)
//   node --env-file=.env.local --import tsx scores/fix-garbage-names.mjs --yes    (renombra)
// Después, reimporta las competiciones que enseña (los resultados de esas filas pudieron leerse mal).
import { PrismaClient } from "./generated/client/index.js";
import { normalizeName } from "../src/lib/normalizeName.ts";

const yes = process.argv.includes("--yes");
const BAD = /\s\d+\.\d\d\b|\bBase Scores\b|^\s*(?:\d{3,}\s*-\s*)*\d{3,}\s+\S/;
const NUM = /^\s*(?:\d{3,}\s*-\s*)*\d{3,}\s+/;
const cleanName = (n) => n.replace(/\s+-?\s*\d+\.\d\d\b[\s\S]*$/, "").replace(NUM, "").replace(/\s+/g, " ").trim();
const db = new PrismaClient();
try {
  const people = (await db.person.findMany({ select: { id: true, name: true, country: true } })).filter((p) => BAD.test(p.name));
  console.log(`${people.length} fichas con basura en el nombre\n`);
  const comps = new Map(); const merges = []; let renamed = 0;
  for (const p of people) {
    const c = cleanName(p.name);
    const entries = await db.entry.findMany({ where: { OR: [{ personId: p.id }, { partnerId: p.id }] }, include: { event: { include: { competition: true } } } });
    for (const e of entries) { const k = `${e.event.competition.season} ${e.event.competition.name}`; comps.set(k, (comps.get(k) || 0) + 1); }
    if (!c) { console.log(`? "${p.name.slice(0, 60)}" id:${p.id}: no sé limpiarlo, míralo a mano`); continue; }
    const other = await db.person.findFirst({ where: { normName: normalizeName(c), id: { not: p.id } } });
    if (other) {
      console.log(`  unir       "${p.name.slice(0, 50)}"  ->  ${other.name} (id:${other.id})`);
      merges.push(`node --env-file=.env.local --import tsx scores/merge-people.mjs "id:${other.id}" "id:${p.id}" --name "${c}" --yes`);
    } else {
      console.log(`  renombrar  "${p.name.slice(0, 50)}${p.name.length > 50 ? "…" : ""}"  ->  ${c}   (${entries.length} participaciones)`);
      if (yes) await db.person.update({ where: { id: p.id }, data: { name: c, normName: normalizeName(c) } });
      renamed++;
    }
  }
  console.log(`\n${renamed} renombradas${yes ? "" : " (simulación: añade --yes)"}`);
  if (merges.length) console.log(`\nYa existía la ficha limpia; únelas con:\n${merges.join("\n")}`);
  console.log(`\nCompeticiones a REIMPORTAR después:`);
  for (const [k, n] of [...comps].sort()) console.log(`  ${k}  (${n})`);
} finally { await db.$disconnect(); }
