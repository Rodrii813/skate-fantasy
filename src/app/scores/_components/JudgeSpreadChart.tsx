import { Flag } from "./ui";

// Dispersión de las notas de los jueces: una fila por patinador (por puesto); cada punto es la nota de un juez
// con su NÚMERO dentro (no depende del color: se lee igual con daltonismo), la línea fina une la nota más baja
// con la más alta y la marca dorada es el valor oficial del panel. Los nombres no se recortan: se parten en
// varias líneas, con la bandera del país al lado. Servidor puro, sin JavaScript en el navegador.

export interface SpreadRow {
  id: string;
  rank: number | null;
  label: string; // "Nombre" o "Nombre / Pareja"
  origin: string; // país o club
  panel: number;
  vals: (number | null)[]; // una por juez (J1, J2…)
}
export interface SpreadJudge {
  n: number; // 1, 2, 3…
  name?: string;
  country?: string;
}

function niceTicks(min: number, max: number, n = 6): number[] {
  const span = Math.max(max - min, 0.5);
  const raw = span / n;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw;
  const out: number[] = [];
  for (let v = Math.ceil(min / step) * step; v <= max + 1e-9; v += step) out.push(Math.round(v * 100) / 100);
  return out;
}

const S = 480; // ancho de la zona de puntos (px)
const ROW = 46;
const R = 7;
const LANES = [0, -11, 11];

// Reparte los puntos que caen casi en el mismo valor en tres "carriles" verticales para que no se tapen.
function place(xs: number[]): number[] {
  const order = xs.map((_, i) => i).sort((a, b) => xs[a] - xs[b]);
  const laneX: number[][] = LANES.map(() => []);
  const lane = new Array<number>(xs.length).fill(0);
  for (const i of order) {
    let pick = 0;
    for (let l = 0; l < LANES.length; l++) {
      if (laneX[l].every((px) => Math.abs(px - xs[i]) >= R * 2 + 1)) {
        pick = l;
        break;
      }
      pick = (l + 1) % LANES.length;
    }
    laneX[pick].push(xs[i]);
    lane[i] = pick;
  }
  return lane;
}

export default function JudgeSpreadChart({
  title,
  note,
  rows,
  judges,
  spreadLabel,
}: {
  title: string;
  note?: string;
  rows: SpreadRow[];
  judges: SpreadJudge[];
  spreadLabel: string;
}) {
  const all = rows.flatMap((r) => [...r.vals.filter((v): v is number => v != null), r.panel]).filter((v) => Number.isFinite(v));
  if (rows.length === 0 || all.length === 0) return null;
  const lo0 = Math.min(...all);
  const hi0 = Math.max(...all);
  const pad = Math.max((hi0 - lo0) * 0.05, 0.4);
  const lo = lo0 - pad;
  const hi = hi0 + pad;
  const PADX = R + 4;
  const x = (v: number) => PADX + ((v - lo) / (hi - lo || 1)) * (S - PADX * 2);
  const ticks = niceTicks(lo, hi);

  return (
    <section className="space-y-2">
      <h2 className="font-display text-lg font-bold text-white">{title}</h2>
      <div className="overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03]">
        <div className="flex flex-wrap gap-x-4 gap-y-1 border-b border-white/5 px-3 py-2 text-[11px] text-ice-100/70">
          {judges.map((j) => (
            <span key={j.n} className="inline-flex items-center gap-1.5">
              <i className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-[#dbeafe] text-[9px] font-bold not-italic text-[#0c1a26]">{j.n}</i>
              {j.name ?? `J${j.n}`}
              {j.country && <span className="text-ice-100/40">({j.country})</span>}
            </span>
          ))}
          <span className="inline-flex items-center gap-1.5">
            <i className="inline-block h-3.5 w-[3px] rounded-sm bg-gold" />
            Panel
          </span>
        </div>

        <div className="overflow-x-auto [color-scheme:dark]">
          <div style={{ minWidth: 208 + S + 56 }}>
            {rows.map((r, i) => {
              const vs = r.vals.filter((v): v is number => v != null);
              const mn = vs.length ? Math.min(...vs) : null;
              const mx = vs.length ? Math.max(...vs) : null;
              const idx = r.vals.map((v, j) => (v == null ? -1 : j)).filter((j) => j >= 0);
              const lane = place(idx.map((j) => x(r.vals[j]!)));
              const cy = ROW / 2;
              return (
                <div key={r.id} className={`flex items-center ${i % 2 === 0 ? "bg-white/[0.03]" : ""}`} style={{ minHeight: ROW }}>
                  <div className="flex w-[208px] shrink-0 items-center gap-2 px-3 py-1.5">
                    <span className="w-5 shrink-0 text-right text-[11px] tabular-nums text-ice-100/50">{r.rank ?? ""}</span>
                    <div className="min-w-0 text-[11px] leading-snug text-ice-50 [overflow-wrap:anywhere]">
                      {r.label}
                      <Flag code={r.origin} className="ml-1.5 align-middle text-[10px] text-ice-100/45" />
                    </div>
                  </div>
                  <svg width={S} height={ROW} className="shrink-0" role="img" aria-label={r.label}>
                    {ticks.map((v) => (
                      <line key={v} x1={x(v)} x2={x(v)} y1={0} y2={ROW} stroke="rgba(255,255,255,0.07)" />
                    ))}
                    {mn != null && mx != null && <line x1={x(mn)} x2={x(mx)} y1={cy} y2={cy} stroke="rgba(255,255,255,0.35)" strokeWidth={1.5} />}
                    <rect x={x(r.panel) - 1.5} y={cy - 17} width={3} height={34} rx={1} fill="#f5c451" />
                    {idx.map((j, k) => (
                      <g key={j}>
                        <circle cx={x(r.vals[j]!)} cy={cy + LANES[lane[k]]} r={R} fill="#dbeafe" stroke="#0c1a26" strokeWidth={1}>
                          <title>{`${judges[j]?.name ?? "J" + (j + 1)} (${j + 1}) · ${r.label}: ${r.vals[j]!.toFixed(2)}`}</title>
                        </circle>
                        <text x={x(r.vals[j]!)} y={cy + LANES[lane[k]] + 3} textAnchor="middle" fontSize={9} fontWeight={700} fill="#0c1a26" pointerEvents="none">
                          {j + 1}
                        </text>
                      </g>
                    ))}
                  </svg>
                  <div className="w-14 shrink-0 pl-2 text-[10px] tabular-nums text-ice-100/55">{mn != null && mx != null ? `${spreadLabel} ${(mx - mn).toFixed(1)}` : ""}</div>
                </div>
              );
            })}
            <div className="flex items-center">
              <div className="w-[208px] shrink-0" />
              <svg width={S} height={22} className="shrink-0">
                {ticks.map((v) => (
                  <text key={v} x={x(v)} y={14} textAnchor="middle" fontSize={10} fill="rgba(200,215,230,0.6)">
                    {v}
                  </text>
                ))}
              </svg>
            </div>
          </div>
        </div>
      </div>
      {note && <p className="px-1 text-[11px] text-ice-100/40">{note}</p>}
    </section>
  );
}
