import Link from "next/link";
import { notFound } from "next/navigation";
import { scoresConfigured } from "@/lib/scoresDb";
import { getPerson } from "@/lib/scoresQueries";
import { Crumbs, NotConfigured, RankBadge, f2, fmtDate } from "../../_components/ui";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: { id: string } }) {
  if (!scoresConfigured) return { title: "Patinador" };
  const p = await getPerson(params.id);
  return { title: p ? p.person.name : "Patinador" };
}

export default async function PersonPage({ params }: { params: { id: string } }) {
  if (!scoresConfigured) return <NotConfigured />;
  const data = await getPerson(params.id);
  if (!data) notFound();
  const { person, entries } = data;

  const seasons = Array.from(new Set(entries.map((e) => e.season))).sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));
  const bestTotal = entries.flatMap((e) => e.results).reduce((m, r) => Math.max(m, r.total), 0);
  const podiums = entries.filter((e) => e.finalRank != null && e.finalRank <= 3).length;

  return (
    <div className="space-y-5">
      <Crumbs items={[{ href: "/scores", label: "Resultados" }, { label: person.name }]} />
      <div>
        <h1 className="font-display text-3xl font-extrabold tracking-tight text-white">{person.name}</h1>
        <p className="mt-1 text-sm text-ice-100/60">
          {[person.country, `${entries.length} participación${entries.length === 1 ? "" : "es"}`].filter(Boolean).join(" · ")}
        </p>
        <div className="mt-3 flex flex-wrap gap-2 text-xs">
          <Link
            href={`/scores/p/${person.id}/elements`}
            className="rounded-lg border border-white/15 px-2.5 py-1 text-accent hover:border-white/40"
          >
            Element success rates
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-3 sm:max-w-md">
        {[
          ["Competiciones", String(new Set(entries.map((e) => e.competitionId)).size)],
          ["Podios", String(podiums)],
          ["Mejor total", bestTotal ? f2(bestTotal) : "–"],
        ].map(([k, v]) => (
          <div key={k} className="rounded-xl border border-white/10 bg-white/5 px-3 py-2">
            <div className="text-[10px] uppercase tracking-wider text-ice-100/50">{k}</div>
            <div className="text-lg font-bold text-gold tabular-nums">{v}</div>
          </div>
        ))}
      </div>

      {seasons.map((season) => (
        <div key={season} className="overflow-hidden rounded-2xl border border-white/10">
          <div className="bg-white/10 px-4 py-2 text-xs font-bold uppercase tracking-wider text-ice-100/80">
            Temporada {season}
          </div>
          <div className="overflow-x-auto bg-white/[0.03]">
            <table className="w-full text-sm">
              <tbody>
                {entries
                  .filter((e) => e.season === season)
                  .map((e) => (
                    <tr key={e.entryId} className="border-t border-white/5 first:border-0 align-top">
                      <td className="px-3 py-2.5 w-24 text-xs text-ice-100/50 whitespace-nowrap">{fmtDate(e.date)}</td>
                      <td className="px-2 py-2.5">
                        <Link href={`/scores/c/${e.competitionId}`} className="font-semibold text-accent hover:underline">
                          {e.competition}
                        </Link>
                        <div className="text-xs text-ice-100/60">
                          <Link href={`/scores/e/${e.eventId}`} className="hover:underline">
                            {e.event}
                          </Link>
                          {e.partner && (
                            <>
                              {" · con "}
                              <Link href={`/scores/p/${e.partner.id}`} className="text-accent hover:underline">
                                {e.partner.name}
                              </Link>
                            </>
                          )}
                          {e.origin && <span className="text-ice-100/40"> · {e.origin}</span>}
                        </div>
                      </td>
                      {e.results.map((r) => (
                        <td key={r.id} className="px-2 py-2.5 text-right whitespace-nowrap">
                          <Link href={`/scores/s/${r.segmentId}?entry=${e.entryId}`} className="block text-[10px] text-ice-100/50 hover:underline">
                            {r.segment}
                          </Link>
                          <span className="inline-flex items-center gap-1.5 tabular-nums">
                            {f2(r.total)} <RankBadge rank={r.rank} />
                          </span>
                        </td>
                      ))}
                      <td className="px-3 py-2.5 text-right whitespace-nowrap">
                        <span className="block text-[10px] text-ice-100/50">Final</span>
                        <RankBadge rank={e.finalRank} />
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      ))}
      {entries.length === 0 && <p className="text-sm text-ice-100/60">Sin resultados.</p>}
    </div>
  );
}
