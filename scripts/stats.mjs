// Estadísticas de Rollart Fantasy (SOLO LECTURA: únicamente cuenta).
//   node scripts/stats.mjs
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();
try {
  const real = { isTest: false };
  const [users, verified, rosters, picks, predictions, leagues, members, events, pushSubs] = await Promise.all([
    db.user.count({ where: { role: "USER" } }),
    db.user.count({ where: { role: "USER", emailVerified: { not: null } } }),
    db.fantasyRoster.count({ where: { event: real } }),
    db.fantasyPick.count({ where: { roster: { event: real } } }),
    db.prediction.count({ where: { event: real } }),
    db.league.count(),
    db.leagueMembership.count(),
    db.event.count({ where: real }),
    db.pushSubscription.count(),
  ]);
  const rosterUsers = await db.fantasyRoster.findMany({ where: { event: real }, distinct: ["userId"], select: { userId: true } });
  const predUsers = await db.prediction.findMany({ where: { event: real }, distinct: ["userId"], select: { userId: true } });
  const countries = await db.skater.findMany({ distinct: ["country"], select: { country: true } });
  const byDay = await db.$queryRaw`SELECT to_char("createdAt" AT TIME ZONE 'Europe/Berlin','YYYY-MM-DD') AS d, count(*)::int AS n FROM "User" GROUP BY 1 ORDER BY 1`;
  const out = {
    "Usuarios registrados": users,
    "  con email verificado": verified,
    "Usuarios que hicieron equipo Fantasy": rosterUsers.length,
    "Usuarios que enviaron predicciones": predUsers.length,
    "Equipos Fantasy creados (usuario x prueba)": rosters,
    "Fichajes totales": picks,
    "Predicciones enviadas": predictions,
    "Ligas privadas": leagues,
    "Participaciones en ligas": members,
    "Pruebas (eventos)": events,
    "Países con patinadores": countries.length,
    "Notificaciones push activadas": pushSubs,
  };
  console.table(out);
  console.log("\nRegistros por día:");
  for (const r of byDay) console.log(`${r.d}  ${r.n}`);
} finally {
  await db.$disconnect();
}
