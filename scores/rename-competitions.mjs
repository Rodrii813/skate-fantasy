// Renombra competiciones en bloque, para dejar nombres limpios y ordenados.
//   1) node --env-file=.env.local --import tsx scores/rename-competitions.mjs --export
//        escribe scores/competiciones.csv (id;temporada;circuito;pruebas;nombre;nuevo). Rellena la columna "nuevo"
//        solo en las que quieras cambiar (puedes abrirlo en Excel; guarda como CSV delimitado por ; ).
//   2) node --env-file=.env.local --import tsx scores/rename-competitions.mjs --apply scores/competiciones.csv         (simula)
//      node --env-file=.env.local --import tsx scores/rename-competitions.mjs --apply scores/competiciones.csv --yes   (cambia)
// Opcional en el CSV: si añades una columna "circuito_nuevo" también cambia el circuito.
// Ojo: dos competiciones de la misma temporada no pueden llamarse igual. Si reimportas una competición,
// renombra también su carpeta en el disco con el nombre nuevo; si no, el importador la crearía de nuevo con el nombre viejo.
import fs from "node:fs";
import { PrismaClient } from "./generated/client/index.js";

const args = process.argv.slice(2);
const yes = args.includes("--yes");
const db = new PrismaClient();
const q = (s) => `"${String(s ?? "").replace(/"/g, '""')}"`;
function parseCsv(text) {
  const rows = []; let row = [], cur = "", inQ = false;
  const t = text.replace(/^﻿/, "");
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if (inQ) { if (ch === '"' && t[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') inQ = false; else cur += ch; }
    else if (ch === '"') inQ = true;
    else if (ch === ";" || ch === ",") { row.push(cur); cur = ""; }
    else if (ch === "\n" || ch === "\r") { if (ch === "\r" && t[i + 1] === "\n") i++; row.push(cur); rows.push(row); row = []; cur = ""; }
    else cur += ch;
  }
  if (cur || row.length) { row.push(cur); rows.push(row); }
  return rows.filter((r) => r.some((x) => x.trim()));
}
try {
  if (args.includes("--export")) {
    const comps = await db.competition.findMany({ orderBy: [{ season: "desc" }, { name: "asc" }], include: { _count: { select: { events: true } } } });
    const lines = ["id;temporada;circuito;pruebas;nombre;nuevo"];
    for (const c of comps) lines.push([c.id, c.season, q(c.circuit), c._count.events, q(c.name), ""].join(";"));
    fs.writeFileSync("scores/competiciones.csv", "﻿" + lines.join("\r\n"));
    console.log(`${comps.length} competiciones -> scores/competiciones.csv`);
  } else if (args.includes("--apply")) {
    const file = args[args.indexOf("--apply") + 1];
    const rows = parseCsv(fs.readFileSync(file, "utf8"));
    const head = rows[0].map((h) => h.trim().toLowerCase());
    const ix = (n) => head.indexOf(n);
    const iId = ix("id"), iName = ix("nombre"), iNew = ix("nuevo"), iCirc = ix("circuito_nuevo"), iSeason = ix("temporada");
    if (iId < 0 || iNew < 0) throw new Error('Faltan las columnas "id" y "nuevo".');
    const all = await db.competition.findMany({ select: { id: true, name: true, season: true, circuit: true } });
    const byId = new Map(all.map((c) => [c.id, c]));
    // nombres finales para detectar choques dentro de la misma temporada
    const finalName = new Map(all.map((c) => [c.id, c.name]));
    const plan = [];
    for (const r of rows.slice(1)) {
      const c = byId.get((r[iId] || "").trim());
      if (!c) continue;
      const nn = (r[iNew] || "").trim();
      const nc = iCirc >= 0 ? (r[iCirc] || "").trim() : "";
      if ((!nn || nn === c.name) && !nc) continue;
      plan.push({ c, nn: nn && nn !== c.name ? nn : null, nc: nc && nc !== c.circuit ? nc : null });
      if (nn) finalName.set(c.id, nn);
    }
    const seen = new Map(); let clashes = 0;
    for (const [id, n] of finalName) { const k = `${byId.get(id).season}|${n.toLowerCase()}`; if (seen.has(k)) { clashes++; console.log(`✗ Choque en ${byId.get(id).season}: "${n}" lo tendrían dos competiciones`); } seen.set(k, id); }
    if (clashes) { console.log("\nNo se cambia nada hasta que no haya choques."); process.exit(1); }
    for (const p of plan) {
      console.log(`${p.c.season}  ${p.nn ? `"${p.c.name}"  ->  "${p.nn}"` : `"${p.c.name}"`}${p.nc ? `   circuito: ${p.c.circuit ?? "-"} -> ${p.nc}` : ""}`);
      if (yes) await db.competition.update({ where: { id: p.c.id }, data: { ...(p.nn ? { name: p.nn } : {}), ...(p.nc ? { circuit: p.nc } : {}) } });
    }
    console.log(`\n${plan.length} cambios${yes ? " aplicados. Revalida la caché." : " (simulación: añade --yes)"}`);
  } else console.log("Uso: --export  |  --apply fichero.csv [--yes]");
} finally { await db.$disconnect(); }
