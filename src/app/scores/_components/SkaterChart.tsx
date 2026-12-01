// Gráfica de resultados de un patinador en el tiempo (como "Event Results in Intl
// Competition" de SkatingScores): una línea por segmento y el total del evento, con el
// puesto junto a cada punto. SVG puro; cada punto lleva su tooltip (<title>).
type Entry = {
  entryId: string;
  competition: string;
  event: string;
  date: Date | null;
  finalRank: number | null;
  results: { total: number; rank: number | null; segment: string }[];
};

const COLORS = { total: "#f5c542", s1: "#60a5fa", s2: "#34d399" };

const niceStep = (range: number) => {
  const raw = range / 5;
  const pow = Math.pow(10, Math.floor(Math.log10(raw || 1)));
  const n = raw / pow;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * pow;
};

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

type Pt = { label: string; title: string; vals: Record<"total" | "s1" | "s2", { v: number; rank: number | null; seg: string } | null> };

export default function SkaterChart({ entries }: { entries: Entry[] }) {
  const pts: Pt[] = [...entries]
    .filter((e) => e.results.length)
    .sort((a, b) => (a.date?.getTime() ?? 0) - (b.date?.getTime() ?? 0))
    .map((e) => ({
      label: e.competition,
      title: `${e.competition} · ${e.event}`,
      vals: {
        s1: e.results[0] ? { v: e.results[0].total, rank: e.results[0].rank, seg: e.results[0].segment } : null,
        s2: e.results[1] ? { v: e.results[1].total, rank: e.results[1].rank, seg: e.results[1].segment } : null,
        total: { v: e.results.reduce((a, r) => a + r.total, 0), rank: e.finalRank, seg: "Total" },
      },
    }));
  if (pts.length < 2) return null;

  const name1 = segmentName(entries, 0, "1º segmento");
  const name2 = segmentName(entries, 1, "2º segmento");

  // Una anchura mínima por punto: con muchas competiciones la gráfica se desplaza en horizontal.
  const W = Math.max(760, pts.length * 70),
    H = 470,
    L = 44,
    R = 24,
    T = 22,
    B = 190;
  const vals = pts.flatMap((p) => [p.vals.s1, p.vals.s2, p.vals.total]).filter(Boolean).map((o) => (o as { v: number }).v);
  const max = Math.max(...vals);
  const min = Math.min(...vals);
  const step = niceStep(Math.max(max - min, 1) * 1.2);
  const yMax = Math.ceil((max + step * 0.2) / step) * step;
  const yMin = Math.max(0, Math.floor((min - step * 0.2) / step) * step); // el eje NO empieza en 0: se ven las diferencias
  const x = (i: number) => L + (i * (W - L - R)) / (pts.length - 1);
  const y = (v: number) => T + ((yMax - v) * (H - T - B)) / (yMax - yMin || 1);
  const ticks: number[] = [];
  for (let v = yMin; v <= yMax + 1e-9; v += step) ticks.push(Math.round(v * 100) / 100);

  const series: { key: "total" | "s1" | "s2"; name: string; color: string }[] = [
    { key: "total", name: "Total", color: COLORS.total },
    { key: "s1", name: name1, color: COLORS.s1 },
    { key: "s2", name: name2, color: COLORS.s2 },
  ];

  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-3">
      <div className="mb-1 flex flex-wrap items-center justify-between gap-2 px-1">
        <h2 className="font-display text-base font-bold text-white">Resultados por competición</h2>
        <div className="flex gap-3 text-[11px] text-ice-100/70">
          {series.map((s) => (
            <span key={s.key} className="inline-flex items-center gap-1">
              <span className="inline-block h-0.5 w-4 rounded" style={{ background: s.color }} />
              {s.name}
            </span>
          ))}
        </div>
      </div>
      <div className="overflow-x-auto">
        <svg viewBox={`0 0 ${W} ${H}`} width={W} style={{ minWidth: "100%", maxWidth: "none" }} role="img" aria-label="Evolución de las puntuaciones del patinador">
          {ticks.map((t) => (
            <g key={t}>
              <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke="rgba(255,255,255,0.08)" />
              <text x={L - 6} y={y(t) + 3} textAnchor="end" fontSize="10" fill="rgba(255,255,255,0.5)">
                {t}
              </text>
            </g>
          ))}
          {pts.map((p, i) => (
            <text
              key={i}
              transform={`translate(${x(i) + 4},${H - B + 12}) rotate(-50)`}
              textAnchor="end"
              fontSize="10"
              fill="rgba(255,255,255,0.65)"
            >
              {p.label}
            </text>
          ))}
          {series.map((s) => {
            const segs: string[] = [];
            let cur = "";
            pts.forEach((p, i) => {
              const o = p.vals[s.key];
              if (!o) {
                if (cur) segs.push(cur);
                cur = "";
              } else cur += `${cur ? "L" : "M"}${x(i).toFixed(1)},${y(o.v).toFixed(1)}`;
            });
            if (cur) segs.push(cur);
            return (
              <g key={s.key}>
                {segs.map((d, k) => (
                  <path key={k} d={d} fill="none" stroke={s.color} strokeWidth="1.8" strokeLinejoin="round" />
                ))}
                {pts.map((p, i) => {
                  const o = p.vals[s.key];
                  if (!o) return null;
                  return (
                    <g key={i}>
                      <circle cx={x(i)} cy={y(o.v)} r="3.2" fill={s.color}>
                        <title>{`${p.title}\n${s.key === "total" ? "Total" : o.seg}: ${o.v.toFixed(2)}${o.rank != null ? ` · puesto ${o.rank}` : ""}`}</title>
                      </circle>
                      {o.rank != null && (
                        <text x={x(i)} y={y(o.v) - 7} textAnchor="middle" fontSize="9" fontWeight="700" fill={s.color}>
                          {o.rank}
                        </text>
                      )}
                    </g>
                  );
                })}
              </g>
            );
          })}
        </svg>
      </div>
      <p className="px-1 text-[10px] text-ice-100/40">
        El número sobre cada punto es el puesto en ese segmento (y el puesto final en el total). El eje no empieza en 0 para que se vean las
        diferencias. Las puntuaciones de categorías distintas (juvenil, sénior…) no son directamente comparables.
      </p>
    </div>
  );
}
