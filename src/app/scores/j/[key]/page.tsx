import Link from "next/link";
import { notFound } from "next/navigation";
import { scoresConfigured } from "@/lib/scoresDb";
import { LoginWall, isLoggedIn } from "../../_components/gate";
import { getJudgeSegments } from "@/lib/scoresQueries";
import { judgeScores, rankDesc } from "@/lib/judgeScores";
import { Crumbs, NotConfigured, RankBadge, SkaterLink, f2, fmtDate } from "../../_components/ui";

export const dynamic = "force-dynamic";

const mean = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
const sg = (n: number) => (n > 0 ? "+" : "") + n.toFixed(2);

export default async function JudgePage({ params }: { params: { key: string } }) {
  if (!scoresConfigured) return <NotConfigured />;
  if (!(await isLoggedIn())) return <LoginWall what="el perfil del juez" path={`/scores/j/${params.key}`} />;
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
      <Crumbs items={[{ href: "/scores", label: "Resultados" }, { href: "/scores/j", label: "Jueces" }, { label: name }]} />
      <div>
        <h1 className="font-display text-3xl font-extrabold tracking-tight text-white">{name}</h1>
        <p className="mt-1 text-sm text-ice-100/60">
          {country} · {list.length} segmento{list.length === 1 ? "" : "s"}
        </p>
        <div className="mt-3 flex flex-wrap gap-3 text-xs">
          <span className="rounded-lg border border-white/10 bg-white/[0.03] px-3 py-1.5">
            PCS vs. panel <b className={tPcs < -0.05 ? "text-rose-400" : tPcs > 0.05 ? "text-accent" : ""}>{sg(tPcs)}</b>
          </span>
          <span className="rounded-lg border border-white/10 bg-white/[0.03] px-3 py-1.5">
            Total (est.) vs. panel <b className={tTotal < -0.1 ? "text-rose-400" : tTotal > 0.1 ? "text-accent" : ""}>{sg(tTotal)}</b>
          </span>
        </div>
        <p className="mt-2 text-[11px] text-ice-100/40">
          Diferencia media por patinador frente a la media de los jueces del panel (negativo = más estricto). El PCS es exacto; técnica y total son exactos cuando la tabla de valores reproduce el acta y estimados en el resto.
        </p>
      </div>

      {blocks.map(({ seg, judge, order, dPcs, dTotal }) => (
        <details key={seg.id} className="rounded-2xl border border-white/10 bg-white/[0.03]">
          <summary className="cursor-pointer list-none px-4 py-3">
            <span className="block text-xs text-ice-100/50">
              {seg.event.competition.name} · {fmtDate(seg.date ?? seg.event.competition.startDate)} · {judge.n ? `J${judge.n}` : "Árbitro"}
            </span>
            <span className="font-bold">
              {seg.event.name} · {seg.name}
            </span>
            {order.length > 0 && (
              <span className="ml-3 text-[11px] text-ice-100/50">
                PCS {sg(dPcs)} · Total {sg(dTotal)}
              </span>
            )}
          </summary>
          <div className="border-t border-white/5 px-2 pb-3 pt-1">
            {!order.length ? (
              <p className="p-2 text-xs text-ice-100/50">Sin notas individuales para este segmento.</p>
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full text-[11px] tabular-nums sm:text-xs">
                    <thead>
                      <tr className="text-ice-100/50">
                        <th className="px-1 py-1 text-center font-medium">Su puesto</th>
                        <th className="px-1 py-1 text-left font-medium">Patinador</th>
                        <th className="px-1 py-1 text-center font-medium">Oficial</th>
                        <th className="px-1 py-1 text-right font-medium">Total (est.)</th>
                        <th className="px-1 py-1 text-right font-medium">TES (est.)</th>
                        <th className="px-1 py-1 text-right font-medium">PCS</th>
                        <th className="px-1 py-1 text-right font-medium">Panel</th>
                      </tr>
                    </thead>
                    <tbody>
                      {order.map((x) => (
                        <tr key={x.r.id} className="border-t border-white/5">
                          <td className="px-1 py-1.5 text-center">
                            <RankBadge rank={x.jr} />
                          </td>
                          <td className="px-1 py-1.5">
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
                    Ver todos los jueces del segmento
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
