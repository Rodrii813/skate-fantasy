import Link from "next/link";
import { notFound } from "next/navigation";
import { scoresConfigured } from "@/lib/scoresDb";
import { getPerson } from "@/lib/scoresQueries";
import { getT } from "@/lib/scoresT";
import { Crumbs, Flag, NotConfigured, RankBadge, f2, fmtDate } from "../../_components/ui";
import SkaterChart from "../../_components/SkaterChart";
import { segmentName } from "../../_components/segmentName";
import { ChartWall, isLoggedIn } from "../../_components/gate";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: { id: string } }) {
  if (!scoresConfigured) return { title: "Patinador" };
  const p = await getPerson(params.id);
  return { title: p ? p.person.name : "Patinador" };
}

export default async function PersonPage({ params, searchParams }: { params: { id: string }; searchParams: { d?: string } }) {
  if (!scoresConfigured) return <NotConfigured />;
  const t = getT();
  const data = await getPerson(params.id);
  if (!data) notFound();
  const { person, entries: allEntries } = data;

  // Quien compite en varias modalidades (Free Skating, Solo Dance…) tiene un perfil por modalidad:
  // gráfica, récords y tablas no se mezclan.
  const counts = new Map<string, number>();
  for (const e of allEntries) counts.set(e.discipline, (counts.get(e.discipline) ?? 0) + 1);
  const modalities = [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([k]) => k);
  const selected = searchParams.d && modalities.includes(searchParams.d) ? searchParams.d : modalities[0];
  const entries = modalities.length > 1 ? allEntries.filter((e) => e.discipline === selected) : allEntries;
  const dq = modalities.length > 1 ? `?d=${encodeURIComponent(selected)}` : "";

  const seasons = Array.from(new Set(entries.map((e) => e.season))).sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));
  const best = (i: number) => entries.reduce((m, e) => Math.max(m, e.results[i]?.total ?? 0), 0);
  const bestEvent = entries.reduce((m, e) => Math.max(m, e.results.reduce((acc, r) => acc + r.total, 0)), 0);
  const name1 = segmentName(entries, 0, "1º segmento");
  const name2 = segmentName(entries, 1, "2º segmento");
  const medals = (n: number) => entries.filter((e) => e.finalRank === n).length;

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

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
        {[
          [t("competitions"), String(new Set(entries.map((e) => e.competitionId)).size)],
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

      {(await isLoggedIn()) ? <SkaterChart entries={entries} name1={name1} name2={name2} /> : <ChartWall path={`/scores/p/${params.id}`} />}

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
                    {e.results.map((r) => (
                      <Link key={r.id} href={`/scores/s/${r.segmentId}?entry=${e.entryId}`} className="block text-left sm:text-right">
                        <span className="block whitespace-nowrap text-[10px] text-ice-100/50">{r.segment}</span>
                        <span className="inline-flex items-center gap-1.5 text-sm tabular-nums text-ice-50">
                          {f2(r.total)} <RankBadge rank={r.rank} />
                        </span>
                      </Link>
                    ))}
                    <div className="text-left sm:text-right">
                      <span className="block text-[10px] text-ice-100/50">{t("final")}</span>
                      <span className="inline-flex items-center gap-1.5 text-sm tabular-nums text-ice-50">
                        {e.results.length > 0 && f2(e.results.reduce((a, r) => a + r.total, 0))} <RankBadge rank={e.finalRank} />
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
