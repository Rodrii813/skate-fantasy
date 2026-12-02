const COMPULSORY = /compulsory|obligator/i;
const isFree = (seg: string) =>
  /free|libre|long|largo|final/i.test(seg) && !/short|corto|rhythm|style|ritmo|compulsory|obligator/i.test(seg);

// Segmento "i" (0 = corto/ritmo/obligatorias, 1 = libre) de una participación.
// - Un solo segmento: se decide por su nombre (un "Free Skating" suelto es el libre, no el corto).
// - Con danzas obligatorias (Compulsory 1 + Compulsory 2 + Free Dance): el 0 es la suma de las
//   obligatorias y el 1 el Free Dance, para no mezclar programas distintos en la misma serie.
// - Resto: por orden.
export function segmentAt<T extends { segment: string; total: number }>(results: T[], i: number): T | null {
  if (results.length === 0) return null;
  if (results.length === 1) {
    const r = results[0];
    return (isFree(r.segment) ? 1 : 0) === i ? r : null;
  }
  if (results.some((r) => COMPULSORY.test(r.segment))) {
    if (i === 1) return [...results].reverse().find((r) => isFree(r.segment)) ?? null;
    const rest = results.filter((r) => !isFree(r.segment));
    if (rest.length <= 1) return rest[0] ?? null;
    const sum = Math.round(rest.reduce((a, r) => a + r.total, 0) * 100) / 100;
    return { ...rest[0], segment: "Compulsory Dances", total: sum, rank: null } as T;
  }
  return results[i] ?? null;
}

// Nombre más habitual del segmento i entre las participaciones ("Short Program", "Style Dance"...).
export function segmentName(entries: { results: { segment: string }[] }[], i: number, fallback: string) {
  const count = new Map<string, number>();
  for (const e of entries) {
    const n = segmentAt(e.results.map((r) => ({ segment: r.segment, total: 0 })), i)?.segment;
    if (n) count.set(n, (count.get(n) ?? 0) + 1);
  }
  const top = [...count.entries()].sort((a, b) => b[1] - a[1])[0];
  return top ? top[0] : fallback;
}
