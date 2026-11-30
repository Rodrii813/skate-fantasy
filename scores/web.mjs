// Rollart Scores · web LOCAL (solo lectura). No forma parte del build de la web.
//   node --import tsx scores/web.mjs      → http://localhost:3030
// Lee la base de Scores (scores/.env o $env:SCORES_DATABASE_URL).
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { normalizeName } from "../src/lib/normalizeName.ts";
import { layout, renderSearch, renderPerson, renderCompetitions, renderCompetition } from "./render.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const envFile = path.join(here, ".env");
if (!process.env.SCORES_DATABASE_URL && fs.existsSync(envFile)) {
  for (const l of fs.readFileSync(envFile, "utf8").split(/\r?\n/)) {
    const m = l.match(/^\s*SCORES_DATABASE_URL\s*=\s*["']?(.*?)["']?\s*$/);
    if (m) process.env.SCORES_DATABASE_URL = m[1];
  }
}
if (!process.env.SCORES_DATABASE_URL) {
  console.error('Falta SCORES_DATABASE_URL. Crea scores\\.env con una línea:\nSCORES_DATABASE_URL="postgresql://..."  (la URL de tu proyecto de Neon de Scores)\no ponla en esta consola con: $env:SCORES_DATABASE_URL="postgresql://..."');
  process.exit(1);
}
const { PrismaClient } = await import("./generated/client/index.js");
const db = new PrismaClient();
const PORT = Number(process.env.PORT || 3030);

const originOf = (e) => e.country || e.club || "";

async function search(q, country) {
  const norm = normalizeName(q || "");
  const where = {};
  if (norm) where.OR = [{ normName: { contains: norm } }, { aliases: { some: { alias: { contains: norm } } } }];
  if (country) where.country = country;
  const rows = await db.person.findMany({
    where, take: 120, orderBy: { name: "asc" },
    include: { _count: { select: { entries: true, partnerEntries: true } } },
  });
  const cs = await db.person.findMany({ where: { country: { not: null } }, select: { country: true }, distinct: ["country"], orderBy: { country: "asc" } });
  return {
    q, country, countries: cs.map((c) => c.country),
    people: rows.map((p) => ({ id: p.id, name: p.name, country: p.country, n: p._count.entries + p._count.partnerEntries })),
  };
}

async function person(id) {
  const p = await db.person.findUnique({ where: { id } });
  if (!p) return null;
  const inc = { event: { include: { competition: true } }, partner: true, person: true, results: { include: { segment: true } } };
  const [own, asPartner] = await Promise.all([
    db.entry.findMany({ where: { personId: id }, include: inc }),
    db.entry.findMany({ where: { partnerId: id }, include: inc }),
  ]);
  const groups = [...own, ...asPartner].map((e) => {
    const isPartner = e.partnerId === id;
    const other = isPartner ? e.person : e.partner;
    return {
      competitionId: e.event.competition.id, competition: e.event.competition.name, season: e.event.competition.season,
      date: e.event.competition.startDate, event: e.event.name, finalRank: e.finalRank, points: e.points, origin: originOf(e),
      partner: other?.name, partnerId: other?.id,
      results: e.results.sort((a, b) => a.segment.order - b.segment.order)
        .map((r) => ({ segmentName: r.segment.name, rank: r.rank, tes: r.tes, pcs: r.pcs, ded: r.ded, total: r.total, detail: r.detail })),
    };
  }).sort((a, b) => (b.date?.getTime?.() || 0) - (a.date?.getTime?.() || 0) || a.event.localeCompare(b.event));
  return { person: p, groups };
}

async function competitions() {
  const cs = await db.competition.findMany({ orderBy: [{ season: "desc" }, { startDate: "desc" }], include: { _count: { select: { events: true } } } });
  return cs.map((c) => ({ id: c.id, name: c.name, season: c.season, location: c.location, events: c._count.events }));
}

async function competition(id) {
  const comp = await db.competition.findUnique({
    where: { id },
    include: { events: { orderBy: { name: "asc" }, include: { segments: { orderBy: { order: "asc" }, include: {
      results: { include: { entry: { include: { person: true, partner: true } } } } } } } } },
  });
  if (!comp) return null;
  return {
    comp,
    events: comp.events.map((e) => ({
      name: e.name,
      segments: e.segments.map((s) => ({
        name: s.name,
        rows: s.results.slice().sort((a, b) => (a.rank ?? 999) - (b.rank ?? 999) || b.total - a.total).map((r) => ({
          rank: r.rank, personId: r.entry.person.id, name: r.entry.person.name, partner: r.entry.partner?.name, partnerId: r.entry.partner?.id,
          origin: originOf(r.entry), tes: r.tes, pcs: r.pcs, ded: r.ded, total: r.total,
        })),
      })),
    })),
  };
}

const send = (res, code, html) => { res.writeHead(code, { "content-type": "text/html; charset=utf-8" }); res.end(html); };

http.createServer(async (req, res) => {
  try {
    const u = new URL(req.url, "http://x");
    const parts = u.pathname.split("/").filter(Boolean);
    if (!parts.length) return send(res, 200, renderSearch(await search(u.searchParams.get("q") || "", u.searchParams.get("country") || "")));
    if (parts[0] === "p" && parts[1]) {
      const d = await person(parts[1]);
      return d ? send(res, 200, renderPerson(d)) : send(res, 404, layout("No encontrado", "<h1>No encontrado</h1>"));
    }
    if (parts[0] === "competiciones") return send(res, 200, renderCompetitions(await competitions()));
    if (parts[0] === "c" && parts[1]) {
      const d = await competition(parts[1]);
      return d ? send(res, 200, renderCompetition(d)) : send(res, 404, layout("No encontrado", "<h1>No encontrado</h1>"));
    }
    send(res, 404, layout("No encontrado", "<h1>No encontrado</h1>"));
  } catch (e) {
    console.error(e);
    send(res, 500, layout("Error", `<h1>Error</h1><pre>${String(e.message).replace(/</g, "&lt;")}</pre>`));
  }
}).listen(PORT, "127.0.0.1", () => console.log(`Rollart Scores en http://localhost:${PORT}`));
