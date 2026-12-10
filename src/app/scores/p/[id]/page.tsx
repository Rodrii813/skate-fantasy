import Link from "next/link";
import { notFound } from "next/navigation";
import { scoresConfigured } from "@/lib/scoresDb";
import { getPerson, modalityOf } from "@/lib/scoresQueries";
import { RECAP_YEARS } from "@/lib/scoresRecap";
import { getT } from "@/lib/scoresT";
import { compKind, KIND_GROUPS } from "@/lib/scoresFilters";
import { Crumbs, Flag, NotConfigured, RankBadge, f2, fmtDate } from "../../_components/ui";
import ShowMoreList from "../../_components/ShowMoreList";
import SkaterChart from "../../_components/SkaterChart";
import PersonalBestsCard from "../../_components/PersonalBestsCard";
import { pbTags, type PBEntry } from "../../_components/personalBests";
import { segmentName, segmentAt } from "../../_components/segmentName";
import { ChartWall, isLoggedIn } from "../../_components/gate";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: { id: string } }) {
  if (!scoresConfigured) return { title: "Patinador" };
  const p = await getPerson(params.id);
  return { title: p ? p.person.name : "Patinador" };
}

export default async function PersonPage({ params, searchParams }: { params: { id: string }; searchParams: { d?: string; y?: string; lv?: string } }) {
  if (!scoresConfigured) return <NotConfigured />;
  const t = getT();
  const data = await getPerson(params.id);
  if (!data) notFound();
  const { person, entries: allEntries } = data;

  // Quien compite en varias modalidades (Free Skating, Solo Dance…) tiene un perfil por modalidad:
  // gráfica, récords y tablas no se mezclan.
  const counts = new Map<string, number>();
  for (const e of allEntries) counts.set(modalityOf(e), (counts.get(modalityOf(e)) ?? 0) + 1);
  const modalities = [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([k]) => k);
  const selected = searchParams.d && modalities.includes(searchParams.d) ? searchParams.d : modalities[0];
  const entries = modalities.length > 1 ? allEntries.filter((e) => modalityOf(e) === selected) : allEntries;
  const dq = modalities.length > 1 ? `?d=${encodeURIComponent(selected)}` : "";

  // Nivel de las competiciones: internacionales (Mundial/WSG, Europeo, Panamericano, AIS/AWC, copas) frente a
  // nacionales (campeonatos y trofeos). Solo se ofrece si el patinador tiene de los dos tipos; por defecto,
  // internacionales cuando tiene al menos 2, para que sus marcas y su gráfica no mezclen niveles.
  const INTL = new Set<string>(KIND_GROUPS[0].kinds);
  const isIntl = (e: { competition: string }) => INTL.has(compKind(e.competition));
  const nIntl = entries.filter(isIntl).length;
  const nNat = entries.length - nIntl;
  const hasBoth = nIntl > 0 && nNat > 0;
  const level: "all" | "int" | "nat" = !hasBoth ? "all" : searchParams.lv === "all" || searchParams.lv === "int" || searchParams.lv === "nat" ? searchParams.lv : nIntl >= 2 ? "int" : "all";
  const levelEntries = level === "int" ? entries.filter(isIntl) : level === "nat" ? entries.filter((e) => !isIntl(e)) : entries;
  const levelSeasons = Array.from(new Set(levelEntries.map((e) => e.season))).sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));

  const seasons = Array.from(new Set(entries.map((e) => e.season))).sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));
  // Puesto final de la participación; si la prueba solo tuvo un segmento y no hay clasificación final, el de ese segmento.
  const placing = (e: (typeof entries)[number]) => e.finalRank ?? (e.results.length === 1 ? e.results[0].rank : null);
  // Año (temporada) elegido para el palmarés y las tarjetas; vacío = global.
  const year = searchParams.y && seasons.includes(searchParams.y) ? searchParams.y : "";
  const scoped = year ? entries.filter((e) => e.season === year) : entries;
  const yearHref = (y: string) => {
    const q = new URLSearchParams();
    if (modalities.length > 1) q.set("d", selected);
    if (y) q.set("y", y);
    if (hasBoth && searchParams.lv) q.set("lv", searchParams.lv);
    const qs = q.toString();
    return `/scores/p/${person.id}${qs ? `?${qs}` : ""}`;
  };
  const podiums = scoped
    .filter((e) => { const r = placing(e); return r != null && r <= 3; })
    .sort((a, b) => (b.date ? new Date(b.date).getTime() : 0) - (a.date ? new Date(a.date).getTime() : 0));
  const best = (i: number) => scoped.reduce((m, e) => Math.max(m, segmentAt(e.results, i)?.total ?? 0), 0);
  const bestEvent = scoped.reduce((m, e) => Math.max(m, e.results.reduce((acc, r) => acc + r.total, 0)), 0);
  const name1 = segmentName(entries, 0, "1º segmento");
  const name2 = segmentName(entries, 1, "2º segmento");
  const tags = pbTags(levelEntries as PBEntry[]);
  const Tag = ({ k }: { k: string }) => {
    const g = tags.get(k);
    if (!g) return null;
    return g.pb ? (
      <span title={t("pb_tip")} className="rounded bg-gold/20 px-1 text-[10px] font-bold text-gold">PB</span>
    ) : g.sb ? (
      <span title={t("sb_tip")} className="rounded bg-indigo-500/25 px-1 text-[10px] font-bold text-indigo-200">SB</span>
    ) : null;
  };
  const medals = (n: number) => scoped.filter((e) => placing(e) === n).length;

  return (
    <div className="space-y-5">
      <Crumbs items={[{ href: "/scores", label: t("results") }, { label: person.name }]} />
      <div>
        <h1 className="font-display text-2xl font-extrabold sm:text-3xl tracking-tight text-white">{person.name}</h1>
        <p className="mt-1 text-sm text-ice-100/60">
          {[person.country, `${entries.length} ${t.n("participation", entries.length)}`].filter(Boolean).join(" · ")}
        </p>
        <div className="mt-3 flex flex-wrap gap-2 text-xs">
          <Link
            href={`/scores/p/${person.id}/elements${dq}`}
            className="rounded-lg border border-white/15 px-2.5 py-1 text-accent hover:border-white/40"
          >
            Element success rates
          </Link>
          <Link
            href={`/scores/compare?a=${person.id}${modalities.length > 1 ? `&d=${encodeURIComponent(selected)}` : ""}`}
            className="rounded-lg border border-white/15 px-2.5 py-1 text-accent hover:border-white/40"
          >
            {t("cmp_compare_btn")}
          </Link>
          {(() => {
            // El Recap solo existe para las temporadas completas (de momento 2026).
            const ry = RECAP_YEARS.find((y) => entries.some((e) => e.season === y));
            return ry ? (
              <Link
                href={`/scores/p/${person.id}/recap?y=${ry}${dq ? `&d=${encodeURIComponent(selected)}` : ""}`}
                className="rounded-lg border border-gold/60 px-2.5 py-1 font-semibold text-gold hover:border-gold"
              >
                Recap {ry}
              </Link>
            ) : null;
          })()}
        </div>
      </div>

      {modalities.length > 1 && (
        <div className="flex flex-wrap gap-2 text-xs">
          {modalities.map((m) => (
            <Link
              key={m}
              href={`/scores/p/${person.id}?d=${encodeURIComponent(m)}`}
              className={`rounded-lg border px-3 py-1.5 ${
                m === selected ? "border-indigo-500 bg-indigo-600/20 text-indigo-200" : "border-white/15 text-accent hover:border-white/40"
              }`}
            >
              {m} <span className="text-ice-100/40">({counts.get(m)})</span>
            </Link>
          ))}
        </div>
      )}

      {seasons.length > 1 && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {["", ...seasons].map((y) => (
            <Link
              key={y || "all"}
              href={yearHref(y)}
              className={`rounded-lg border px-3 py-1.5 ${
                y === year ? "border-indigo-500 bg-indigo-600/20 text-indigo-200" : "border-white/15 text-accent hover:border-white/40"
              }`}
            >
              {y || t("all_years")}
            </Link>
          ))}
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
        {[
          [t("competitions"), String(new Set(scoped.map((e) => e.competitionId)).size)],
          [t("golds"), String(medals(1))],
          [t("silvers"), String(medals(2))],
          [t("bronzes"), String(medals(3))],
          [t("best_seg", { s: name1 }), best(0) ? f2(best(0)) : "–"],
          [t("best_seg", { s: name2 }), best(1) ? f2(best(1)) : "–"],
          [t("best_total"), bestEvent ? f2(bestEvent) : "–"],
        ].map(([k, v]) => (
          <div key={k} className="rounded-xl border border-white/10 bg-white/5 px-3 py-2">
            <div className="text-[10px] uppercase tracking-wider text-ice-100/50">{k}</div>
            <div className="text-lg font-bold text-gold tabular-nums">{v}</div>
          </div>
        ))}
      </div>

      {hasBoth && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-ice-100/50">{t("lv_label")}</span>
          {([["all", t("lv_all"), entries.length], ["int", t("lv_int"), nIntl], ["nat", t("lv_nat"), nNat]] as [string, string, number][]).map(([k, label, n]) => {
            const q = new URLSearchParams();
            if (modalities.length > 1) q.set("d", selected);
            if (year) q.set("y", year);
            q.set("lv", k);
            return (
              <Link
                key={k}
                href={`/scores/p/${person.id}?${q.toString()}`}
                className={`rounded-lg border px-3 py-1.5 ${k === level ? "border-indigo-500 bg-indigo-600/20 text-indigo-200" : "border-white/15 text-accent hover:border-white/40"}`}
              >
                {label} <span className="text-ice-100/40">({n})</span>
              </Link>
            );
          })}
          <span className="text-[11px] text-ice-100/40">{t("lv_note")}</span>
        </div>
      )}

      <PersonalBestsCard entries={levelEntries as PBEntry[]} season={year || levelSeasons[0] || seasons[0]} name1={name1} name2={name2} t={t} />

      <div className="overflow-hidden rounded-2xl border border-white/10">
        <div className="bg-white/10 px-4 py-2 text-xs font-bold uppercase tracking-wider text-ice-100/80">
          {t("palmares")} · {year || t("all_years")}
        </div>
        {podiums.length === 0 ? (
          <p className="bg-white/[0.03] px-4 py-3 text-sm text-ice-100/60">{t("no_podiums")}</p>
        ) : (
          <ShowMoreList
            key={year}
            className="divide-y divide-white/5 bg-white/[0.03]"
            moreLabel={t("show_more")}
            items={podiums.map((e) => (
              <div key={e.entryId} className="flex items-center gap-3 px-3 py-2.5">
                <RankBadge rank={placing(e)} />
                <div className="min-w-0 flex-1">
                  <Link href={`/scores/c/${e.competitionId}`} className="block text-sm font-semibold leading-snug text-accent hover:underline">
                    {e.competition}
                  </Link>
                  <div className="text-xs text-ice-100/60">
                    <Link href={`/scores/e/${e.eventId}`} className="hover:underline">{e.event}</Link>
                    <span className="text-ice-100/40"> · {e.season}{e.date ? ` · ${fmtDate(e.date)}` : ""}</span>
                  </div>
                </div>
              </div>
            ))}
          />
        )}
      </div>

      {(await isLoggedIn()) ? <SkaterChart entries={levelEntries} name1={name1} name2={name2} /> : <ChartWall path={`/scores/p/${params.id}`} />}

      {seasons.map((season) => (
        <div key={season} className="overflow-hidden rounded-2xl border border-white/10">
          <div className="bg-white/10 px-4 py-2 text-xs font-bold uppercase tracking-wider text-ice-100/80">
            {t("season_n", { s: season })}
          </div>
          <div className="divide-y divide-white/5 bg-white/[0.03]">
            {entries
              .filter((e) => e.season === season)
              .map((e) => (
                <div key={e.entryId} className="flex flex-col gap-2 px-3 py-2.5 sm:flex-row sm:items-start sm:gap-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline gap-2">
                      <span className="shrink-0 text-[11px] text-ice-100/50">{fmtDate(e.date)}</span>
                      <Link href={`/scores/c/${e.competitionId}`} className="text-sm font-semibold leading-snug text-accent hover:underline">
                        {e.competition}
                      </Link>
                    </div>
                    <div className="mt-0.5 text-xs text-ice-100/60">
                      <Link href={`/scores/e/${e.eventId}`} className="hover:underline">
                        {e.event}
                      </Link>
                      {e.partner && (
                        <>
                          {t("with_partner")}
                          <Link href={`/scores/p/${e.partner.id}`} className="text-accent hover:underline">
                            {e.partner.name}
                          </Link>
                        </>
                      )}
                      {e.origin && (
                        <span className="text-ice-100/40">
                          {" · "}
                          <Flag code={e.origin} />
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex shrink-0 gap-4 sm:gap-5">
                    {Object.entries(e.segRanks ?? {})
                      .filter(([k]) => !e.results.some((r) => r.segment.toLowerCase() === k.toLowerCase()))
                      .map(([k, v]) => {
                        const pos = typeof v === "number" ? v : (v as { rank: number }).rank;
                        const tot = typeof v === "object" && v ? (v as { total?: number }).total ?? null : null;
                        return (
                          <div key={k} className="block text-left sm:text-right">
                            <span className="block whitespace-nowrap text-[10px] text-ice-100/50">{k}</span>
                            <span className="inline-flex items-center gap-1.5 text-sm tabular-nums text-ice-50">
                              {tot != null && f2(tot)} <RankBadge rank={pos} />
                            </span>
                          </div>
                        );
                      })}
                    {e.results.map((r) => (
                      <Link key={r.id} href={`/scores/s/${r.segmentId}?entry=${e.entryId}`} className="block text-left sm:text-right">
                        <span className="block whitespace-nowrap text-[10px] text-ice-100/50">{r.segment}</span>
                        <span className="inline-flex items-center gap-1.5 text-sm tabular-nums text-ice-50">
                          {f2(r.total)} <Tag k={"r:" + r.id} /> <RankBadge rank={r.rank} />
                        </span>
                      </Link>
                    ))}
                    <div className="text-left sm:text-right">
                      <span className="block text-[10px] text-ice-100/50">{t("final")}</span>
                      <span className="inline-flex items-center gap-1.5 text-sm tabular-nums text-ice-50">
                        {(e.points != null || e.results.length > 0) && f2(e.points ?? e.results.reduce((a, r) => a + r.total, 0))} <Tag k={"e:" + e.entryId} /> <RankBadge rank={e.finalRank} />
                      </span>
                    </div>
                  </div>
                </div>
              ))}
          </div>
        </div>
      ))}
      {entries.length === 0 && <p className="text-sm text-ice-100/60">{t("no_data_results")}</p>}
    </div>
  );
}
