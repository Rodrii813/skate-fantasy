// Revisión automática de la base de datos de Scores: lista lo que está mal o incompleto y lo guarda en un informe.
//   node --env-file=.env.local --import tsx scores/audit-db.mjs                 todo
//   node --env-file=.env.local --import tsx scores/audit-db.mjs --like Trieste  solo competiciones que contengan ese texto
//   node --env-file=.env.local --import tsx scores/audit-db.mjs --season 2024
// Escribe scores/audit/audit-AAAA-MM-DD.txt (carpeta se crea sola) y muestra el resumen por pantalla.
// Para huecos de programas que faltan (cortos, style dances) usa además find-incomplete.mjs.
import fs from "node:fs";
import path from "node:path";
import { PrismaClient } from "./generated/client/index.js";

const args = process.argv.slice(2);
const opt = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const like = opt("--like"), season = opt("--season");
const db = new PrismaClient();
const NUM = /^\s*(?:\d{3,}\s*-\s*)*\d{3,}\s+/;
const sections = {};
const add = (k, line) => (sections[k] ||= []).push(line);

try {
  const where = {};
  if (like) where.name = { contains: like, mode: "insensitive" };
  if (season) where.season = String(season);
  const comps = await db.competition.findMany({
    where, orderBy: [{ season: "desc" }, { name: "asc" }],
    include: { events: { include: {
      segments: { select: { id: true, name: true, date: true, judges: true, _count: { select: { results: true } } } },
      entries: { select: { finalRank: true, segRanks: true, person: { select: { name: true, country: true } }, partner: { select: { name: true } }, results: { select: { rank: true, tes: true, pcs: true, ded: true, total: true, segmentId: true } } } },
    } } },
  });

  for (const c of comps) {
    const tag = `${c.season} ${c.name}`;
    if (!c.circuit) add("Competiciones sin circuito", tag);
    for (const ev of c.events) {
      const at = `${tag} · ${ev.name}`;
      const n = ev.entries.length;
      if (!n) { add("Pruebas sin participantes", at); continue; }
      if (!ev.segments.length) add("Pruebas sin ningún programa con resultados detallados (solo clasificación)", at);
      // puesto final
      const noFinal = ev.entries.filter((e) => e.finalRank == null);
      if (noFinal.length === n) add("Pruebas sin ningún puesto final", `${at} (${n})`);
      else if (noFinal.length) add("Pruebas con algunas participaciones sin puesto final", `${at}: ${noFinal.length}/${n} (${noFinal.slice(0, 3).map((e) => e.person.name).join(", ")}${noFinal.length > 3 ? "…" : ""})`);
      // segmentos
      for (const s of ev.segments) {
        if (!s.judges || (Array.isArray(s.judges) && !s.judges.length)) add("Programas sin panel de jueces", `${at} · ${s.name}`);
        if (!s.date) add("Programas sin fecha", `${at} · ${s.name}`);
        else { const y = s.date.getUTCFullYear(); if (y < 2015 || y > 2027 || Math.abs(y - +c.season) > 1) add("Programas con fecha sospechosa", `${at} · ${s.name}: ${s.date.toISOString().slice(0, 10)}`); }
        if (s._count.results === 0) add("Programas sin resultados", `${at} · ${s.name}`);
      }
      // resultados
      for (const e of ev.entries) {
        for (const r of e.results) {
          if (r.total == null || (r.total === 0 && r.tes === 0 && r.pcs === 0)) add("Resultados con total 0", `${at} · ${e.person.name}`);
          else if ((r.tes !== 0 || r.pcs !== 0 || r.ded !== 0) && Math.abs(r.tes + r.pcs + r.ded - r.total) > 0.06 && Math.abs(r.tes + r.pcs - r.ded - r.total) > 0.06) add("Resultados cuyo TES+PCS−ded no suma el total", `${at} · ${e.person.name}: ${r.tes}+${r.pcs}-${r.ded} ≠ ${r.total}`);
          if (r.rank == null) add("Resultados sin puesto en el programa", `${at} · ${e.person.name}`);
        }
        if (NUM.test(e.person.name) || (e.partner && NUM.test(e.partner.name))) add("Nombres con nº de licencia delante", `${at} · ${e.person.name}`);
      }
      // saltos en el ranking final
      const ranks = ev.entries.map((e) => e.finalRank).filter((x) => x != null).sort((a, b) => a - b);
      if (ranks.length > 2 && ranks[0] !== 1) add("Pruebas cuyo ranking final no empieza en 1", `${at}: primero = ${ranks[0]}`);
      if (new Set(ranks).size !== ranks.length) { /* empates válidos */ }
    }
  }

  // personas sueltas
  const people = await db.person.findMany({ select: { id: true, name: true, country: true } });
  for (const p of people) if (NUM.test(p.name)) add("Personas con nº de licencia en el nombre", `${p.name} id:${p.id}`);
  const noCountry = people.filter((p) => !p.country).length;
  if (noCountry) add("Personas sin país", `${noCountry} fichas (usa set-person-country.mjs o fix-club-as-country.mjs)`);

  // informe
  const date = new Date().toISOString().slice(0, 10);
  const out = [`AUDITORÍA ${date}${like ? ` · ${like}` : ""}${season ? ` · temporada ${season}` : ""}`, `${comps.length} competiciones revisadas`, ""];
  const keys = Object.keys(sections).sort();
  console.log(out.join("\n"));
  if (!keys.length) { out.push("Sin incidencias."); console.log("Sin incidencias."); }
  for (const k of keys) {
    const rows = sections[k];
    out.push(`## ${k} (${rows.length})`, ...rows.map((r) => `  - ${r}`), "");
    console.log(`• ${k}: ${rows.length}`);
  }
  const dir = path.join(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")), "audit");
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `audit-${date}${like ? "-" + like.replace(/\W+/g, "_") : ""}.txt`);
  fs.writeFileSync(file, out.join("\n"));
  console.log(`\nInforme completo: ${file}`);
} finally { await db.$disconnect(); }
