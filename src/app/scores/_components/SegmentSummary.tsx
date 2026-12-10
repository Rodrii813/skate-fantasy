import type { getT } from "@/lib/scoresT";
import { Flag, RankBadge, SkaterLink, f2 } from "./ui";

type T = ReturnType<typeof getT>;

// Tabla resumen de un segmento: total, TES, PCS, deducciones y cada componente PCS, con el puesto que ocupa
// cada patinador en cada columna (entre paréntesis). Se ve de un vistazo quién gana dónde.

// Puestos por valor descendente; los empates comparten puesto.
export function rankDesc(values: (number | null)[]): (number | null)[] {
  return values.map((v) => (v == null ? null : 1 + values.filter((o) => o != null && o > v + 1e-9).length));
}

export interface SegmentMarks {
  tags: Record<string, "pb" | "sb">;
}

export function markFor(id: string, marks: SegmentMarks | null): "pb" | "sb" | null {
  return marks?.tags[id] ?? null;
}

export function MarkBadge({ kind, t }: { kind: "pb" | "sb" | null; t: T }) {
  if (!kind) return null;
  const cls = kind === "pb" ? "bg-gold/20 text-gold" : "bg-indigo-500/25 text-indigo-200";
  return (
    <span title={kind === "pb" ? t("pb_tip") : t("sb_tip")} className={`shrink-0 rounded px-1 text-[10px] font-bold ${cls}`}>
      {kind === "pb" ? "PB" : "SB"}
    </span>
  );
}

// Puestos por componente de cada resultado: { resultId: { "Skating Skills": 2, ... } } + TES y PCS.
export function componentRanks(results: any[]) {
  const names: string[] = [];
  for (const r of results) for (const c of r.detail?.components ?? []) if (c?.name && !names.includes(c.name)) names.push(c.name);
  const val = (r: any, n: string) => {
    const c = (r.detail?.components ?? []).find((x: any) => x?.name === n);
    return c && Number.isFinite(Number(c.score)) ? Number(c.score) : null;
  };
  const byName = new Map<string, (number | null)[]>();
  for (const n of names) byName.set(n, rankDesc(results.map((r) => val(r, n))));
  const tes = rankDesc(results.map((r) => (r.tes != null ? r.tes : null)));
  const pcs = rankDesc(results.map((r) => (r.pcs != null ? r.pcs : null)));
  const out = new Map<string, { tes: number | null; pcs: number | null; comps: Record<string, number | null> }>();
  results.forEach((r, i) => {
    const comps: Record<string, number | null> = {};
    for (const n of names) comps[n] = byName.get(n)![i];
    out.set(r.id, { tes: tes[i], pcs: pcs[i], comps });
  });
  return { names, val, out };
}

const Rk = ({ n }: { n: number | null | undefined }) =>
  n == null ? null : <span className={`ml-1 text-[9px] ${n === 1 ? "font-bold text-gold" : n <= 3 ? "text-ice-100/70" : "text-ice-100/35"}`}>({n})</span>;

export default function SegmentSummary({ results, marks, t }: { results: any[]; marks: SegmentMarks | null; t: T }) {
  if (results.length < 2) return null;
  const { names, val, out } = componentRanks(results);
  const sticky = "sticky left-0 z-10 bg-[#141a2e]";
  const th = "whitespace-nowrap px-2 py-1.5 text-right font-medium";
  return (
    <section className="space-y-2">
      <h2 className="font-display text-lg font-bold text-white">{t("sum_title")}</h2>
      <div className="overflow-x-auto rounded-2xl border border-white/10 bg-white/[0.03]">
        <table className="w-full text-[11px] tabular-nums sm:text-xs">
          <thead>
            <tr className="text-ice-100/50">
              <th className={`${sticky} w-[8.75rem] min-w-[8.75rem] max-w-[8.75rem] px-2 py-1.5 text-left font-medium sm:w-[17rem] sm:min-w-[17rem] sm:max-w-[17rem]`}>{t("skater")}</th>
              <th className={th}>{t("total")}</th>
              <th className={th}>TES</th>
              <th className={th}>PCS</th>
              <th className={th}>DED</th>
              {names.map((n) => (
                <th key={n} className={`${th} max-w-[6rem] leading-tight`} title={n}>
                  {n.length > 14 ? n.slice(0, 13) + "…" : n}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5">
            {results.map((r) => {
              const rk = out.get(r.id)!;
              return (
                <tr key={r.id}>
                  <td className={`${sticky} w-[8.75rem] min-w-[8.75rem] max-w-[8.75rem] px-2 py-1.5 sm:w-[17rem] sm:min-w-[17rem] sm:max-w-[17rem]`}>
                    <div className="flex items-center gap-1.5">
                      <RankBadge rank={r.rank} />
                      <span className="min-w-0 flex-1 text-[11px] font-semibold leading-snug [overflow-wrap:anywhere] sm:text-xs">
                        <SkaterLink person={r.entry.person} partner={r.entry.partner} />
                        <Flag code={r.entry.country || r.entry.club || ""} className="ml-1.5 whitespace-nowrap text-[10px] font-normal text-ice-100/40" />
                      </span>
                      <MarkBadge kind={markFor(r.id, marks)} t={t} />
                    </div>
                  </td>
                  <td className="px-2 py-1.5 text-right font-bold text-gold">{f2(r.total)}</td>
                  <td className="px-2 py-1.5 text-right">
                    {f2(r.tes)}
                    <Rk n={rk.tes} />
                  </td>
                  <td className="px-2 py-1.5 text-right">
                    {f2(r.pcs)}
                    <Rk n={rk.pcs} />
                  </td>
                  <td className="px-2 py-1.5 text-right text-ice-100/60">{f2(r.ded)}</td>
                  {names.map((n) => {
                    const v = val(r, n);
                    return (
                      <td key={n} className="px-2 py-1.5 text-right">
                        {v == null ? <span className="text-ice-100/30">–</span> : f2(v)}
                        <Rk n={rk.comps[n]} />
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="px-1 text-[11px] text-ice-100/40">{t("sum_note")}</p>
    </section>
  );
}
