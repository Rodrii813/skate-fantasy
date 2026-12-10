import Link from "next/link";
import { scoresConfigured } from "@/lib/scoresDb";
import { getPerson, searchPeople } from "@/lib/scoresQueries";
import { getCompare, type CmpCell, type CmpSide } from "@/lib/scoresCompare";
import { categoryLabel } from "@/lib/scoresI18n";
import CompareFilters from "./CompareFilters";
import ShareCompare from "./ShareCompare";
import TrajectoryChart from "./TrajectoryChart";
import { compareImagePayload, compareImageUrl, type ImgLabels } from "@/lib/compareImage";
import type { T } from "@/lib/scoresI18n";
import { getT } from "@/lib/scoresT";
import { Crumbs, Flag, NotConfigured, RankBadge, f2, fmtDate } from "../_components/ui";

export const dynamic = "force-dynamic";

const imgLabels = (t: ReturnType<typeof getT>): ImgLabels => ({
  bestTotal: t("cmp_best_total"),
  best: t("cmp_best"),
  tes: t("cmp_avg_tes"),
  pcs: t("cmp_avg_pcs"),
  qoeJumps: t("cmp_qoe_jumps"),
  golds: t("golds"),
});

// Vista previa al compartir el enlace: la imagen resumen de la comparación. No se indexa (hay infinitas combinaciones).
export async function generateMetadata({ searchParams }: { searchParams: SP }) {
  const base = { title: "Compare", robots: { index: false, follow: false } };
  if (!scoresConfigured || !searchParams.a || !searchParams.b) return base;
  const t = getT();
  const data = await getCompare(searchParams.a, searchParams.b, {
    disc: searchParams.d,
    a: { year: searchParams.ya, cat: searchParams.ca, comp: searchParams.ka },
    b: { year: searchParams.yb, cat: searchParams.cb, comp: searchParams.kb },
  });
  const img = await compareImageUrl(compareImagePayload(data, imgLabels(t)));
  if (!img) return base;
  const title = data.kind === "ok" ? `${data.a.name} vs ${data.b.name}` : "Compare";
  return { ...base, title, openGraph: { title, images: [{ url: img, width: 1200, height: 630 }] }, twitter: { card: "summary_large_image" as const, title, images: [img] } };
}

// a, b: patinadores · qa, qb: texto de búsqueda · d: modalidad · ya/ca/ka y yb/cb/kb: año, categoría y competición de cada patinador
type SP = { a?: string; b?: string; qa?: string; qb?: string; d?: string; ya?: string; ca?: string; ka?: string; yb?: string; cb?: string; kb?: string; tr?: string };
const NO_FILTERS = { ya: undefined, ca: undefined, ka: undefined, yb: undefined, cb: undefined, kb: undefined };

const win = "font-bold text-gold";
const SEL = "w-full min-w-0 rounded-lg border border-white/15 bg-[#161b2e] px-2.5 py-2 text-sm text-white [color-scheme:dark]";
const OPT = "bg-[#161b2e] text-white";
// Quién gana una métrica (mayor es mejor salvo que se indique lo contrario).
function cmp(x: number | null | undefined, y: number | null | undefined, lowerBetter = false): [string, string] {
  if (x == null || y == null || x === y) return ["", ""];
  const xWins = lowerBetter ? x < y : x > y;
  return xWins ? [win, ""] : ["", win];
}
const num = (v: number | null | undefined) => (v == null ? "–" : f2(v));
const signed = (v: number | null | undefined) => (v == null ? "–" : (v > 0 ? "+" : "") + v.toFixed(2));
const pct = (v: number | null | undefined) => (v == null ? "–" : `${Math.round(v * 100)}%`);

// En móvil: la etiqueta ocupa una línea y los dos valores van debajo, en dos columnas (A izquierda, B derecha).
// En pantallas anchas: etiqueta y dos columnas de valores en una sola línea.
const COLS = "sm:grid-cols-[1fr_11rem_11rem]";

function Row({ label, a, b, ca, cb }: { label: string; a: React.ReactNode; b: React.ReactNode; ca?: string; cb?: string }) {
  return (
    <div className={`grid grid-cols-2 gap-x-3 gap-y-0.5 px-3 py-2 text-sm ${COLS} sm:items-center`}>
      <span className="col-span-2 min-w-0 break-words text-xs text-ice-100/60 sm:col-span-1 sm:text-sm sm:text-ice-100/70">{label}</span>
      <span className={`min-w-0 tabular-nums sm:text-right ${ca || "text-ice-50"}`}>{a}</span>
      <span className={`min-w-0 tabular-nums sm:text-right ${cb || "text-ice-50"}`}>{b}</span>
    </div>
  );
}

function Card({ title, head, children }: { title: string; head?: [string, string]; children: React.ReactNode }) {
  return (
    <div className="overflow-hidden rounded-2xl border border-white/10">
      <div className={`grid grid-cols-1 gap-x-3 bg-white/10 px-3 py-2 text-xs font-bold uppercase tracking-wider text-ice-100/80 ${COLS} sm:items-center`}>
        <span>{title}</span>
        {head ? (
          <>
            <span className="hidden truncate text-right normal-case sm:block">{head[0]}</span>
            <span className="hidden truncate text-right normal-case sm:block">{head[1]}</span>
          </>
        ) : null}
      </div>
      <div className="divide-y divide-white/5 bg-white/[0.03]">{children}</div>
    </div>
  );
}

function ElementCells({ x, t }: { x: CmpCell; t: T }) {
  if (!x.n) return <span className="text-ice-100/30">–</span>;
  return (
    <span className="block leading-tight">
      <span className="block text-sm font-semibold tabular-nums">{signed(x.qoe)} <span className="text-[10px] font-normal text-ice-100/40">QOE</span></span>
      <span className="block text-[11px] text-ice-100/50">
        {pct(x.noError)} {t("c_noerr").toLowerCase()} · {x.n}×
        {x.falls ? <span className="text-rose-400"> · {t("c_falls").toLowerCase()}: {x.falls}</span> : null}
      </span>
    </span>
  );
}

export default async function ComparePage({ searchParams }: { searchParams: SP }) {
  if (!scoresConfigured) return <NotConfigured />;
  const t = getT();

  const href = (over: Partial<SP>) => {
    const q = new URLSearchParams();
    const merged: SP = { ...searchParams, ...over };
    for (const [k, v] of Object.entries(merged)) if (v) q.set(k, v);
    const qs = q.toString();
    return `/scores/compare${qs ? `?${qs}` : ""}`;
  };

  const { a, b } = searchParams;
  const data = a && b ? await getCompare(a, b, { disc: searchParams.d, a: { year: searchParams.ya, cat: searchParams.ca, comp: searchParams.ka }, b: { year: searchParams.yb, cat: searchParams.cb, comp: searchParams.kb } }) : null;
  // La misma persona a los dos lados solo tiene sentido con filtros distintos (p. ej. su 2024 contra su 2026).
  const same = Boolean(a && b && a === b && data?.kind === "ok" && JSON.stringify(data.filter.a) === JSON.stringify(data.filter.b));
  // Enlace para compartir e imagen resumen: los mismos parámetros, sin los textos de búsqueda.
  const imgPayload = !same ? compareImagePayload(data, imgLabels(t)) : null;
  const shareQs = new URLSearchParams(Object.entries(searchParams).filter(([k, v]) => v && k !== "qa" && k !== "qb") as [string, string][]).toString();

  // Nombre de quien ya está elegido (si falta el otro lado todavía no hay comparación).
  const nameOf = async (id: string | undefined, fromData?: string) => (id ? fromData ?? (await getPerson(id))?.person.name ?? null : null);
  const dataName = (side: "a" | "b") => (data?.kind === "ok" || data?.kind === "noShared" ? data[side].name : undefined);
  const [nameA, nameB] = await Promise.all([nameOf(a, dataName("a")), nameOf(b, dataName("b"))]);
  const qa = (searchParams.qa || "").trim();
  const qb = (searchParams.qb || "").trim();
  const [peopleA, peopleB] = await Promise.all([
    !nameA && qa.length >= 2 ? searchPeople(qa) : Promise.resolve([]),
    !nameB && qb.length >= 2 ? searchPeople(qb) : Promise.resolve([]),
  ]);

  // Selector de cada lado: si ya hay patinador elegido se muestra su nombre; si no, buscador.
  const slot = (side: "a" | "b") => {
    const id = side === "a" ? a : b;
    const qk = side === "a" ? "qa" : "qb";
    const q = side === "a" ? qa : qb;
    const chosen = side === "a" ? nameA : nameB;
    const people = (side === "a" ? peopleA : peopleB).slice(0, 12);
    const label = side === "a" ? t("cmp_skater_a") : t("cmp_skater_b");
    if (id && chosen) {
      return (
        <div className="rounded-xl border border-white/10 bg-white/5 px-4 py-3">
          <div className="text-[10px] uppercase tracking-wider text-ice-100/50">{label}</div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Link href={`/scores/p/${id}`} className="font-semibold text-white hover:underline">
              {chosen}
            </Link>
            <Link href={href({ [side]: undefined, [qk]: undefined, d: undefined, ...NO_FILTERS })} className="text-xs text-accent hover:underline">
              {t("cmp_change")}
            </Link>
          </div>
        </div>
      );
    }
    return (
      <div className="rounded-xl border border-white/10 bg-white/5 px-4 py-3">
        <div className="text-[10px] uppercase tracking-wider text-ice-100/50">{label}</div>
        <form action="/scores/compare" className="mt-1 flex gap-2">
          {Object.entries(searchParams)
            .filter(([k, v]) => v && k !== qk && k !== "d")
            .map(([k, v]) => (
              <input key={k} type="hidden" name={k} value={v as string} />
            ))}
          <input
            type="text"
            name={qk}
            defaultValue={q}
            placeholder={t("search_ph")}
            className="min-w-0 flex-1 rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-sm text-ice-50 placeholder:text-ice-100/40 focus:outline-none focus:ring-1 focus:ring-accent"
          />
          <button className="rounded-lg border border-white/15 px-3 py-2 text-xs text-accent hover:border-white/40">{t("cmp_search")}</button>
        </form>
        {q.length >= 2 && (
          <div className="mt-2 divide-y divide-white/5 overflow-hidden rounded-lg border border-white/10">
            {people.length === 0 ? (
              <p className="px-3 py-2 text-xs text-ice-100/60">{t("no_results")}</p>
            ) : (
              people.map((p) => (
                <Link key={p.id} href={href({ [side]: p.id, [qk]: undefined, d: undefined, ...NO_FILTERS })} className="flex items-center justify-between gap-2 px-3 py-2 text-sm hover:bg-white/5">
                  <span className="truncate text-ice-50">{p.name}</span>
                  <span className="shrink-0 text-xs text-ice-100/50">
                    <Flag code={p.country} /> · {p.n}
                  </span>
                </Link>
              ))
            )}
          </div>
        )}
      </div>
    );
  };

  const A = data?.kind === "ok" ? data.a : null;
  const B = data?.kind === "ok" ? data.b : null;
  const sideNames: [string, string] = A && B ? [A.name, B.name] : ["", ""];

  const segNames = A && B ? Array.from(new Set([...A.segments, ...B.segments].map((s) => s.segment))) : [];
  const segOf = (s: CmpSide, name: string) => s.segments.find((x) => x.segment === name);
  const compNames = A && B ? Array.from(new Set([...A.components, ...B.components].map((c) => c.name))) : [];
  const compOf = (s: CmpSide, name: string) => s.components.find((x) => x.name === name)?.avg ?? null;

  return (
    <div className="space-y-5">
      <Crumbs items={[{ href: "/scores", label: t("results") }, { label: t("cmp_title") }]} />
      <div>
        <h1 className="font-display text-2xl font-extrabold tracking-tight text-white sm:text-3xl">{t("cmp_title")}</h1>
        <p className="mt-1 text-sm text-ice-100/60">{t("cmp_intro")}</p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        {slot("a")}
        {slot("b")}
      </div>

      {data?.kind === "ok" && !same && (
        <ShareCompare
          path={`/scores/compare?${shareQs}`}
          payload={imgPayload}
          title={`${data.a.name} vs ${data.b.name}`}
          labels={{ share: t("cmp_share"), copy: t("cmp_copy_link"), copied: t("cmp_copied"), story: t("cmp_img_story"), working: t("cmp_img_working") }}
        />
      )}

      {data?.kind === "missing" && <p className="text-sm text-ice-100/60">{t("cmp_missing")}</p>}
      {data?.kind === "noShared" && <p className="text-sm text-ice-100/60">{t("cmp_no_shared")}</p>}

      {data?.kind === "ok" && A && B && (
        <>
          {data.modalities.length > 1 && (
            <div className="flex flex-wrap gap-2 text-xs">
              {data.modalities.map((m) => (
                <Link
                  key={m}
                  href={href({ d: m, ...NO_FILTERS })}
                  className={`rounded-lg border px-3 py-1.5 ${
                    m === data.modality ? "border-indigo-500 bg-indigo-600/20 text-indigo-200" : "border-white/15 text-accent hover:border-white/40"
                  }`}
                >
                  {m}
                </Link>
              ))}
            </div>
          )}

          {(() => {
            const sides = [
              { key: "a" as const, name: A.name, facets: data.facets.a, f: data.filter.a, names: ["ya", "ca", "ka"] as [string, string, string] },
              { key: "b" as const, name: B.name, facets: data.facets.b, f: data.filter.b, names: ["yb", "cb", "kb"] as [string, string, string] },
            ];
            const active = sides.flatMap((x) => [x.f.year, x.f.cat, x.f.comp]).filter(Boolean).length;
            const summary = (x: (typeof sides)[number]) =>
              [x.f.year, x.f.cat ? categoryLabel(x.f.cat, t.locale) : null, x.f.comp ? x.facets.find((c) => c.k === x.f.comp)?.kn : null].filter(Boolean).join(" · ");
            const catLabels: Record<string, string> = {};
            for (const x of sides) for (const f of x.facets) if (f.c) catLabels[f.c] = categoryLabel(f.c, t.locale);
            return (
              <CompareFilters
                hidden={{ a: A.id, b: B.id, d: data.modality }}
                sides={sides.map((x) => ({ key: x.key, name: x.name, facets: x.facets, names: x.names, value: { y: x.f.year ?? "", c: x.f.cat ?? "", k: x.f.comp ?? "" } }))}
                labels={{ filters: t("cmp_filters"), year: t("cmp_year"), category: t("cmp_category"), competition: t("cmp_competition"), any: t("cmp_any"), apply: t("cmp_apply"), clear: t("cmp_clear") }}
                catLabels={catLabels}
                active={active}
                summary={active > 0 ? sides.map((x, i) => (summary(x) ? `${i === 0 ? "A" : "B"}: ${summary(x)}` : "")).filter(Boolean).join("  |  ") : ""}
                clearHref={href({ ...NO_FILTERS })}
              />
            );
          })()}

          {same ? (
            <p className="text-sm text-ice-100/60">{t("cmp_same")}</p>
          ) : A.participations === 0 && B.participations === 0 ? (
            <p className="text-sm text-ice-100/60">{t("cmp_no_data")}</p>
          ) : (
            <>
          {(A.participations === 0 || B.participations === 0) && (
            <p className="text-sm text-amber-400">{t("cmp_no_data_one", { n: A.participations === 0 ? A.name : B.name })}</p>
          )}

          {/* Móvil: nombres siempre a la vista al hacer scroll (en pantallas anchas van en la cabecera de cada tabla). */}
          <div className="sticky top-0 z-10 -mx-3 grid grid-cols-2 gap-3 border-b border-white/10 bg-[#0c1a26]/90 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur sm:hidden">
            <span className="truncate">{A.name}</span>
            <span className="truncate">{B.name}</span>
          </div>

          <Card title={t("cmp_summary")} head={sideNames}>
            {(
              [
                [t("cmp_participations"), A.participations, B.participations],
                [t("competitions"), A.competitions, B.competitions],
                [t("golds"), A.golds, B.golds],
                [t("silvers"), A.silvers, B.silvers],
                [t("bronzes"), A.bronzes, B.bronzes],
              ] as [string, number, number][]
            ).map(([k, x, y]) => {
              const [ca, cb] = cmp(x, y);
              return <Row key={k} label={k} a={x} b={y} ca={ca} cb={cb} />;
            })}
            {(() => {
              const [ca, cb] = cmp(A.bestTotal, B.bestTotal);
              return <Row label={t("cmp_best_total")} a={num(A.bestTotal)} b={num(B.bestTotal)} ca={ca} cb={cb} />;
            })()}
          </Card>

          {A.points.length + B.points.length >= 2 && (
            <TrajectoryChart
              title={t("cmp_trajectory")}
              note={t("cmp_traj_note")}
              ptsWord={t("cmp_traj_pts")}
              rankWord={t("cmp_traj_rank")}
              showAll={searchParams.tr === "all"}
              toggleHref={href({ tr: searchParams.tr === "all" ? undefined : "all" })}
              hiddenText={t("cmp_traj_hidden")}
              showAllText={t("cmp_traj_show_all")}
              showSameText={t("cmp_traj_show_same")}
              a={{ name: A.name, points: A.points }}
              b={{ name: B.name, points: B.points }}
            />
          )}

          {segNames.length > 0 && (
            <Card title={t("cmp_segments")} head={sideNames}>
              {segNames.map((name) => {
                const x = segOf(A, name);
                const y = segOf(B, name);
                const rows: [string, number | undefined, number | undefined][] = [
                  [t("cmp_best"), x?.best, y?.best],
                  [t("cmp_avg"), x?.avg, y?.avg],
                  [t("cmp_avg_tes"), x?.tes, y?.tes],
                  [t("cmp_avg_pcs"), x?.pcs, y?.pcs],
                ];
                return (
                  <div key={name}>
                    <div className="bg-white/[0.04] px-3 py-1.5 text-xs font-semibold text-ice-100/80">{name}</div>
                    {rows.map(([k, vx, vy]) => {
                      const [ca, cb] = cmp(vx, vy);
                      return <Row key={k} label={k} a={num(vx)} b={num(vy)} ca={ca} cb={cb} />;
                    })}
                  </div>
                );
              })}
            </Card>
          )}

          {compNames.length > 0 && (
            <Card title={t("cmp_components")} head={sideNames}>
              {compNames.map((name) => {
                const x = compOf(A, name);
                const y = compOf(B, name);
                const [ca, cb] = cmp(x, y);
                return <Row key={name} label={name} a={num(x)} b={num(y)} ca={ca} cb={cb} />;
              })}
            </Card>
          )}

          <div className="space-y-2">
            <h2 className="text-sm font-bold uppercase tracking-wider text-ice-100/80">{t("cmp_elements")}</h2>
            <p className="text-xs text-ice-100/50">{t("cmp_elements_note")}</p>
            {data.elements.length === 0 ? (
              <p className="text-sm text-ice-100/60">{t("cmp_no_elements")}</p>
            ) : (
              Array.from(new Set(data.elements.map((e) => e.group))).map((group) => (
                <Card key={group} title={group} head={sideNames}>
                  {data.elements
                    .filter((e) => e.group === group)
                    .map((e) => {
                      const [ca, cb] = cmp(e.a.qoe, e.b.qoe);
                      return <Row key={e.key} label={e.key} a={<ElementCells x={e.a} t={t} />} b={<ElementCells x={e.b} t={t} />} ca={ca} cb={cb} />;
                    })}
                </Card>
              ))
            )}
          </div>

          <div className="space-y-2">
            <h2 className="text-sm font-bold uppercase tracking-wider text-ice-100/80">{t("cmp_h2h")}</h2>
            {data.h2h.length === 0 ? (
              <p className="text-sm text-ice-100/60">{t("cmp_h2h_none")}</p>
            ) : (
              <>
                {(() => {
                  let wa = 0;
                  let wb = 0;
                  for (const h of data.h2h) {
                    if (h.a.rank == null || h.b.rank == null || h.a.rank === h.b.rank) continue;
                    if (h.a.rank < h.b.rank) wa++;
                    else wb++;
                  }
                  return <p className="text-sm text-ice-100/70">{t("cmp_h2h_score", { an: A.name, bn: B.name, a: wa, b: wb })}</p>;
                })()}
                <div className="divide-y divide-white/5 overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03]">
                  {data.h2h.map((h) => (
                    <div key={h.eventId} className="flex flex-col gap-2 px-3 py-2.5 sm:flex-row sm:items-center sm:gap-4">
                      <div className="min-w-0 flex-1">
                        <Link href={`/scores/c/${h.competitionId}`} className="block text-sm font-semibold leading-snug text-accent hover:underline">
                          {h.competition}
                        </Link>
                        <div className="text-xs text-ice-100/60">
                          <Link href={`/scores/e/${h.eventId}`} className="hover:underline">
                            {h.event}
                          </Link>
                          {h.date && <span className="text-ice-100/40"> · {fmtDate(new Date(h.date))}</span>}
                        </div>
                      </div>
                      <div className="grid shrink-0 grid-cols-2 gap-3 text-sm tabular-nums sm:flex sm:gap-6">
                        {[h.a, h.b].map((v, i) => (
                          <span key={i} className="min-w-0">
                            <span className="block truncate text-[10px] text-ice-100/50 sm:hidden">{i === 0 ? A.name : B.name}</span>
                            <span className="inline-flex items-center gap-1.5">
                              <RankBadge rank={v.rank} /> {num(v.total)}
                            </span>
                          </span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
