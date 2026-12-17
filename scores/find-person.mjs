// Busca personas por parte del nombre y enseña id, país y nº de participaciones (para usar con merge-people, split-person...).
//   node --import tsx scores/find-person.mjs "sousa" "leonor"      (todas las palabras tienen que aparecer)
//   node --import tsx scores/find-person.mjs "leonor sousa" --country POR
import { PrismaClient } from "./generated/client/index.js";
const args = process.argv.slice(2);
const ci = args.indexOf("--country");
const country = ci >= 0 ? args[ci + 1].toUpperCase() : null;
const words = args.filter((a, i) => !a.startsWith("--") && i !== ci + 1).flatMap((a) => a.split(/\s+/)).filter(Boolean);
if (!words.length) { console.error('Uso: find-person.mjs "palabra" ["otra"] [--country POR]'); process.exit(1); }
const norm = (v) => v.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const db = new PrismaClient();
try {
  const people = await db.person.findMany({ where: country ? { country } : {}, include: { _count: { select: { entries: true, partnerEntries: true } } } });
  const hit = people.filter((p) => words.every((w) => norm(p.name).includes(norm(w))));
  for (const p of hit.sort((a, b) => a.name.localeCompare(b.name))) console.log(`id:${p.id}  ${p.name} [${p.country ?? "?"}]  (${p._count.entries + p._count.partnerEntries})`);
  console.log(`\n${hit.length} personas.`);
} finally {
  await db.$disconnect();
}
