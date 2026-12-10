"use client";
// Gráfica de resultados de un patinador (estilo SkatingScores): una línea por segmento y el total,
// puntos juntos (anchura fija por competición, se desliza en horizontal y arranca en lo más reciente),
// puesto sobre cada punto con círculo de medalla, y una línea vertical con la categoría escrita en
// vertical cuando el patinador cambia de categoría (Junior → Senior).
import { useEffect, useRef, useState } from "react";
import { useLocale } from "@/lib/i18n/LocaleContext";
import { makeT } from "@/lib/scoresI18n";
import { segmentAt } from "./segmentName";

type Entry = {
  entryId: string;
  competition: string;
  event: string;
  category?: string | null;
  season?: string | null;
  date: Date | null;
  finalRank: number | null;
  points?: number | null;
  segRanks?: Record<string, number | { rank: number; total?: number }> | null;
  results: { total: number; rank: number | null; segment: string }[];
};

const COLORS = { total: "#f5c542", s1: "#60a5fa", s2: "#34d399" };
const MEDAL: Record<number, string> = { 1: "#f5c542", 2: "#c0c7d1", 3: "#d4915a" };

const niceStep = (range: number) => {
  const raw = range / 5;
  const pow = Math.pow(10, Math.floor(Math.log10(raw || 1)));
  const n = raw / pow;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * pow;
};

const catLabel = (c?: string | null) => {
  const t = (c ?? "").toUpperCase().replace(/[^A-ZÁÉÍÓÚÑ]/g, "");
  if (!t) return "";
  if (t.startsWith("JUV") || t.startsWith("JUNIOR")) return "JUNIOR";
  if (t.startsWith("SEN")) return "SENIOR";
  return t.slice(0, 8);
};


// Etiqueta corta del eje: abrevia palabras largas y recorta; el nombre completo va en el tooltip.
const ABBR: [RegExp, string][] = [
  [/World Skate/gi, "WS"],
  [/Championships?/gi, "Champ."],
  [/European/gi, "Eur."],
  [/Semifinal/gi, "Semi"],
  [/International/gi, "Int."],
  [/Artistic/gi, "Art."],
];
const shortLabel = (n: string) => {
  let t = n;
  for (const [re, r] of ABBR) t = t.replace(re, r);
  t = t.replace(/\s+/g, " ").trim();
  return t.length > 30 ? t.slice(0, 29).trim() + "…" : t;
};

type Pt = { label: string; title: string; cat: string; season: string; vals: Record<"total" | "s1" | "s2", { v: number; rank: number | null; seg: string } | null> };

export default function SkaterChart({ entries, name1, name2 }: { entries: Entry[]; name1: string; name2: string }) {
  const { locale } = useLocale();
  const t = makeT(locale);
  const scroller = useRef<HTMLDivElement>(null);
  const [showAll, setShowAll] = useState(false);
  const [avail, setAvail] = useState(0);
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const measure = () => setAvail(el.clientWidth);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollLeft = el.scrollWidth;
  }, [entries.length, avail, showAll]);

  const allPts: Pt[] = [...entries]
    .filter((e) => e.results.length)
    .sort((a, b) => (a.date ? new Date(a.date).getTime() : 0) - (b.date ? new Date(b.date).getTime() : 0))
    .map((e) => ({
      label: shortLabel(e.competition),
      title: `${e.competition} · ${e.event}`,
      cat: catLabel(e.category),
      season: e.season ?? "",
      vals: {
        s1: (() => {
          const r = segmentAt(e.results, 0);
          if (r) return { v: r.total, rank: r.rank, seg: r.segment };
          // Corto sin acta: puntuación calculada (total oficial − libre) y puesto, guardados en segRanks.
          for (const [k, v] of Object.entries(e.segRanks ?? {})) if (/short|style/i.test(k) && typeof v === "object" && v.total != null) return { v: v.total, rank: v.rank, seg: k };
          return null;
        })(),
        s2: (() => { const r = segmentAt(e.results, 1); return r ? { v: r.total, rank: r.rank, seg: r.segment } : null; })(),
        // El total solo se dibuja si hay corto Y libre; con un único segmento sería un punto repetido
        // que hace saltar la línea de golpe.
        // Excepción: con un solo programa con acta (el otro sin publicar) pero total oficial distinto del programa,
        // se dibuja el total oficial del acta FINAL.
        total:
          e.results.length >= 2
            ? { v: e.points ?? e.results.reduce((a, r) => a + r.total, 0), rank: e.finalRank, seg: "Total" }
            : e.results.length === 1 && e.points != null && Math.abs(e.points - e.results[0].total) > 0.01
              ? { v: e.points, rank: e.finalRank, seg: "Total" }
              : null,
      },
    }));
  // Por defecto solo las pruebas completas (con total de corto + libre): las de un único segmento tienen
  // puntuaciones de otra escala y rompen la línea. Si quedan menos de 2, se enseñan todas.
  const complete = allPts.filter((p) => p.vals.total);
  const hidden = allPts.length - complete.length;
  const fullOnly = !showAll && hidden > 0 && complete.length >= 2;
  const pts = fullOnly ? complete : allPts;
  if (pts.length < 2) return null;

  // Etiqueta más larga: reserva sitio a la izquierda y abajo para que ningún nombre se corte.
  const longest = Math.max(...pts.map((p) => p.label.length));
  const labelPx = longest * 5.4; // ancho aprox. de la etiqueta a 10px
  const B = Math.min(190, Math.max(80, labelPx * 0.87 + 18)); // alto = largo·sen(60°)
  const PAD = Math.max(30, labelPx * 0.5 + 8); // sobresale a la izquierda = largo·cos(60°)
  const H = 250 + B;
  const T = 26;
  // Paso mínimo fijo (puntos juntos, se notan altibajos); si hay pocos puntos en PC, se reparte hasta 110px.
  const fill = avail > 0 ? (avail - PAD - 30) / Math.max(pts.length - 1, 1) : 0;
  const STEP = Math.min(110, Math.max(54, fill));
  const W = PAD + 30 + (pts.length - 1) * STEP;
  const vals = pts.flatMap((p) => [p.vals.s1, p.vals.s2, p.vals.total]).filter(Boolean).map((o) => (o as { v: number }).v);
  const max = Math.max(...vals);
  const min = Math.min(...vals);
  const step = niceStep(Math.max(max - min, 1) * 1.15);
  const yMax = Math.ceil((max + step * 0.35) / step) * step;
  const yMin = Math.max(0, Math.floor((min - step * 0.35) / step) * step);
  const x = (i: number) => PAD + i * STEP;
  const y = (v: number) => T + ((yMax - v) * (H - T - B)) / (yMax - yMin || 1);
  const ticks: number[] = [];
  for (let v = yMin; v <= yMax + 1e-9; v += step) ticks.push(Math.round(v * 100) / 100);

  // Grupos consecutivos por categoría
  const groups: { cat: string; from: number; to: number }[] = [];
  pts.forEach((p, i) => {
    const g = groups[groups.length - 1];
    if (g && g.cat === p.cat) g.to = i;
    else groups.push({ cat: p.cat, from: i, to: i });
  });
  const multi = groups.length > 1;
  // Fondo alterno por temporada (gris / normal cada vez que cambia de temporada).
  const seasons: { season: string; from: number; to: number }[] = [];
  pts.forEach((p, i) => {
    const g = seasons[seasons.length - 1];
    if (g && g.season === p.season) g.to = i;
    else seasons.push({ season: p.season, from: i, to: i });
  });
  const bandStart = (g: { from: number }) => (g.from === 0 ? 0 : (x(g.from - 1) + x(g.from)) / 2);
  const bandEnd = (g: { to: number }) => (g.to === pts.length - 1 ? W : (x(g.to) + x(g.to + 1)) / 2);

  const series: { key: "total" | "s1" | "s2"; name: string; color: string }[] = [
    { key: "total", name: t("total"), color: COLORS.total },
    { key: "s1", name: name1, color: COLORS.s1 },
    { key: "s2", name: name2, color: COLORS.s2 },
  ];

  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-3">
      <h2 className="px-1 font-display text-base font-bold text-white">{t("chart_title")}</h2>
      {hidden > 0 && complete.length >= 2 && (
        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 px-1 text-[11px] text-ice-100/55">
          <span>{fullOnly ? t("chart_hidden", { n: hidden }) : t("chart_showing_all")}</span>
          <button type="button" onClick={() => setShowAll((v) => !v)} className="text-accent hover:underline">
            {fullOnly ? t("cmp_traj_show_all") : t("chart_only_full")}
          </button>
        </div>
      )}
      <div className="mb-2 mt-1 flex flex-wrap gap-x-3 gap-y-1 px-1 text-[11px] text-ice-100/70">
        {series.map((s) => (
          <span key={s.key} className="inline-flex items-center gap-1">
            <span className="inline-block h-0.5 w-4 rounded" style={{ background: s.color }} />
            {s.name}
          </span>
        ))}
      </div>
      <div className="flex">
        {/* Eje Y fijo (no se desliza) */}
        <svg width={34} height={H} className="shrink-0">
          {ticks.map((t) => (
            <text key={t} x={30} y={y(t) + 3} textAnchor="end" fontSize="10" fill="rgba(255,255,255,0.55)">
              {t}
            </text>
          ))}
        </svg>
        <div ref={scroller} className="overflow-x-auto">
          <svg width={W} height={H} style={{ maxWidth: "none" }} role="img" aria-label={t("chart_aria")}>
            {seasons.length > 1 &&
              seasons.map((g, k) => (
                <g key={k}>
                  {k % 2 === 1 && (
                    <rect x={bandStart(g)} y={T - 8} width={bandEnd(g) - bandStart(g)} height={H - B - T + 8} fill="rgba(255,255,255,0.06)" />
                  )}
                  {g.season && (
                    <text x={bandStart(g) + 5} y={T - 12} fontSize="9" fontWeight="700" fill="rgba(255,255,255,0.45)">
                      {g.season}
                    </text>
                  )}
                </g>
              ))}
            {ticks.map((t) => (
              <line key={t} x1={0} x2={W} y1={y(t)} y2={y(t)} stroke="rgba(255,255,255,0.08)" />
            ))}
            {pts.map((_, i) => (
              <line key={i} x1={x(i)} x2={x(i)} y1={T - 8} y2={H - B} stroke="rgba(255,255,255,0.05)" />
            ))}
            {multi &&
              groups.slice(1).map((g, k) => {
                const xm = (x(g.from - 1) + x(g.from)) / 2;
                const left = groups[k];
                return (
                  <g key={k}>
                    <line x1={xm} x2={xm} y1={T - 8} y2={H - B} stroke="rgba(255,255,255,0.45)" strokeWidth="1.5" />
                    {[left, g].map((gg, side) => {
                      const letters = gg.cat.split("");
                      const cx = side === 0 ? xm - 9 : xm + 9;
                      return (
                        <text key={side} fontSize="9" fontWeight="700" fill="rgba(255,255,255,0.4)" textAnchor="middle">
                          {letters.map((ch, j) => (
                            <tspan key={j} x={cx} y={T + 4 + j * 11}>
                              {ch}
                            </tspan>
                          ))}
                        </text>
                      );
                    })}
                  </g>
                );
              })}
            {pts.map((p, i) => (
              <text
                key={i}
                transform={`translate(${x(i) + 5},${H - B + 12}) rotate(-60)`}
                textAnchor="end"
                fontSize="10"
                fill="rgba(255,255,255,0.7)"
              >
                {p.label}
              </text>
            ))}
            {series.map((s) => {
              // Tramos entre puntos consecutivos: línea continua si son competiciones contiguas;
              // discontinua si en medio hay competiciones sin dato de esta serie (salta el hueco).
              const segs: { d: string; dashed: boolean }[] = [];
              let prev = -1;
              pts.forEach((p, i) => {
                const o = p.vals[s.key];
                if (!o) return;
                if (prev >= 0) {
                  const po = pts[prev].vals[s.key]!;
                  segs.push({
                    d: `M${x(prev).toFixed(1)},${y(po.v).toFixed(1)}L${x(i).toFixed(1)},${y(o.v).toFixed(1)}`,
                    dashed: i - prev > 1,
                  });
                }
                prev = i;
              });
              return (
                <g key={s.key}>
                  {segs.map((g, k) => (
                    <path
                      key={k}
                      d={g.d}
                      fill="none"
                      stroke={s.color}
                      strokeWidth="2"
                      strokeLinejoin="round"
                      strokeDasharray={g.dashed ? "4 4" : undefined}
                      opacity={g.dashed ? 0.6 : 1}
                    />
                  ))}
                  {pts.map((p, i) => {
                    const o = p.vals[s.key];
                    if (!o) return null;
                    const medal = o.rank != null ? MEDAL[o.rank] : undefined;
                    return (
                      <g key={i}>
                        <circle cx={x(i)} cy={y(o.v)} r="4" fill={s.color}>
                          <title>{`${p.title}\n${s.key === "total" ? t("total") : o.seg}: ${o.v.toFixed(2)}${o.rank != null ? ` · ${t("chart_rank")} ${o.rank}` : ""}`}</title>
                        </circle>
                        {o.rank != null && (
                          <g>
                            {medal && <circle cx={x(i)} cy={y(o.v) - 14} r="8" fill={medal} opacity="0.9" />}
                            <text
                              x={x(i)}
                              y={y(o.v) - 11}
                              textAnchor="middle"
                              fontSize="10"
                              fontWeight="700"
                              fill={medal ? "#0b1020" : "rgba(255,255,255,0.8)"}
                            >
                              {o.rank}
                            </text>
                          </g>
                        )}
                      </g>
                    );
                  })}
                </g>
              );
            })}
          </svg>
        </div>
      </div>
      <p className="px-1 pt-2 text-[10px] text-ice-100/40">
        {t("chart_swipe")}
        {t("chart_note")}
        {seasons.length > 1 && t("chart_seasons")}
        {multi && t("chart_cats")}
      </p>
    </div>
  );
}
