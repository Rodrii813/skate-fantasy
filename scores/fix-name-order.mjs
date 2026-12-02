// Las actas de la federación italiana y del Sedmak escriben "APELLIDO NOMBRE" (BAKER SOPHIE);
// el resto de la web usa "NOMBRE APELLIDO". Este script pasa la última palabra al principio
// SOLO en personas cuyas participaciones son todas de esas competiciones.
//   node --import tsx scores/fix-name-order.mjs          (simula y lista los cambios)
//   node --import tsx scores/fix-name-order.mjs --yes    (aplica)
// Con --only "Competición A" "Competición B" se limita a esas competiciones (nombre exacto);
// sin ello se usan las que empiezan por "Campionato" o contienen "SEDMAK".
import { PrismaClient } from "./generated/client/index.js";
import { normalizeName } from "../src/lib/normalizeName.ts";

const args = process.argv.slice(2);
const yes = args.includes("--yes");
const oi = args.indexOf("--only");
const only = oi >= 0 ? args.slice(oi + 1).filter((a) => !a.startsWith("--")) : null;
const isItalian = (name) => (only ? only.includes(name) : /^campionato|sedmak/i.test(name));
const TEAM = ["Show", "Precision", "Quartets"];
// Nombres con dos nombres de pila (italianos y alguno español): el orden no se puede deducir solo.
const MANUAL = {
  "BECCACECE GIACOMO ALEJANDRO": "GIACOMO ALEJANDRO BECCACECE",
  "BONATO MAYA ANDREA": "MAYA ANDREA BONATO",
  "BONATO MAJA ANDREA": "MAJA ANDREA BONATO",
  "DE RINALDIS GIORGIA ANDREA": "GIORGIA ANDREA DE RINALDIS",
  "PINTO ELENA SOFIA": "ELENA SOFIA PINTO",
  "BALDI MARIA VITTORIA": "MARIA VITTORIA BALDI",
  "D'ACHILLE FRANCESCA ROMANA": "FRANCESCA ROMANA D'ACHILLE",
  "FELLETTI GIANFRANCO ANTONIO": "GIANFRANCO ANTONIO FELLETTI",
  "BARBIERI CRISTIANO FRANCESCO": "CRISTIANO FRANCESCO BARBIERI",
  "PICCIN MARIA VITTORIA": "MARIA VITTORIA PICCIN",
  "LODOLA MILA VITTORIA": "MILA VITTORIA LODOLA",
  "BERGONZONI MARIA VITTORIA": "MARIA VITTORIA BERGONZONI",
  "CEPELLI TOMMASO MOSE'": "TOMMASO MOSE' CEPELLI",
  "MIOTTO ASIA VICTORIA": "ASIA VICTORIA MIOTTO",
  "GOMEZ SALARDON MARIA DEL PRADO": "MARIA DEL PRADO GOMEZ SALARDON",
  "IRASTORZA BERTORELLO MILAGROS ROSARIO": "MILAGROS ROSARIO IRASTORZA BERTORELLO",
};
// Con 3 o más palabras y sin nación (o ITA) puede haber doble apellido o doble nombre: lo que no
// esté en MANUAL y no sea un caso claro se deja y se lista para revisarlo a mano.
const PARTICLE = /^(DE|DI|DA|DAL|DALLA|DEL|DELLA|DEI|DEGLI|LA|LE|LO|D'.*|VAN|VON|SAN|MC|MAC)$/i;
const CLEAR_3 = new Set(["RUGGIERO RUGGIERO GIADA", "PINNA CORDA GAIA", "BABINI GAMMINO LUCIA", "RUTAR BRESAR NOAH", "MUCCIO CRASSO BEATRICE"]);

const db = new PrismaClient();
try {
  const people = await db.person.findMany({
    include: {
      entries: { include: { event: { include: { competition: true } } } },
      partnerEntries: { include: { event: { include: { competition: true } } } },
    },
  });
  const changes = [];
  const skipped = [];
  for (const p of people) {
    const all = [...p.entries, ...p.partnerEntries];
    if (!all.length) continue;
    if (!all.every((e) => isItalian(e.event.competition.name))) continue;
    if (all.some((e) => TEAM.includes(e.event.discipline))) continue;
    if (/\d/.test(p.name)) continue;
    const words = p.name.trim().split(/\s+/);
    if (words.length < 2) continue;
    let next = MANUAL[p.name];
    if (!next) {
      if (words.length >= 3 && (!p.country || p.country === "ITA") && !CLEAR_3.has(p.name) && !(words.length === 3 && PARTICLE.test(words[0]))) {
        skipped.push(p.name);
        continue;
      }
      next = [words[words.length - 1], ...words.slice(0, -1)].join(" ");
    }
    changes.push({ p, next });
  }
  for (const { p, next } of changes) console.log(`${p.name}  ->  ${next}   [${p.country ?? "?"}]`);
  console.log(`\n${changes.length} personas.`);
  if (skipped.length) console.log(`Sin tocar (revísalos a mano): ${skipped.join(" | ")}`);
  if (!yes) console.log("(Simulación: no se ha cambiado nada. Añade --yes.)");
  else {
    for (const { p, next } of changes) {
      await db.person.update({ where: { id: p.id }, data: { name: next, normName: normalizeName(next) } });
      // El orden antiguo queda como alias: si una importación futura vuelve a traerlo invertido,
      // se asocia directamente a esta persona. Si dos personas comparten el mismo orden antiguo
      // (homónimos) no se crea alias, para no confundirlas.
      const shared = changes.filter((c) => c.p.normName === p.normName).length > 1;
      if (!shared) await db.personAlias.upsert({ where: { alias: p.normName }, create: { personId: p.id, alias: p.normName }, update: { personId: p.id } });
    }
    console.log("Hecho.");
  }
} finally {
  await db.$disconnect();
}
