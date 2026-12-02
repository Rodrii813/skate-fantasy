import Link from "next/link";
import { notFound } from "next/navigation";
import { scoresConfigured } from "@/lib/scoresDb";
import { LoginWall, isLoggedIn } from "../../_components/gate";
import { getJudgeSegments } from "@/lib/scoresQueries";
import { judgeScores, rankDesc } from "@/lib/judgeScores";
import { getT } from "@/lib/scoresT";
import { Crumbs, Flag, NotConfigured, RankBadge, SkaterLink, f2, fmtDate } from "../../_components/ui";

export const dynamic = "force-dynamic";

const mean = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
const sg = (n: number) => (n > 0 ? "+" : "") + n.toFixed(2);

export default async function JudgePage({ params }: { params: { key: string } }) {
  if (!scoresConfigured) return <NotConfigured />;
  const t = getT();
  if (!(await isLoggedIn())) return <LoginWall what={t("what_judge")} path={`/scores/j/${params.key}`} />;
  const found = await getJudgeSegments(params.key);
  const list = found.items;
  if (!list.length) notFound();
  const name = found.name;
  const country = found.country;

  const blocks = list.map(({ seg, n, judge }) => {
    const j = n - 1;
    const rows = (seg.results as any[])
      .filter((r) => r.detail?.judgeCount && j >= 0 && j < r.detail.judgeCount)
      .map((r) => {
        const js = judgeScores(r);
        return { r, mine: js[j], avgTotal: mean(js.map((s) => s.total)), avgPcs: mean(js.map((s) => s.pcs)), avgTes: mean(js.map((s) => s.tes)) };
      });
    const ranks = rankDesc(rows.map((x) => x.mine?.total ?? -Infinity));
    const order = rows.map((x, i) => ({ ...x, jr: ranks[i] })).sort((a, b) => a.jr - b.jr);
    return {
      seg,
      judge,
      order,
      dPcs: mean(rows.map((x) => x.mine.pcs - x.avgPcs)),
      dTes: mean(rows.map((x) => x.mine.tes - x.avgTes)),
      dTotal: mean(rows.map((x) => x.mine.total - x.avgTotal)),
    };
  });
  const withData = blocks.filter((b) => b.order.length);
  const tPcs = mean(withData.map((b) => b.dPcs));
  const tTotal = mean(withData.map((b) => b.dTotal));

  return (
    <div className="space-y-5">
      <Crumbs items={[{ href: "/scores", label: t("results") }, { href: "/scores/j", label: t("judges") }, { label: name }]} />
      <div>
        <h1 className="font-display text-2xl font-extrabold sm:text-3xl tracking-tight text-white">{name}</h1>
        <p className="mt-1 text-sm text-ice-100/60">
          <Flag code={country} /> · {list.length} {t.n("segment", list.length)}
        </p>
        <div className="mt-3 flex flex-wrap gap-3 text-xs">
          <span className="rounded-lg border border-white/10 bg-white/[0.03] px-3 py-1.5">
            {t("pcs_vs_panel")} <b className={tPcs < -0.05 ? "text-rose-400" : tPcs > 0.05 ? "text-accent" : ""}>{sg(tPcs)}</b>
          </span>
          <span className="rounded-lg border border-white/10 bg-white/[0.03] px-3 py-1.5">
            {t("total_vs_panel")} <b className={tTotal < -0.1 ? "text-rose-400" : tTotal > 0.1 ? "text-accent" : ""}>{sg(tTotal)}</b>
          </span>
        </div>
        <p className="mt-2 text-[11px] text-ice-100/40">
          {t("judge_note")}
        </p>
      </div>

      {blocks.map(({ seg, judge, order, dPcs, dTotal }) => (
        <details key={seg.id} className="rounded-2xl border border-white/10 bg-white/[0.03]">
          <summary className="cursor-pointer list-none px-3 py-3 sm:px-4">
            <span className="block text-xs text-ice-100/50">
              {seg.event.competition.name} · {fmtDate(seg.date ?? seg.event.competition.startDate)} · {judge.n ? `J${judge.n}` : t("referee")}
            </span>
            <span className="font-bold">
              {seg.event.name} · {seg.name}
            </span>
            {order.length > 0 && (
              <span className="mt-0.5 block text-[11px] text-ice-100/50 sm:ml-3 sm:inline">
                PCS {sg(dPcs)} · Total {sg(dTotal)}
              </span>
            )}
          </summary>
          <div className="border-t border-white/5 px-2 pb-3 pt-1">
            {!order.length ? (
              <p className="p-2 text-xs text-ice-100/50">{t("no_individual")}</p>
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full text-[11px] tabular-nums sm:text-xs">
                    <thead>
                      <tr className="text-ice-100/50">
                        <th className="px-1 py-1 text-center font-medium">{t("jh_rank")}</th>
                        <th className="sticky left-0 z-10 bg-[#141a2e] px-1 py-1 text-left font-medium">{t("skater")}</th>
                        <th className="px-1 py-1 text-center font-medium">{t("jh_official")}</th>
                        <th className="px-1 py-1 text-right font-medium">{t("jh_total_est")}</th>
                        <th className="px-1 py-1 text-right font-medium">{t("jh_tes_est")}</th>
                        <th className="px-1 py-1 text-right font-medium">PCS</th>
                        <th className="px-1 py-1 text-right font-medium">{t("jh_panel")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {order.map((x) => (
                        <tr key={x.r.id} className="border-t border-white/5">
                          <td className="px-1 py-1.5 text-center">
                            <RankBadge rank={x.jr} />
                          </td>
                          <td className="sticky left-0 z-10 max-w-[8.5rem] bg-[#141a2e] px-1 py-1.5 leading-tight sm:max-w-none">
                            <SkaterLink person={x.r.entry.person} partner={x.r.entry.partner} />
                          </td>
                          <td className="px-1 py-1.5 text-center">
                            <RankBadge rank={x.r.rank} />
                          </td>
                          <td className="px-1 py-1.5 text-right font-semibold">{f2(x.mine.total)}</td>
                          <td className="px-1 py-1.5 text-right">{f2(x.mine.tes)}</td>
                          <td className="px-1 py-1.5 text-right">{f2(x.mine.pcs)}</td>
                          <td className="px-1 py-1.5 text-right text-gold">{f2(x.r.total)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="px-1 pt-2 text-[11px]">
                  <Link href={`/scores/s/${seg.id}/tallies`} className="text-accent hover:underline">
                    {t("see_all_judges")}
                  </Link>
                </p>
              </>
            )}
          </div>
        </details>
      ))}
    </div>
  );
}
