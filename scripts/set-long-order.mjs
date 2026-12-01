// Orden de salida manual del Largo (Free Dance) = inverso a la clasificación
// del Style Dance, con grupos de calentamiento: 4 + 4 + 5 (los 5 mejores al final).
//   node scripts/set-long-order.mjs            → simula (no escribe)
//   node scripts/set-long-order.mjs --apply    → guarda startOrderLong y warmupGroupLong
import { PrismaClient } from "@prisma/client";

const APPLY = process.argv.includes("--apply");
// Clasificación del Style Dance Solo Dance Men Juniores (acta oficial).
const RANKING = [
  "JESHUA FOLLECO", "LUCA BUONINCONTRO", "FELIPE TOZATO", "FIDEL BOPA SITOKA", "FRANCISCO GONÇALVES",
  "ABRAMO ROCCA", "JACOBO VIERA BALANTA", "IVAN ALONSO ORTEGA", "IGNACIO GUTIÉRREZ", "MATIAS OVEJERO",
  "CESAR CABALLERO", "MATT BRISSET", "GABRIEL VIGNON",
];
const GROUP_SIZES = [4, 4, 5]; // de los primeros en salir a los últimos

const norm = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
const key = (s) => norm(s).split(" ").sort().join(" ");

const db = new PrismaClient();
try {
  const events = await db.event.findMany({
    where: { isTest: false },
    include: { discipline: true, category: true, registrations: { include: { skater: true } } },
  });
  const cands = events.filter((e) => /solo/i.test(e.discipline.slug + e.discipline.name + e.name)
    && /junior/i.test(e.category.slug + e.category.name + e.name)
    && (e.gender === "MALE" || /masc|\bmen\b|male/i.test(e.name)));
  if (cands.length !== 1) {
    console.log("No he podido identificar un único evento. Candidatos:");
    for (const e of cands) console.log(` - ${e.id} | ${e.name}`);
    process.exit(1);
  }
  const ev = cands[0];
  console.log(`Evento: ${ev.name} (${ev.registrations.length} inscritos)\n`);

  const byKey = new Map(ev.registrations.map((r) => [key(`${r.skater.firstName} ${r.skater.lastName}`), r]));
  const order = [...RANKING].reverse(); // peor → mejor
  const plan = [];
  let pos = 0;
  GROUP_SIZES.forEach((size, gi) => {
    for (let i = 0; i < size; i++) {
      const name = order[pos];
      plan.push({ name, order: pos + 1, group: gi + 1, reg: byKey.get(key(name)) });
      pos++;
    }
  });
  for (const p of plan) console.log(`G${p.group} #${String(p.order).padStart(2)}  ${p.name}${p.reg ? "" : "   ⚠ NO ENCONTRADO"}`);
  const used = new Set(plan.filter((p) => p.reg).map((p) => p.reg.id));
  const extra = ev.registrations.filter((r) => !used.has(r.id));
  if (extra.length) console.log("\nInscritos que no están en la clasificación (no se tocan):", extra.map((r) => `${r.skater.firstName} ${r.skater.lastName}`).join(", "));

  if (plan.some((p) => !p.reg)) { console.log("\nHay nombres sin encontrar: no escribo nada."); process.exit(1); }
  if (!APPLY) { console.log("\n(Simulación. Añade --apply para guardar.)"); process.exit(0); }
  for (const p of plan) {
    await db.registration.update({ where: { id: p.reg.id }, data: { startOrderLong: p.order, warmupGroupLong: p.group } });
  }
  console.log("\nGuardado.");
} finally {
  await db.$disconnect();
}
