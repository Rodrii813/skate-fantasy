import Link from "next/link";
import { notFound } from "next/navigation";
import { scoresConfigured } from "@/lib/scoresDb";
import { LoginWall, isLoggedIn } from "../../../_components/gate";
import { getSegment, type PanelJudge } from "@/lib/scoresQueries";
import { judgeKey, judgeScores, rankDesc } from "@/lib/judgeScores";
import { getT } from "@/lib/scoresT";
import JudgeSpreadChart from "../../../_components/JudgeSpreadChart";
import { Crumbs, Flag, NotConfigured, RankBadge, SkaterLink, f2 } from "../../../_components/ui";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: { id: string } }) {
  if (!scoresConfigured) return { title: "Puntuaciones por juez" };
  const s = await getSegment(params.id);
  return { title: s ? `${s.event.name} · ${s.name} · Puntuaciones por juez` : "Puntuaciones por juez" };
}

const mean = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
const sg = (n: number, dec = 2) => (n > 0 ? "+" : "") + n.toFixed(dec);

type Row = { r: any; jc: number; js: { tes: number; pcs: number; total: number; exact: boolean }[] };

function Table({
  title,
  note,
  field,
  rows,
  judges,
  panelValue,
  heads,
}: {
  title: string;
  note?: string;
  field: "total" | "tes" | "pcs";
  rows: Row[];
  judges: number[];
  panelValue: (r: any) => number;
  heads: (PanelJudge | undefined)[];
}) {
  const t = getT();
  const ranks = judges.map((j) => rankDesc(rows.map((x) => x.js[j]?.[field] ?? -Infinity)));
  const trend = judges.map((j) => mean(rows.map((x) => (x.js[j]?.[field] ?? 0) - mean(x.js.map((s) => s[field])))));
  const th = "min-w-[2.7rem] px-1 py-1 text-center font-medium sm:w-16";
  const sticky = "sticky left-0 z-10 bg-[#141a2e]";
  return (
    <section className="space-y-2">
      <h2 className="font-display text-lg font-bold text-white">{title}</h2>
      <div className="overflow-x-auto rounded-2xl border border-white/10 bg-white/[0.03]">
        <table className="w-full text-[11px] tabular-nums sm:text-xs">
          <thead>
            <tr className="text-ice-100/50">
              <th className={`${sticky} px-2 py-1.5 text-left font-medium`}>{t("skater")}</th>
              {judges.map((j) => {
                const h = heads[j];
                return (
                  <th key={j} className={th} title={h?.name}>
                    J{j + 1}
                    {h && (
                      <Link href={`/scores/j/${judgeKey(h.name)}`} className="block text-[9px] font-normal text-accent hover:underline">
                        {h.country}
                      </Link>
                    )}
                  </th>
                );
              })}
              <th className="px-2 py-1 text-right font-medium">{t("jh_panel")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((x, idx) => (
              <tr key={x.r.id} className="border-t border-white/5">
                <td className={`${sticky} px-2 py-1.5`}>
                  <div className="flex w-[9.5rem] items-center gap-1.5 sm:w-auto">
                    <RankBadge rank={x.r.rank} />
                    <span className="truncate sm:whitespace-nowrap sm:overflow-visible">
                      <SkaterLink person={x.r.entry.person} partner={x.r.entry.partner} />
                    </span>
                    <Flag code={x.r.entry.country || x.r.entry.club || ""} className="shrink-0 text-[10px] text-ice-100/45" />
                  </div>
                </td>
                {judges.map((j) => (
                  <td key={j} className="px-1 py-1.5 text-center">
                    {x.js[j] ? (
                      <>
                        <span className="block">{f2(x.js[j][field])}</span>
                        <span className="block text-[9px] text-ice-100/40">#{ranks[j][idx]}</span>
                      </>
                    ) : (
                      "–"
                    )}
                  </td>
                ))}
                <td className="px-2 py-1.5 text-right font-semibold text-gold">{f2(panelValue(x.r))}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t border-white/10 text-ice-100/70">
              <td className={`${sticky} px-2 py-1.5 text-left`}>{t("trend")}</td>
              {trend.map((t, j) => (
                <td key={j} className={`px-1 py-1.5 text-center ${t < -0.05 ? "text-rose-400" : t > 0.05 ? "text-accent" : ""}`}>
                  {sg(t)}
                </td>
              ))}
              <td />
            </tr>
          </tfoot>
        </table>
      </div>
      {note && <p className="text-[11px] text-ice-100/40">{note}</p>}
    </section>
  );
}

export default async function TalliesPage({ params }: { params: { id: string } }) {
  if (!scoresConfigured) return <NotConfigured />;
  const t = getT();
  if (!(await isLoggedIn())) return <LoginWall what={t("what_tallies")} path={`/scores/s/${params.id}/tallies`} />;
  const seg = await getSegment(params.id);
  if (!seg) notFound();
  const ev = seg.event;

  const rows: Row[] = (seg.results as any[])
    .filter((r) => r.detail?.judgeCount)
    .map((r) => ({ r, jc: r.detail.judgeCount as number, js: judgeScores(r) }));
  const jc = Math.max(0, ...rows.map((x) => x.jc));
  const judges = Array.from({ length: jc }, (_, i) => i);
  const panel = ((seg as any).judges ?? []) as PanelJudge[];
  const heads = judges.map((j) => panel.find((p) => p.n === j + 1));
  const referee = panel.find((p) => p.n === 0);
  const allExact = rows.length > 0 && rows.every((x) => x.js.length > 0 && x.js.every((j) => j.exact));

  return (
    <div className="space-y-5">
      <Crumbs
        items={[
          { href: "/scores", label: t("results") },
          { href: `/scores/c/${ev.competition.id}`, label: ev.competition.name },
          { href: `/scores/e/${ev.id}`, label: ev.name },
          { href: `/scores/s/${seg.id}`, label: seg.name },
          { label: t("judge_scores") },
        ]}
      />
      <div>
        <h1 className="font-display text-2xl font-extrabold sm:text-3xl tracking-tight text-white">
          {ev.name} · {seg.name}
        </h1>
        <p className="mt-1 text-sm text-ice-100/60">{t("judge_scores")}</p>
        <div className="mt-2 flex flex-wrap gap-2 text-xs">
          <Link href={`/scores/s/${seg.id}`} className="rounded-lg border border-white/15 px-2.5 py-1 text-accent hover:border-white/40">
            {t("protocols")}
          </Link>
          {ev.segments.map((s: any) => (
            <Link
              key={s.id}
              href={`/scores/s/${s.id}/tallies`}
              className={`rounded-lg border px-2.5 py-1 ${
                s.id === seg.id ? "border-indigo-500 bg-indigo-600/20 text-indigo-200" : "border-white/15 text-accent hover:border-white/40"
              }`}
            >
              {s.name}
            </Link>
          ))}
        </div>
      </div>

      {!rows.length ? (
        <p className="text-sm text-ice-100/50">{t("no_tallies")}</p>
      ) : (
        <>
          {panel.length > 0 && (
            <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3 text-xs text-ice-100/70">
              <div className="mb-1 font-semibold text-ice-100">{t("panel_title")}</div>
              <div className="grid gap-x-6 gap-y-0.5 sm:grid-cols-2 lg:grid-cols-3">
                {referee && (
                  <div>
                    <span className="text-ice-100/50">{t("referee")}</span> {referee.name} <span className="text-ice-100/40">({referee.country})</span>
                  </div>
                )}
                {panel
                  .filter((p) => p.n > 0)
                  .map((p) => (
                    <div key={p.n}>
                      <span className="text-ice-100/50">J{p.n}</span>{" "}
                      <Link href={`/scores/j/${judgeKey(p.name)}`} className="text-accent hover:underline">
                        {p.name}
                      </Link>{" "}
                      <span className="text-ice-100/40">({p.country})</span>
                    </div>
                  ))}
              </div>
            </div>
          )}
          {!panel.length && (
            <p className="text-xs text-ice-100/40">{t("no_panel")}</p>
          )}

          <p className="rounded-xl border border-white/10 bg-white/[0.03] p-3 text-xs text-ice-100/60">
            {t("tallies_intro1")}
            {allExact ? t("tallies_exact") : t("tallies_est")}
            {t("tallies_intro2")}
          </p>

          <Table title={allExact ? t("t_total") : t("t_total_est")} field="total" rows={rows} judges={judges} heads={heads} panelValue={(r) => r.total} />
          <Table title={allExact ? t("t_tes") : t("t_tes_est")} field="tes" rows={rows} judges={judges} heads={heads} panelValue={(r) => r.tes} />
          <Table
            title={t("t_pcs")}
            field="pcs"
            rows={rows}
            judges={judges}
            heads={heads}
            panelValue={(r) => r.pcs}
            note={t("t_pcs_note")}
          />

          {(() => {
            const jl = judges.map((j) => ({ n: j + 1, name: heads[j]?.name, country: heads[j]?.country }));
            const mk = (field: "total" | "tes" | "pcs") =>
              rows.map((x) => ({
                id: x.r.id as string,
                rank: x.r.rank as number | null,
                label: [x.r.entry.person?.name, x.r.entry.partner?.name].filter(Boolean).join(" / "),
                origin: (x.r.entry.country || x.r.entry.club || "") as string,
                panel: x.r[field] as number,
                vals: judges.map((j) => (x.js[j] ? (x.js[j][field] as number) : null)),
              }));
            return (
              <>
                <JudgeSpreadChart title={allExact ? t("js_total") : t("js_total_est")} rows={mk("total")} judges={jl} spreadLabel="Δ" note={t("js_note")} />
                <JudgeSpreadChart title={t("js_pcs")} rows={mk("pcs")} judges={jl} spreadLabel="Δ" />
              </>
            );
          })()}

        </>
      )}
    </div>
  );
}
