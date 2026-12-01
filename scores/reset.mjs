// BORRA todas las competiciones (eventos, segmentos, resultados) y las personas de la
// base de datos de Scores, para volver a importar desde cero. No toca la base de Fantasy.
//   node --import tsx scores/reset.mjs --yes
// Con --keep-people conserva las personas y alias (uniones manuales) y borra solo las competiciones.
import { PrismaClient } from "./generated/client/index.js";

const yes = process.argv.includes("--yes");
const keepPeople = process.argv.includes("--keep-people");
const db = new PrismaClient();
try {
  const [c, p] = await Promise.all([db.competition.count(), db.person.count()]);
  console.log(`Ahora hay ${c} competiciones y ${p} personas.`);
  if (!yes) {
    console.log("No se ha borrado nada. Añade --yes para borrar" + (keepPeople ? " las competiciones." : " competiciones y personas."));
  } else {
    await db.competition.deleteMany(); // cascada: eventos, segmentos, inscripciones, resultados
    if (!keepPeople) {
      await db.person.deleteMany(); // cascada: alias
    }
    console.log("Borrado.");
  }
} finally {
  await db.$disconnect();
}
