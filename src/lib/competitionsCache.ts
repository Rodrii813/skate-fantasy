import { revalidateTag, unstable_cache } from "next/cache";
import { prisma } from "@/lib/prisma";
import type { CompetitionListItem } from "@/lib/competitionTypes";

// Lista ligera de TODAS las competiciones (unas pocas decenas por año). Se guarda en la caché de datos
// de Next: las visitas a /calendario no tocan la base de datos (Neon puede dormirse) y casi no gastan CPU.
// Se renueva sola cada hora, y al instante cuando el admin crea, edita o borra una competición.
export const COMPETITIONS_TAG = "competitions";
const TTL_SECONDS = 3600;

export const getCompetitionList = unstable_cache(
  async (): Promise<CompetitionListItem[]> => {
    const rows = await prisma.competition.findMany({
      orderBy: { startDate: "asc" },
      select: {
        id: true,
        name: true,
        season: true,
        location: true,
        website: true,
        startDate: true,
        endDate: true,
        circuit: true,
        modalities: true,
        dateStatus: true,
        events: { where: { isTest: false }, select: { _count: { select: { slots: true, registrations: true } } } },
      },
    });
    return rows.map((c) => ({
      id: c.id,
      name: c.name,
      season: c.season,
      location: c.location,
      website: c.website,
      startDate: c.startDate.toISOString(),
      endDate: c.endDate.toISOString(),
      circuit: c.circuit,
      modalities: c.modalities,
      dateStatus: c.dateStatus,
      eventCount: c.events.length,
      predictionEvents: c.events.filter((e) => e._count.registrations > 0).length,
      fantasyEvents: c.events.filter((e) => e._count.slots > 0).length,
    }));
  },
  ["competition-list"],
  { revalidate: TTL_SECONDS, tags: [COMPETITIONS_TAG] }
);

/** Llamar tras crear/editar/borrar competiciones (o sus pruebas) desde el admin. */
export function invalidateCompetitions() {
  try {
    revalidateTag(COMPETITIONS_TAG);
  } catch {
    /* fuera de una petición no hace falta */
  }
}
