// Segmento "i" (0 = corto/ritmo, 1 = libre) de una participación. Si solo hay un segmento
// se decide por su nombre (un "Free Skating" suelto es el libre, no el corto) para no mezclar
// programas distintos en la misma serie.
export function segmentAt<T extends { segment: string }>(results: T[], i: number): T | null {
  if (results.length >= 2) return results[i] ?? null;
  const r = results[0];
  if (!r) return null;
  const free = /free|libre|long|largo|final/i.test(r.segment) && !/short|corto|rhythm|style|ritmo/i.test(r.segment);
  return (free ? 1 : 0) === i ? r : null;
}

// Nombre más habitual del segmento i entre las participaciones ("Short Program", "Style Dance"...).
export function segmentName(entries: { results: { segment: string }[] }[], i: number, fallback: string) {
  const count = new Map<string, number>();
  for (const e of entries) {
    const n = segmentAt(e.results, i)?.segment;
    if (n) count.set(n, (count.get(n) ?? 0) + 1);
  }
  const top = [...count.entries()].sort((a, b) => b[1] - a[1])[0];
  return top ? top[0] : fallback;
}
