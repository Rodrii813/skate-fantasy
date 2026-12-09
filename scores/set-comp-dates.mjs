// Corrige las fechas de una competición. Sin --yes solo simula.
//   node --env-file=.env.local --import tsx scores/set-comp-dates.mjs "European Championships 2024 - Fafe" 2024-07-21 2024-07-31 --yes
import { PrismaClient } from "./generated/client/index.js";
const args = process.argv.slice(2).filter((a) => a !== "--yes");
const yes = process.argv.includes("--yes");
const [name, start, end] = args;
if (!name || !/^\d{4}-\d\d-\d\d$/.test(start || "") || !/^\d{4}-\d\d-\d\d$/.test(end || "")) { console.log('Uso: set-comp-dates.mjs "<competición>" AAAA-MM-DD AAAA-MM-DD [--yes]'); process.exit(1); }
const db = new PrismaClient();
try {
  const c = await db.competition.findFirst({ where: { name: { equals: name, mode: "insensitive" } } });
  if (!c) { console.log("No existe esa competición."); process.exit(1); }
  console.log(`${c.name}: ${c.startDate.toISOString().slice(0, 10)} → ${c.endDate.toISOString().slice(0, 10)}   ==>   ${start} → ${end}`);
  if (yes) { await db.competition.update({ where: { id: c.id }, data: { startDate: new Date(start + "T12:00:00Z"), endDate: new Date(end + "T12:00:00Z") } }); console.log("Hecho."); }
  else console.log("(simulación: añade --yes)");
} finally { await db.$disconnect(); }
