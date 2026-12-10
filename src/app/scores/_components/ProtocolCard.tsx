import { Flag, RankBadge, SkaterLink, f2 } from "./ui";
import { getT } from "@/lib/scoresT";

// Protocolo detallado de un patinador en un segmento (formato SkaterDetailTable,
// guardado en SegmentResult.detail): elementos con notas de cada juez y
// componentes. Solo sirve para MOSTRAR el desglose.
const sg = (n: number | null | undefined) => (n == null ? "" : (n > 0 ? "+" : "") + n);
const jcls = (j: number) => (j < 0 ? "text-rose-400" : j > 0 ? "text-accent" : "text-ice-100/40");

const rkTxt = (n: number | null | undefined) => (n == null ? "" : ` (${n})`);

// `ranks` (puesto en TES, PCS y cada componente dentro del segmento) y `mark` (récord / PB / SB) son opcionales.
export default function ProtocolCard({
  result,
  ranks,
  mark,
}: {
  result: any;
  ranks?: { tes: number | null; pcs: number | null; comps: Record<string, number | null> };
  mark?: React.ReactNode;
}) {
  const t = getT();
  const d = result.detail as any;
  const entry = result.entry;
  const jc: number = d?.judgeCount || 0;
  const JHead = () => (
    <>
      {Array.from({ length: jc }, (_, i) => (
        <th key={i} className="min-w-[1.6rem] px-0 py-1 text-center font-medium sm:min-w-[2.6rem] sm:px-0.5">
          J{i + 1}
        </th>
      ))}
    </>
  );

  return (
    <div className="overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03]">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 bg-white/10 px-3 py-2.5 sm:gap-x-3 sm:px-4">
        <RankBadge rank={result.rank} />
        <span className="font-bold">
          <SkaterLink person={entry.person} partner={entry.partner} />
        </span>
        {mark}
        <Flag code={entry.country || entry.club || ""} className="text-xs text-ice-100/50" />
        <span className="ml-auto text-right">
          <span className="block text-lg font-extrabold leading-none text-gold tabular-nums">{f2(result.total)}</span>
          <span className="text-[10px] text-ice-100/60 tabular-nums">
            TES {f2(result.tes)}{rkTxt(ranks?.tes)} · PCS {f2(result.pcs)}{rkTxt(ranks?.pcs)} · DED {f2(result.ded)}
          </span>
        </span>
      </div>

      {!d || !Array.isArray(d.elements) ? (
        <p className="p-4 text-xs text-ice-100/50">{t("no_detail")}</p>
      ) : (
        <div className="overflow-x-auto px-1 pb-3 sm:px-2">
          <table className="mt-2 w-full text-[10px] tabular-nums sm:text-xs">
            <thead>
              <tr className="text-ice-100/50">
                <th className="w-6 px-0.5 py-1 sm:px-1 text-center font-medium">#</th>
                <th className="px-0.5 py-1 sm:px-1 text-left font-medium">{t("element")}</th>
                <th className="px-0.5 py-1 sm:px-1 text-right font-medium">{t("base")}</th>
                <JHead />
                <th className="px-0.5 py-1 sm:px-1 text-right font-medium">QOE</th>
                <th className="px-0.5 py-1 sm:px-1 text-right font-medium">{t("total")}</th>
              </tr>
            </thead>
            <tbody>
              {d.elements.map((e: any) =>
                e.rows.map((r: any, i: number) => {
                  const n = e.rows.length;
                  let js: React.ReactNode;
                  if (r.judges?.length)
                    js = r.judges.map((j: number, k: number) => (
                      <td key={k} className={`px-0 py-1 text-center sm:px-0.5 ${jcls(j)}`}>
                        {sg(j) || "0"}
                      </td>
                    ));
                  else if (e.judges?.length)
                    js =
                      i === 0
                        ? e.judges.map((j: number, k: number) => (
                            <td key={k} rowSpan={n} className={`px-0 py-1 text-center sm:px-0.5 ${jcls(j)}`}>
                              {sg(j) || "0"}
                            </td>
                          ))
                        : null;
                  else js = <td colSpan={jc} />;
                  return (
                    <tr key={`${e.n}-${i}`} className={i === 0 ? "border-t border-white/10" : ""}>
                      <td className="px-0.5 py-1 sm:px-1 text-center text-ice-100/40">{i === 0 ? e.n : ""}</td>
                      <td className="sticky left-0 z-10 bg-[#141a2e] px-0.5 py-1 text-left sm:px-1">
                        <b className="text-ice-50">{r.code}</b>
                        {(r.marks || r.flags) && <span className="ml-1 text-ice-100/50">{r.marks}{r.flags}</span>}
                        <span className="ml-2 hidden text-ice-100/50 sm:inline">{r.name}</span>
                      </td>
                      <td className="px-0.5 py-1 sm:px-1 text-right">{f2(r.base)}</td>
                      {js}
                      <td className="px-0.5 py-1 sm:px-1 text-right">{sg(r.qoe)}</td>
                      <td className="px-0.5 py-1 sm:px-1 text-right font-semibold">{f2(r.score)}</td>
                    </tr>
                  );
                })
              )}
              <tr className="border-t border-white/20 text-gold">
                <td />
                <td className="px-0.5 py-1 sm:px-1 text-left font-bold">TES</td>
                <td className="px-0.5 py-1 sm:px-1 text-right">{f2(d.baseTotal)}</td>
                <td colSpan={jc} />
                <td className="px-0.5 py-1 sm:px-1 text-right">{sg(d.qoeTotal)}</td>
                <td className="px-0.5 py-1 sm:px-1 text-right font-bold">{f2(d.tes)}</td>
              </tr>
            </tbody>
          </table>
          <table className="mt-3 w-full text-[10px] tabular-nums sm:text-xs">
            <tbody>
              <tr className="border-t border-white/10 text-ice-100/50">
                                <th className="sticky left-0 z-10 w-[6.5rem] min-w-[6.5rem] max-w-[6.5rem] bg-[#141a2e] px-1 py-1 text-left font-medium sm:w-auto sm:min-w-0 sm:max-w-none">{t("components")}</th>
                <th className="hidden px-0.5 py-1 text-right font-medium sm:table-cell sm:px-1">{t("factor")}</th>
                {Array.from({ length: jc }, (_, i) => (
                  <th key={i} className="min-w-[1.9rem] px-1 py-1 text-center font-medium sm:min-w-[2.6rem]">
                    J{i + 1}
                  </th>
                ))}
                <th className="px-0.5 py-1 sm:px-1 text-right font-medium">{t("pts")}</th>
              </tr>
              {(d.components || []).map((c: any, i: number) => (
                <tr key={i}>
                  <td className="sticky left-0 z-10 w-[6.5rem] min-w-[6.5rem] max-w-[6.5rem] bg-[#141a2e] px-1 py-1 text-left leading-tight [overflow-wrap:anywhere] sm:w-auto sm:min-w-0 sm:max-w-none">{c.name}</td>
                  <td className="hidden px-0.5 py-1 text-right text-ice-100/50 sm:table-cell sm:px-1">×{c.factor}</td>
                  {Array.from({ length: jc }, (_, k) => (
                    <td key={k} className="min-w-[1.9rem] px-1 py-1 text-center sm:min-w-[2.6rem]">
                      {c.judges?.[k] ?? ""}
                    </td>
                  ))}
                  <td className="px-0.5 py-1 sm:px-1 text-right font-semibold">{f2(c.score)}<span className="ml-1 text-[9px] font-normal text-ice-100/40">{rkTxt(ranks?.comps?.[c.name])}</span></td>
                </tr>
              ))}
              <tr className="border-t border-white/20 text-gold">
                <td className="sticky left-0 z-10 bg-[#141a2e] px-1 py-1 text-left font-bold">PCS</td>
                <td colSpan={jc} className="sm:hidden" />
                <td colSpan={jc + 1} className="hidden sm:table-cell" />
                <td className="px-0.5 py-1 sm:px-1 text-right font-bold">{f2(d.pcs)}</td>
              </tr>
              <tr className="text-ice-100/60">
                <td className="sticky left-0 z-10 bg-[#141a2e] px-1 py-1 text-left">{t("deductions")}</td>
                <td colSpan={jc} className="sm:hidden" />
                <td colSpan={jc + 1} className="hidden sm:table-cell" />
                <td className="px-0.5 py-1 sm:px-1 text-right">{f2(d.ded)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
