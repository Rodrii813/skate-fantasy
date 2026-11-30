// Utilidades de temporada: las competiciones se organizan Temporada ->
// Competición -> Prueba/Segmento. Aquí vive la lógica común a /fantasy,
// /fantasy/leaderboard y /predictions.

export interface SeasonCompetition {
  id: string;
  name: string;
  season: string;
  startDate: Date;
  endDate: Date;
}

/** Temporadas distintas, de la más reciente a la más antigua. */
export function listSeasons(competitions: { season: string }[]): string[] {
  return Array.from(new Set(competitions.map((c) => c.season))).sort((a, b) =>
    b.localeCompare(a, undefined, { numeric: true })
  );
}

/**
 * Competición por defecto: la pedida por URL si existe; si no, la que está en
 * curso o es la próxima (fin >= ahora, la más cercana); y si todas han
 * terminado, la última disputada. (Antes se cogía la más antigua por orden
 * de fecha, lo que con varias temporadas abría siempre la competición más
 * vieja.)
 */
export function pickDefaultCompetition<T extends { id: string; startDate: Date; endDate: Date }>(
  competitions: T[],
  requestedId?: string | null,
  now: Date = new Date()
): T {
  const requested = requestedId ? competitions.find((c) => c.id === requestedId) : undefined;
  if (requested) return requested;
  const upcoming = competitions
    .filter((c) => c.endDate >= now)
    .sort((a, b) => a.startDate.getTime() - b.startDate.getTime());
  if (upcoming.length > 0) return upcoming[0];
  return [...competitions].sort((a, b) => b.startDate.getTime() - a.startDate.getTime())[0];
}
