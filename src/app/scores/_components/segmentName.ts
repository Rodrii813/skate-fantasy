// Nombre más habitual del segmento i entre las participaciones ("Short Program", "Style Dance"...).
export function segmentName(entries: { results: { segment: string }[] }[], i: number, fallback: string) {
  const count = new Map<string, number>();
  for (const e of entries) {
    const n = e.results[i]?.segment;
    if (n) count.set(n, (count.get(n) ?? 0) + 1);
  }
  const top = [...count.entries()].sort((a, b) => b[1] - a[1])[0];
  return top ? top[0] : fallback;
}
