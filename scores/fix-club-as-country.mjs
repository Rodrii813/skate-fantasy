// Arregla una competición nacional en la que las siglas del club (GNA, FCA...) se guardaron como país.
// Pone el país correcto en la participación y en las personas, y pasa las siglas a "club".
// Si ya existe otra ficha de la misma persona con el país correcto, no la toca: te da el comando de unión.
//   node --import tsx scores/fix-club-as-country.mjs "Campeonato Nacional de Dança 2026" --country POR          (simula)
//   node --import tsx scores/fix-club-as-country.mjs "Campeonato Nacional de Dança 2026" --country POR --yes    (aplica)
import { PrismaClient } from "./generated/client/index.js";

const args = process.argv.slice(2);
const yes = args.includes("--yes");
const ci = args.indexOf("--country");
const country = ci >= 0 ? args[ci + 1] : null;
const compName = args.find((a, i) => !a.startsWith("--") && i !== ci + 1);
if (!compName || !country) {
  console.error('Uso: fix-club-as-country.mjs "Competición" --country POR [--yes]');
  process.exit(1);
}
const tok = (n) => n.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().split(" ").filter(Boolean).sort();
const subset = (a, b) => {
  const [s, big] = a.length <= b.length ? [a, b] : [b, a];
  return s.length >= 2 && s.every((t) => big.includes(t));
};

const db = new PrismaClient();
try {
  const comp = await db.competition.findFirst({ where: { name: compName } });
  if (!comp) { console.error(`No existe "${compName}".`); process.exit(1); }
  const entries = await db.entry.findMany({ where: { event: { competitionId: comp.id }, NOT: { country } }, include: { person: true, partner: true } });
  console.log(`Participaciones con país distinto de ${country}: ${entries.length}`);
  const all = await db.person.findMany();
  const handled = new Set();
  for (const e of entries) {
    for (const p of [e.person, e.partner].filter(Boolean)) {
      if (handled.has(p.id) || p.country === country || !p.country) continue;
      handled.add(p.id);
      const twin = all.filter((q) => q.id !== p.id && q.country === country && subset(tok(q.name), tok(p.name)));
      if (twin.length) {
        console.log(`UNIR: ${p.name} [${p.country}] ya existe como ${twin.map((q) => q.name).join(" / ")} [${country}]:`);
        console.log(`   node --import tsx scores/merge-people.mjs "id:${twin[0].id}" "id:${p.id}" --yes`);
      } else {
        console.log(`país de ${p.name}: ${p.country} -> ${country}`);
        if (yes) await db.person.update({ where: { id: p.id }, data: { country } });
      }
    }
    if (yes) await db.entry.update({ where: { id: e.id }, data: { country, club: e.club ?? e.country ?? null } });
  }
  console.log(yes ? "\nHecho. Si salieron líneas UNIR, ejecuta esos comandos." : "\n(Simulación: no se ha cambiado nada. Añade --yes.)");
} finally {
  await db.$disconnect();
}
