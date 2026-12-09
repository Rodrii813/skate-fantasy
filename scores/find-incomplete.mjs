// Detecta pruebas ya importadas a las que les faltan programas (corto, style dance...), para saber qué
// actas hay que buscar y completar.
//
//   node --import tsx scores/find-incomplete.mjs                 (toda la base de datos)
//   node --import tsx scores/find-incomplete.mjs --season 2023   (solo una temporada)
//   node --import tsx scores/find-incomplete.mjs --like Ibagu    (competiciones cuyo nombre contenga el texto)
//
// Tres tipos de aviso, de más a menos seguro:
//   [A] SE SABE QUE FALTA: la clasificación final trae el puesto de un programa (p. ej. el corto), pero no hay
//       acta con su detalle. Es justo lo que pasa cuando solo se importó el PDF "FINAL".
//   [B] PROBABLE: la prueba solo tiene un programa con detalle y otras pruebas de la misma disciplina en esa
//       competición tienen dos (corto + libre, style + free dance...).
//   [C] SOLO CLASIFICACIÓN: hay participantes y puesto final, pero ningún programa con detalle.
// Las pruebas de categorías pequeñas de campeonatos nacionales suelen tener un solo programa de verdad: esos
// avisos [B] se pueden ignorar. Solo lee la base de datos; no cambia nada.
import { PrismaClient } from "./generated/client/index.js";

const args = process.argv.slice(2);
const opt = (n) => { const i = args.indexOf("--" + n); return i >= 0 ? args[i + 1] : null; };
const season = opt("season");
const like = opt("like");

const db = new PrismaClient();
try {
  const events = await db.event.findMany({
    where: {
      competition: {
        ...(season ? { season: String(season) } : {}),
        ...(like ? { name: { contains: like, mode: "insensitive" } } : {}),
      },
    },
    include: {
      competition: true,
      segments: { select: { name: true, _count: { select: { results: true } } } },
      entries: { select: { segRanks: true, finalRank: true } },
    },
  });

  const disc = (e) => (e.discipline || e.name.replace(/\b(Seniores|Juniores|Cadets|Youth|Minis|Espoire|Tots|Men|Ladies)\b/gi, "")).trim();
  const byComp = new Map();
  for (const e of events) {
    if (!byComp.has(e.competitionId)) byComp.set(e.competitionId, { comp: e.competition, events: [] });
    byComp.get(e.competitionId).events.push(e);
  }

  const totals = { A: 0, B: 0, C: 0 };
  const comps = [...byComp.values()].sort(
    (a, b) => String(a.comp.season).localeCompare(String(b.comp.season)) || a.comp.name.localeCompare(b.comp.name)
  );
  const missingNames = new Map(); // programa -> nº de pruebas donde falta (resumen)

  for (const { comp, events: evs } of comps) {
    // máximo de programas con detalle por disciplina en esta competición
    const maxByDisc = new Map();
    for (const e of evs) {
      const n = e.segments.filter((s) => s._count.results > 0).length;
      maxByDisc.set(disc(e), Math.max(maxByDisc.get(disc(e)) || 0, n));
    }
    const lines = [];
    for (const e of evs.sort((a, b) => a.name.localeCompare(b.name))) {
      const withDetail = e.segments.filter((s) => s._count.results > 0);
      const segNames = new Set(withDetail.map((s) => s.name));
      const nEntries = e.entries.length;

      // [A] programas con puesto en la final pero sin acta
      const missing = new Map();
      for (const en of e.entries) {
        if (en.segRanks && typeof en.segRanks === "object") {
          for (const k of Object.keys(en.segRanks)) if (!segNames.has(k)) missing.set(k, (missing.get(k) || 0) + 1);
        }
      }
      if (missing.size) {
        totals.A++;
        for (const k of missing.keys()) missingNames.set(k, (missingNames.get(k) || 0) + 1);
        lines.push(`   [A] ${e.name}: falta ${[...missing.entries()].map(([k, n]) => `${k} (${n} patinadores con puesto)`).join(", ")}`);
        continue;
      }
      // [C] sin ningún programa con detalle
      if (withDetail.length === 0 && nEntries > 0) {
        totals.C++;
        lines.push(`   [C] ${e.name}: ${nEntries} participantes, solo clasificación (sin programas con detalle)`);
        continue;
      }
      // [B] un solo programa donde otras pruebas de la disciplina tienen más
      if (withDetail.length === 1 && (maxByDisc.get(disc(e)) || 0) >= 2) {
        totals.B++;
        lines.push(`   [B] ${e.name}: solo tiene ${withDetail[0].name} (otras pruebas de ${disc(e)} tienen ${maxByDisc.get(disc(e))} programas)`);
      }
    }
    if (lines.length) {
      console.log(`\n${comp.name} (${comp.season}${comp.circuit ? " · " + comp.circuit : ""})`);
      for (const l of lines) console.log(l);
    }
  }

  console.log(`\n=== Resumen: [A] ${totals.A} pruebas con programa que se sabe que falta · [B] ${totals.B} probables · [C] ${totals.C} solo clasificación ===`);
  if (missingNames.size) {
    console.log("Programas que faltan (con puesto en la final y sin acta): " + [...missingNames.entries()].map(([k, n]) => `${k} en ${n} pruebas`).join(" · "));
  }
  console.log("Empieza por los [A]: son los que seguro tienen un PDF que se puede buscar. Los [B] y [C] revísalos a ojo.");
} finally {
  await db.$disconnect();
}
