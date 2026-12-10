import Link from "next/link";
import type { CmpPoint } from "@/lib/scoresCompare";

// Trayectoria de dos patinadores: puntuación total de cada prueba (eje vertical), pruebas por orden cronológico
// (eje horizontal, las que comparten los dos quedan en la misma columna), puesto sobre cada punto y puesto
// resaltadas. Los años se separan con bandas. Es SVG puro: no necesita JavaScript en el navegador.
// En móvil la gráfica se desplaza en horizontal (cada prueba tiene un ancho mínimo para que se lea).

const COL_A = "#8b9bff";
const COL_B = "#2fb6a3";

// "World Skate Games 2022 - Buenos Aires" -> "WSG Buenos Aires"; quita el año y recorta.
function shortComp(name: string): string {
  let n = name.replace(/\b(19|20)\d{2}\b/g, "").replace(/\s{2,}/g, " ").trim();
  n = n.replace(/World Skate Games/i, "WSG").replace(/World Championships/i, "Mundial").replace(/European Championships/i, "Europeo").replace(/Campeonato de España/i, "C. España").replace(/Campeonato Nacional/i, "C. Nacional").replace(/Campionato Italiano/i, "C. Italiano");
  n = n.replace(/\s*-\s*$/, "").replace(/\s+-\s+/, " · ");
  return n.length > 24 ? n.slice(0, 23).trimEnd() + "…" : n;
}

function niceTicks(min: number, max: number, n = 6): number[] {
  const span = Math.max(max - min, 1);
  const raw = span / n;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw;
  const start = Math.floor(min / step) * step;
  const out: number[] = [];
  for (let v = start; v <= max + step * 0.5; v += step) out.push(Math.round(v * 100) / 100);
  return out;
}

interface Slot {
  key: string;
  season: string;
  label: string;
  a?: CmpPoint;
  b?: CmpPoint;
  sort: string;
}

export default function TrajectoryChart({
  title,
  note,
  ptsWord,
  rankWord,
  showAll,
  toggleHref,
  hiddenText,
  showAllText,
  showSameText,
  a: a0,
  b: b0,
}: {
  title: string;
  note: string;
  ptsWord: string;
  rankWord: string;
  showAll: boolean;
  toggleHref: string;
  hiddenText: string;
  showAllText: string;
  showSameText: string;
  a: { name: string; points: CmpPoint[] };
  b: { name: string; points: CmpPoint[] };
}) {
  // Solo pruebas comparables: se queda con el nº de segmentos más habitual (en empate, el mayor) para que una
  // prueba de un solo segmento (~90 pts) no se mezcle con otras de dos segmentos (~250-300 pts).
  const allPts = [...a0.points, ...b0.points];
  const freq = new Map<number, number>();
  allPts.forEach((p) => freq.set(p.segs, (freq.get(p.segs) ?? 0) + 1));
  const main = [...freq.entries()].sort((x, y) => y[1] - x[1] || y[0] - x[0])[0]?.[0];
  const keep = (p: CmpPoint) => showAll || main == null || p.segs === main;
  const a = { name: a0.name, points: a0.points.filter(keep) };
  const b = { name: b0.name, points: b0.points.filter(keep) };
  const hidden = allPts.length - a.points.length - b.points.length;

  // Una columna por prueba; si los dos compitieron en la misma, comparten columna.
  const slots = new Map<string, Slot>();
  const add = (p: CmpPoint, side: "a" | "b") => {
    const s: Slot = slots.get(p.eventId) ?? { key: p.eventId, season: p.season, label: shortComp(p.comp), sort: p.date ?? p.season };
    s[side] = p;
    if (p.date && (!s.sort || p.date < s.sort)) s.sort = p.date;
    slots.set(p.eventId, s);
  };
  a.points.forEach((p) => add(p, "a"));
  b.points.forEach((p) => add(p, "b"));
  const cols = [...slots.values()].sort((x, y) => x.sort.localeCompare(y.sort));
  if (cols.length === 0) return null;

  const all = [...a.points, ...b.points].map((p) => p.total);
  const lo = Math.min(...all);
  const hi = Math.max(...all);
  const pad = Math.max((hi - lo) * 0.18, 6);
  const ticks = niceTicks(Math.max(0, lo - pad), hi + pad);
  const yMin = ticks[0];
  const yMax = ticks[ticks.length - 1];

  const COLW = 56;
  const L = 44; // margen izquierdo (números del eje)
  const R = 12;
  const T = 40;
  const PLOT_H = 230;
  const LABEL_H = 128; // espacio para los nombres girados
  const W = L + R + cols.length * COLW;
  const H = T + PLOT_H + LABEL_H;
  const x = (i: number) => L + i * COLW + COLW / 2;
  const xs = (c: Slot, i: number, side: "a" | "b") => (c.a && c.b ? x(i) + (side === "a" ? -7 : 7) : x(i));
  const y = (v: number) => T + PLOT_H - ((v - yMin) / (yMax - yMin || 1)) * PLOT_H;

  // Bandas por temporada
  const bands: { season: string; from: number; to: number }[] = [];
  cols.forEach((c, i) => {
    const last = bands[bands.length - 1];
    if (last && last.season === c.season) last.to = i;
    else bands.push({ season: c.season, from: i, to: i });
  });

  const draw = (side: "a" | "b", color: string, name: string) => {
    const pts = cols
      .map((c, i) => (c[side] ? ([xs(c, i, side), y(c[side]!.total)] as const) : null))
      .filter((v): v is readonly [number, number] => v != null);
    return (
      <g key={side}>
        {pts.length > 1 && <polyline points={pts.map(([px, py]) => `${px},${py}`).join(" ")} fill="none" stroke={color} strokeWidth={2.5} strokeLinejoin="round" opacity={0.85} />}
        {cols.map((c, i) => {
          const p = c[side];
          if (!p) return null;
          const cx = xs(c, i, side);
          const cy = y(p.total);
          return (
            <g key={side + c.key}>
              <title>{`${name} · ${p.comp} · ${p.event}${p.category ? ` (${p.category})` : ""}: ${p.total.toFixed(2)} ${ptsWord}${p.rank != null ? ` · ${rankWord} ${p.rank}` : ""}`}</title>
              <circle cx={cx} cy={cy} r={5} fill={color} stroke="#0c1a26" strokeWidth={1.5} />
              {p.rank != null && (
                <text x={cx} y={cy - 11} textAnchor="middle" fontSize={11} fontWeight={700} fill="#e6eef5" stroke="#0c1a26" strokeWidth={3} paintOrder="stroke">
                  {p.rank}
                </text>
              )}
            </g>
          );
        })}
      </g>
    );
  };

  return (
    <div className="overflow-hidden rounded-2xl border border-white/10">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 bg-white/10 px-3 py-2 text-xs">
        <span className="font-bold uppercase tracking-wider text-ice-100/80">{title}</span>
        <span className="flex items-center gap-1.5 text-white"><i className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: COL_A }} /> <span className="truncate">{a.name}</span></span>
        <span className="flex items-center gap-1.5 text-white"><i className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: COL_B }} /> <span className="truncate">{b.name}</span></span>
      </div>
      <div className="overflow-x-auto bg-white/[0.03] px-1 pt-2 [color-scheme:dark]">
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={title} style={{ minWidth: W }}>
          {bands.map((bd, i) => (
            <g key={bd.season + i}>
              <rect x={L + bd.from * COLW} y={T} width={(bd.to - bd.from + 1) * COLW} height={PLOT_H} fill={i % 2 === 0 ? "rgba(255,255,255,0.05)" : "rgba(255,255,255,0)"} />
              <text x={L + bd.from * COLW + 6} y={14} textAnchor="start" fontSize={11} fontWeight={600} fill="rgba(200,215,230,0.7)">{bd.season}</text>
            </g>
          ))}
          {ticks.map((v) => (
            <g key={v}>
              <line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke="rgba(255,255,255,0.08)" />
              <text x={L - 6} y={y(v) + 4} textAnchor="end" fontSize={10} fill="rgba(200,215,230,0.6)">{v}</text>
            </g>
          ))}
          {cols.map((c, i) => (
            <text key={c.key} transform={`translate(${x(i) + 4},${T + PLOT_H + 10}) rotate(60)`} fontSize={10} fill="rgba(200,215,230,0.75)">{c.label}</text>
          ))}
          {draw("a", COL_A, a.name)}
          {draw("b", COL_B, b.name)}
        </svg>
      </div>
      <p className="bg-white/[0.03] px-3 pb-2.5 text-[11px] text-ice-100/45">
        {note}
        {hidden > 0 && !showAll && (
          <>
            {" "}{hiddenText.replace("{n}", String(hidden))}{" "}
            <Link href={toggleHref} scroll={false} className="text-accent hover:underline">{showAllText}</Link>
          </>
        )}
        {showAll && main != null && (
          <>
            {" "}<Link href={toggleHref} scroll={false} className="text-accent hover:underline">{showSameText}</Link>
          </>
        )}
      </p>
    </div>
  );
}
