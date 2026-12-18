// Carga las competiciones de 2027 y completa circuito/modalidades de las que ya existen.
//   node scripts/seed-competitions-2027.mjs            → SIMULA (no escribe nada, solo cuenta qué haría)
//   node scripts/seed-competitions-2027.mjs --apply    → guarda
// Es seguro repetirlo: no duplica (busca por nombre + temporada) y no pisa fechas ni nombres de las que ya existen.
// Fuentes: boletín AWC 2027 (World Skate), calendario 2027 de World Skate Europe (actualizado 04/12/2026),
// calendario 2027 de la RFEP y planeamento 2027 de la FPP (Portugal, no definitivo → "fechas provisionales").
// Requiere haber aplicado antes la migración del campo dateStatus (npx prisma db push).
import { PrismaClient } from "@prisma/client";

const APPLY = process.argv.includes("--apply");
const day = (s) => new Date(`${s}T00:00:00.000Z`); // las fechas de competición se guardan como día a medianoche UTC

const BASE = ["FREE_SKATING", "SOLO_DANCE", "COUPLE_DANCE", "PAIRS"];

// 1) Ya creadas por ti: solo se completan circuito y modalidades. "match" identifica cada una dentro de la temporada 2027.
const EXISTING = [
  { match: /(stage|semifinal)\s*1/i, circuit: "WORLD_SKATE", modalities: BASE },
  { match: /(stage|semifinal)\s*2/i, circuit: "WORLD_SKATE", modalities: BASE },
  { match: /last\s*chance/i, circuit: "WORLD_SKATE", modalities: BASE },
  { match: /^AWC\s+final/i, circuit: "WORLD_SKATE", modalities: [...BASE, "SHOW", "PRECISION"] },
];

// 2) Nuevas. dateStatus: undefined = fechas confirmadas · "PROVISIONAL" · "TBD" (sin fecha: se guarda el 31-dic como marcador).
const W = (o) => ({ season: "2027", ...o });

// --- World Skate Europe (oficial) ---
const EUROPE = [
  W({ name: "European Championships Show & Precision 2027", location: "Mouilleron-le-Captif (Vendespace), Francia", start: "2027-05-20", end: "2027-05-22", timezone: "Europe/Paris", circuit: "WORLD_SKATE_EUROPE", modalities: ["SHOW", "PRECISION"] }),
  W({ name: "European Championships 2027", location: "Portugal (sede por confirmar)", start: "2027-09-02", end: "2027-09-12", timezone: "Europe/Lisbon", circuit: "WORLD_SKATE_EUROPE", modalities: [...BASE, "INLINE"] }),
  W({ name: "Cup of Europe Show & Precision 2027", location: null, start: null, end: null, dateStatus: "TBD", timezone: "Europe/Paris", circuit: "WORLD_SKATE_EUROPE", modalities: ["SHOW", "PRECISION"] }),
  W({ name: "Cup of Europe Dance & Free 2027", location: null, start: null, end: null, dateStatus: "TBD", timezone: "Europe/Paris", circuit: "WORLD_SKATE_EUROPE", modalities: BASE }),
];

// --- Portugal (planeamento FPP 10/12/2026: no definitivo) ---
const PT = { season: "2027", timezone: "Europe/Lisbon", dateStatus: "PROVISIONAL", location: "Portugal (sede por confirmar)" };
const PORTUGAL = [
  { ...PT, name: "Campeonato Nacional de Show y Precision (Portugal) 2027", start: "2027-04-09", end: "2027-04-11", circuit: "NATIONAL", modalities: ["SHOW", "PRECISION"] },
  { ...PT, name: "Campeonato Nacional de Libre (Portugal) 2027", start: "2027-06-29", end: "2027-07-04", circuit: "NATIONAL", modalities: ["FREE_SKATING"] },
  { ...PT, name: "Campeonato Nacional de Danza (Portugal) 2027", start: "2027-07-12", end: "2027-07-18", circuit: "NATIONAL", modalities: ["SOLO_DANCE", "COUPLE_DANCE"] },
  { ...PT, name: "Artistic Skating World Championships 2027", start: "2027-10-07", end: "2027-10-17", circuit: "WORLD_SKATE", modalities: [...BASE, "SHOW", "PRECISION", "INLINE"] }, // todas las modalidades, de júnior a sénior
];

// --- España (calendario RFEP 2027). Se omiten convocatorias de preselecciones, el seminario, la asamblea y Figuras Obligatorias. ---
const ES = { season: "2027", timezone: "Europe/Madrid", circuit: "NATIONAL" };
const SPAIN = [
  { ...ES, name: "Trofeo Nacional Comunidad Valenciana Libre y Danza 2027", location: "Comunidad Valenciana", start: "2027-03-06", end: "2027-03-07", modalities: ["FREE_SKATING", "SOLO_DANCE"] },
  { ...ES, name: "Trofeo Alhaurín de la Torre 2027", location: "Alhaurín de la Torre", start: "2027-03-23", end: "2027-03-27", modalities: [] },
  { ...ES, name: "Campeonato de España Grupos Show Grandes, Pequeños y Cuartetos Sénior 2027", start: "2027-04-02", end: "2027-04-04", modalities: ["SHOW"] },
  { ...ES, name: "Trofeo Nacional Sant Jordi 2027", start: "2027-04-09", end: "2027-04-10", modalities: ["FREE_SKATING"] },
  { ...ES, name: "Campeonato de España Grupos Show Júnior y Cuartetos Júnior 2027", start: "2027-04-16", end: "2027-04-17", modalities: ["SHOW"] },
  { ...ES, name: "Trofeo Ciudad de Alcoi Grupos Show Grandes y Pequeños 2027", location: "Alcoi", start: "2027-04-16", end: "2027-04-17", modalities: ["SHOW"] },
  { ...ES, name: "Campeonato de España de Línea-PAL (Alevín - Júnior) 2027", start: "2027-04-29", end: "2027-05-01", modalities: ["INLINE"] },
  { ...ES, name: "Campeonato de España de Parejas de Artístico y Danza 2027", start: "2027-05-13", end: "2027-05-15", modalities: ["PAIRS", "COUPLE_DANCE"] },
  { ...ES, name: "Campeonato de España de Línea-PAL (Sénior) 2027", start: "2027-05-13", end: "2027-05-15", modalities: ["INLINE"] },
  { ...ES, name: "Campeonato de España de Solo Danza (Alevín - Infantil - Cadete) 2027", start: "2027-06-03", end: "2027-06-05", modalities: ["SOLO_DANCE"] },
  { ...ES, name: "Trofeo Leganés Libre PAL y Solo Danza 2027", location: "Leganés", start: "2027-06-18", end: "2027-06-20", modalities: ["FREE_SKATING", "INLINE", "SOLO_DANCE"] },
  { ...ES, name: "Campeonato de España de Solo Danza (Juvenil - Júnior - Sénior) 2027", start: "2027-06-24", end: "2027-06-26", modalities: ["SOLO_DANCE"] },
  { ...ES, name: "Campeonato de España de Libre (Cadete - Juvenil) 2027", start: "2027-07-01", end: "2027-07-03", modalities: ["FREE_SKATING"] },
  { ...ES, name: "Campeonato de España de Libre (Júnior - Sénior) 2027", start: "2027-07-22", end: "2027-07-24", modalities: ["FREE_SKATING"] },
  { ...ES, name: "Campeonato de España de Libre (Alevín - Infantil) 2027", start: "2027-09-30", end: "2027-10-02", modalities: ["FREE_SKATING"] },
  { ...ES, name: "Trofeo Nacional Ciudad de Palma Patinaje Artístico 2027", location: "Palma", start: "2027-11-12", end: "2027-11-14", modalities: [] },
  { ...ES, name: "Trofeo Nacional Arenys de Munt 2027", location: "Arenys de Munt", start: "2027-12-04", end: "2027-12-08", modalities: [] },
];

const NEW = [...EUROPE, ...PORTUGAL, ...SPAIN];

const db = new PrismaClient();
const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
let changes = 0;
try {
  const all2027 = await db.competition.findMany({ where: { season: "2027" }, orderBy: { startDate: "asc" } });
  console.log(`Competiciones de 2027 ya en la base: ${all2027.length}`);
  for (const c of all2027) console.log(`  - ${c.name} | ${c.startDate.toISOString().slice(0, 10)} → ${c.endDate.toISOString().slice(0, 10)} | ${c.circuit ?? "sin circuito"} | [${c.modalities.join(", ")}]`);
  console.log("");

  for (const e of EXISTING) {
    const hits = all2027.filter((c) => e.match.test(c.name) && !(e.exclude && e.exclude.test(c.name)));
    if (hits.length !== 1) {
      console.log(`⚠ ${e.match}: encontradas ${hits.length}, hace falta exactamente 1 → se salta.`);
      continue;
    }
    const c = hits[0];
    if (c.circuit === e.circuit && same(c.modalities, e.modalities)) {
      console.log(`= ${c.name}: ya está completa.`);
      continue;
    }
    changes++;
    console.log(`~ ${c.name}: circuito ${c.circuit ?? "-"} → ${e.circuit}; modalidades [${c.modalities.join(", ")}] → [${e.modalities.join(", ")}]`);
    if (APPLY) await db.competition.update({ where: { id: c.id }, data: { circuit: e.circuit, modalities: e.modalities } });
  }

  let created = 0;
  for (const n of NEW) {
    const dup = all2027.find((c) => c.name.toLowerCase() === n.name.toLowerCase());
    if (dup) {
      console.log(`= ${n.name}: ya existe, no se toca.`);
      continue;
    }
    changes++;
    created++;
    const tbd = n.dateStatus === "TBD";
    const when = tbd ? "fecha por determinar" : `${n.start} → ${n.end}`;
    console.log(`+ ${n.name} | ${when}${n.dateStatus === "PROVISIONAL" ? " (provisional)" : ""} | ${n.circuit} | [${n.modalities.join(", ")}]`);
    if (APPLY) {
      await db.competition.create({
        data: {
          name: n.name,
          season: n.season,
          location: n.location ?? null,
          startDate: day(tbd ? `${n.season}-12-31` : n.start),
          endDate: day(tbd ? `${n.season}-12-31` : n.end),
          timezone: n.timezone,
          circuit: n.circuit,
          modalities: n.modalities,
          dateStatus: n.dateStatus ?? null,
        },
      });
    }
  }

  console.log(`\n${APPLY ? "Guardado." : "(Simulación. Añade --apply para guardar.)"} Cambios: ${changes} (nuevas: ${created})`);
  if (APPLY && changes > 0) console.log("Para ver los cambios al instante en /calendario y /competitions: guarda cualquier competición en el admin (renueva la caché) o espera hasta 1 hora.");
} finally {
  await db.$disconnect();
}
