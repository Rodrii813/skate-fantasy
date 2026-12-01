import Link from "next/link";
import { notFound } from "next/navigation";
import { scoresConfigured } from "@/lib/scoresDb";
import { LoginWall, isLoggedIn } from "../../../_components/gate";
import { getSegment, type PanelJudge } from "@/lib/scoresQueries";
import { judgeKey, judgeScores, rankDesc } from "@/lib/judgeScores";
import { Crumbs, NotConfigured, RankBadge, SkaterLink, f2 } from "../../../_components/ui";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: { id: string } }) {
  if (!scoresConfigured) return { title: "Notas por juez" };
  const s = await getSegment(params.id);
  return { title: s ? `${s.event.name} · ${s.name} · Notas por juez` : "Notas por juez" };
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
  const ranks = judges.map((j) => rankDesc(rows.map((x) => x.js[j]?.[field] ?? -Infinity)));
  const trend = judges.map((j) => mean(rows.map((x) => (x.js[j]?.[field] ?? 0) - mean(x.js.map((s) => s[field])))));
  const th = "min-w-[3.1rem] px-1 py-1 text-center font-medium sm:w-16";
  const sticky = "sticky left-0 z-10 bg-[#141a2e]";
  return (
    <section className="space-y-2">
      <h2 className="font-display text-lg font-bold text-white">{title}</h2>
      <div className="overflow-x-auto rounded-2xl border border-white/10 bg-white/[0.03]">
        <table className="w-full text-[11px] tabular-nums sm:text-xs">
          <thead>
            <tr className="text-ice-100/50">
              <th className={`${sticky} px-2 py-1.5 text-left font-medium`}>Patinador</th>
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
              <th className="px-2 py-1 text-right font-medium">Panel</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((x, idx) => (
              <tr key={x.r.id} className="border-t border-white/5">
                <td className={`${sticky} px-2 py-1.5`}>
                  <div className="flex w-[8.5rem] items-center gap-1.5 sm:w-auto">
                    <RankBadge rank={x.r.rank} />
                    <span className="truncate sm:whitespace-nowrap sm:overflow-visible">
                      <SkaterLink person={x.r.entry.person} partner={x.r.entry.partner} />
                    </span>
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
              <td className={`${sticky} px-2 py-1.5 text-left`}>Tendencia</td>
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
  if (!(await isLoggedIn())) return <LoginWall what="las notas por juez" path={`/scores/s/${params.id}/tallies`} />;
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
          { href: "/scores", label: "Resultados" },
          { href: `/scores/c/${ev.competition.id}`, label: ev.competition.name },
          { href: `/scores/e/${ev.id}`, label: ev.name },
          { href: `/scores/s/${seg.id}`, label: seg.name },
          { label: "Notas por juez" },
        ]}
      />
      <div>
        <h1 className="font-display text-2xl font-extrabold sm:text-3xl tracking-tight text-white">
          {ev.name} · {seg.name}
        </h1>
        <p className="mt-1 text-sm text-ice-100/60">Notas por juez</p>
        <div className="mt-2 flex flex-wrap gap-2 text-xs">
          <Link href={`/scores/s/${seg.id}`} className="rounded-lg border border-white/15 px-2.5 py-1 text-accent hover:border-white/40">
            Protocolos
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
        <p className="text-sm text-ice-100/50">Este segmento no tiene el detalle por juez.</p>
      ) : (
        <>
          {panel.length > 0 && (
            <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3 text-xs text-ice-100/70">
              <div className="mb-1 font-semibold text-ice-100">Panel de jueces</div>
              <div className="grid gap-x-6 gap-y-0.5 sm:grid-cols-2 lg:grid-cols-3">
                {referee && (
                  <div>
                    <span className="text-ice-100/50">Árbitro</span> {referee.name} <span className="text-ice-100/40">({referee.country})</span>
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
            <p className="text-xs text-ice-100/40">Sin datos de jueces (país y nombre): vuelve a importar el acta de este segmento.</p>
          )}

          <p className="rounded-xl border border-white/10 bg-white/[0.03] p-3 text-xs text-ice-100/60">
            El acta solo publica la <b>nota</b> de cada juez (−3 a +3). El <b>PCS por juez es exacto</b> (nota × factor).{" "}
            {allExact ? (
              <>
                La <b>técnica y el total también son exactos</b>: cada nota se convierte en puntos con la tabla oficial de valores y el resultado
                reproduce el QOE del acta.
              </>
            ) : (
              <>
                La <b>técnica y el total son estimados</b> en este segmento (no hay tabla de valores aplicable a todos sus elementos): cada nota se
                convierte en puntos con el valor que el panel dio a ese elemento.
              </>
            )}{" "}
            El puesto (#) es el que ocuparía el patinador si solo contara ese juez.
          </p>

          <Table title={allExact ? "Total por juez" : "Total por juez (estimado)"} field="total" rows={rows} judges={judges} heads={heads} panelValue={(r) => r.total} />
          <Table title={allExact ? "Técnica por juez" : "Técnica por juez (estimada)"} field="tes" rows={rows} judges={judges} heads={heads} panelValue={(r) => r.tes} />
          <Table
            title="Componentes por juez"
            field="pcs"
            rows={rows}
            judges={judges}
            heads={heads}
            panelValue={(r) => r.pcs}
            note="Tendencia: diferencia media de cada juez frente a la media del panel en cada patinador. Negativo = más estricto."
          />
        </>
      )}
    </div>
  );
}
