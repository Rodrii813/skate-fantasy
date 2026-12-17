// Corrige 5 nombres visibles con espacios sueltos alrededor de letras con acento. NO toca normName.
//   node --import tsx scores/fix-stray-spaces.mjs            (simula)
//   node --import tsx scores/fix-stray-spaces.mjs --apply    (corrige)
import { PrismaClient } from "./generated/client/index.js";

const apply = process.argv.includes("--apply");
const FIX = {
  cmxg1vrto02txj1gh23nlih1c: "LEONOR ISABEL MAGALHÃES",
  cmx8z2ca702hc148xhyauq3u6: "MARIA BEATRIZ ARAGÃO",
  cmv7b433101tq7td1egje2lnc: "BARBARA LOURENÇO FANECO",
  cmxg46sk60035pjrmknk27ngb: "LÚCIA MARTINS RIBEIRO",
  cmxg46t24003fpjrmgc2a3p72: "DÉBORA CATARINA FERREIRA",
};
const db = new PrismaClient();
try {
  let n = 0;
  for (const [id, name] of Object.entries(FIX)) {
    const p = await db.person.findUnique({ where: { id } });
    if (!p) { console.log(`No existe id:${id}`); continue; }
    if (p.name === name) { console.log(`Ya correcto: ${name}`); continue; }
    console.log(`${p.name}  ->  ${name}   [${p.country || "?"}] id:${id}`);
    if (apply) { await db.person.update({ where: { id }, data: { name } }); n++; }
  }
  console.log(apply ? `\nCorregidos: ${n}.` : "\nSimulacion: no se ha cambiado nada.");
} finally {
  await db.$disconnect();
}
