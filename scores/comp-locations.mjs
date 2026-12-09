// Exporta sede y fechas de cada competición para preparar los renombres. Solo lee, no escribe en la base de datos.
//   node --env-file=.env.local --import tsx scores/comp-locations.mjs
import fs from "node:fs";
import { PrismaClient } from "./generated/client/index.js";
const db = new PrismaClient();
const q = (s) => `"${String(s ?? "").replace(/"/g, '""')}"`;
const d = (x) => (x ? new Date(x).toISOString().slice(0, 10) : "");
try {
  const comps = await db.competition.findMany({ orderBy: [{ season: "desc" }, { name: "asc" }] });
  const lines = ["id;temporada;circuito;nombre;sede;inicio;fin"];
  for (const c of comps) lines.push([c.id, c.season, q(c.circuit), q(c.name), q(c.location), d(c.startDate), d(c.endDate)].join(";"));
  fs.writeFileSync("scores/comp-locations.csv", "﻿" + lines.join("\r\n"));
  console.log(`${comps.length} competiciones -> scores/comp-locations.csv`);
} finally { await db.$disconnect(); }
