// Borra las clasificaciones finales guardadas (puesto final y puntos de cada participación) de TODAS
// las competiciones. No toca resultados de segmento, jueces ni patinadores.
// Úsalo una vez tras corregir el importador y vuelve a importar cada competición: la clasificación
// oficial ("FINAL RESULT") se vuelve a guardar y, donde no hay, la web la calcula sumando segmentos.
//   node --import tsx scores/reset-finals.mjs          (cuenta)
//   node --import tsx scores/reset-finals.mjs --yes    (borra)
import { PrismaClient } from "./generated/client/index.js";

const yes = process.argv.includes("--yes");
const db = new PrismaClient();
try {
  const n = await db.entry.count({ where: { OR: [{ finalRank: { not: null } }, { points: { not: null } }] } });
  console.log(`Participaciones con clasificación final guardada: ${n}`);
  if (!yes) console.log("(Simulación. Añade --yes para borrarlas.)");
  else {
    const r = await db.entry.updateMany({ data: { finalRank: null, points: null } });
    console.log(`Borradas: ${r.count}. Ahora vuelve a importar cada competición.`);
  }
} finally {
  await db.$disconnect();
}
