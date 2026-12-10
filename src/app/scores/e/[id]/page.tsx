import Link from "next/link";
import { notFound } from "next/navigation";
import { scoresConfigured } from "@/lib/scoresDb";
import { getEvent, originOf } from "@/lib/scoresQueries";
import { getT } from "@/lib/scoresT";
import { Crumbs, Flag, NotConfigured, RankBadge, SkaterLink, f2 } from "../../_components/ui";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: { id: string } }) {
  if (!scoresConfigured) return { title: "Resultados" };
  const e = await getEvent(params.id);
  return { title: e ? `${e.name} · ${e.competition.name}` : "Resultados" };
}

export default async function EventResultsPage({ params }: { params: { id: string } }) {
  if (!scoresConfigured) return <NotConfigured />;
  const t = getT();
  const ev = await getEvent(params.id);
  if (!ev) notFound();

  // Programas sin acta detallada (p. ej. el corto no publicado): solo se conoce el puesto, sin puntuación.
  const haveNames = new Set(ev.segments.map((s: any) => String(s.name).toLowerCase()));
  const rankOnly: string[] = [];
  for (const e of ev.entries as any[]) for (const k of Object.keys((e.segRanks as Record<string, unknown> | null) ?? {})) if (!haveNames.has(k.toLowerCase()) && !rankOnly.includes(k)) rankOnly.push(k);
  type Col = { kind: "seg"; s: any } | { kind: "rank"; name: string };
  const cols: Col[] = [
    ...rankOnly.filter((n) => /short|style/i.test(n)).map((name) => ({ kind: "rank" as const, name })),
    ...ev.segments.map((s: any) => ({ kind: "seg" as const, s })),
    ...rankOnly.filter((n) => !/short|style/i.test(n)).map((name) => ({ kind: "rank" as const, name })),
  ];

  return (
    <div className="space-y-5">
      <Crumbs
        items={[
          { href: "/scores", label: t("results") },
          { href: `/scores/c/${ev.competition.id}`, label: ev.competition.name },
          { label: ev.name },
        ]}
      />
      <div>
        <h1 className="font-display text-2xl font-extrabold sm:text-3xl tracking-tight text-white">{ev.name}</h1>
        <p className="text-sm text-ice-100/60 mt-1">{t("results_comp", { c: ev.competition.name })}</p>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-white/10">
        <table className="w-full text-[13px] sm:text-sm">
          <thead>
            <tr className="bg-white/10 text-left text-xs uppercase tracking-wider text-ice-100/70">
              <th className="px-2 py-2 w-9 sm:px-3 sm:py-2.5 sm:w-12">#</th>
              <th className="px-1.5 py-2 sm:px-2 sm:py-2.5">{t("skater")}</th>
              <th className="hidden px-2 py-2.5 sm:table-cell">{t("origin")}</th>
              <th className="px-1.5 py-2 text-right sm:hidden">{t("total")}</th>
              {cols.map((c) =>
                c.kind === "seg" ? (
                  <th key={c.s.id} className="whitespace-nowrap px-1.5 py-2 text-right sm:px-2 sm:py-2.5">
                    <Link href={`/scores/s/${c.s.id}`} className="text-accent hover:underline">
                      {c.s.name}
                    </Link>
                  </th>
                ) : (
                  <th key={c.name} className="whitespace-nowrap px-1.5 py-2 text-right text-ice-100/70 sm:px-2 sm:py-2.5">
                    {c.name}
                  </th>
                ),
              )}
              <th className="hidden px-3 py-2.5 text-right sm:table-cell">{t("total")}</th>
            </tr>
          </thead>
          <tbody className="bg-white/[0.03]">
            {ev.entries.map((e: any) => {
              const total = e.points ?? e.results.reduce((s: number, r: any) => s + r.total, 0); // total oficial del acta si lo trae
              return (
                <tr key={e.id} className="border-t border-white/5">
                  <td className="px-2 py-1.5 sm:px-3 sm:py-2">
                    <RankBadge rank={e.finalRank} />
                  </td>
                  <td className="px-1.5 py-1.5 leading-tight sm:px-2 sm:py-2">
                    <SkaterLink person={e.person} partner={e.partner} />
                    {/* En móvil la bandera va en su propia línea bajo el nombre (si no, queda pegada a la última palabra). */}
                    <div className="mt-1.5 text-[11px] text-ice-100/50 sm:hidden">
                      <Flag code={originOf(e)} />
                    </div>
                  </td>
                  <td className="hidden px-2 py-2 text-xs text-ice-100/50 sm:table-cell">{originOf(e)}</td>
                  <td className="px-1.5 py-1.5 text-right font-bold tabular-nums text-gold sm:hidden">{e.results.length || e.points != null ? f2(total) : "–"}</td>
                  {cols.map((c) => {
                    if (c.kind === "rank") {
                      const raw = (e.segRanks as Record<string, number | { rank: number; total?: number }> | null)?.[c.name];
                      const pos = raw == null ? null : typeof raw === "number" ? raw : raw.rank;
                      const tot = raw != null && typeof raw === "object" ? raw.total ?? null : null;
                      return (
                        <td key={c.name} className="whitespace-nowrap px-1.5 py-1.5 text-right tabular-nums sm:px-2 sm:py-2">
                          {pos != null ? (
                            <span className="inline-flex items-center gap-1.5" title={tot != null ? "Calculado: total oficial menos el programa libre" : undefined}>
                              {tot != null && <span className="text-ice-50">{f2(tot)}</span>}
                              <RankBadge rank={pos} />
                            </span>
                          ) : (
                            <span className="text-ice-100/30">–</span>
                          )}
                        </td>
                      );
                    }
                    const s = c.s;
                    const r = e.results.find((x: any) => x.segmentId === s.id);
                    return (
                      <td key={s.id} className="whitespace-nowrap px-1.5 py-1.5 text-right tabular-nums sm:px-2 sm:py-2">
                        {r ? (
                          <span className="inline-flex items-center gap-1.5">
                            <Link href={`/scores/s/${s.id}?entry=${e.id}`} className="text-ice-50 hover:text-accent hover:underline">
                              {f2(r.total)}
                            </Link>{" "}
                            <RankBadge rank={r.rank} />
                          </span>
                        ) : (
                          <span className="text-ice-100/30">–</span>
                        )}
                      </td>
                    );
                  })}
                  <td className="hidden px-3 py-2 text-right font-bold tabular-nums text-gold sm:table-cell">{e.results.length || e.points != null ? f2(total) : "–"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
