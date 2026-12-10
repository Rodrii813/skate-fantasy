import Link from "next/link";
import type { getT } from "@/lib/scoresT";
import { RankBadge, f2, fmtDate } from "./ui";
import { computeBests, type BestRow, type Mark, type PBEntry } from "./personalBests";

type T = ReturnType<typeof getT>;

function Where({ m }: { m: Mark }) {
  return (
    <div className="mt-0.5 text-[11px] leading-snug text-ice-100/55">
      <Link href={`/scores/c/${m.competitionId}`} className="hover:underline">{m.competition}</Link>
      {m.date ? <span className="text-ice-100/40"> · {fmtDate(m.date as any)}</span> : null}
    </div>
  );
}

// Marcas personales: mejor histórica y mejor de la temporada elegida por segmento, total de prueba, TES y PCS,
// más los 5 mejores segmentos de toda su carrera.
export default function PersonalBestsCard({
  entries,
  season,
  name1,
  name2,
  t,
}: {
  entries: PBEntry[];
  season: string;
  name1: string;
  name2: string;
  t: T;
}) {
  const { rows, topSegments } = computeBests(entries, season);
  const label: Record<BestRow["key"], string> = {
    s0: name1,
    s1: name2,
    total: t("pb_event_total"),
    tes: t("pb_tes"),
    pcs: t("pb_pcs"),
  };
  const shown = rows.filter((r) => r.all);
  if (shown.length === 0) return null;

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="overflow-hidden rounded-2xl border border-white/10">
        <div className="grid grid-cols-[1fr_1fr_1fr] gap-2 bg-white/10 px-4 py-2 text-[11px] font-bold uppercase tracking-wider text-ice-100/80">
          <span>{t("pb_title")}</span>
          <span>{t("pb_all")}</span>
          <span>{t("pb_season", { s: season })}</span>
        </div>
        <div className="divide-y divide-white/5 bg-white/[0.03]">
          {shown.map((r) => (
            <div key={r.key} className="grid grid-cols-[1fr_1fr_1fr] gap-2 px-4 py-2.5">
              <div className="text-xs text-ice-100/70">{label[r.key]}</div>
              <div>
                <div className="text-base font-bold tabular-nums text-gold">{f2(r.all!.value)}</div>
                <Where m={r.all!} />
              </div>
              <div>
                {r.season ? (
                  <>
                    <div className="text-base font-bold tabular-nums text-white">
                      {f2(r.season.value)}
                      {r.season.entryId === r.all!.entryId && r.season.value === r.all!.value && (
                        <span title={t("pb_tip")} className="ml-1.5 rounded bg-gold/20 px-1 text-[10px] font-bold text-gold">PB</span>
                      )}
                    </div>
                    <Where m={r.season} />
                  </>
                ) : (
                  <div className="text-base text-ice-100/30">–</div>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-white/10">
        <div className="bg-white/10 px-4 py-2 text-[11px] font-bold uppercase tracking-wider text-ice-100/80">{t("pb_top")}</div>
        <div className="divide-y divide-white/5 bg-white/[0.03]">
          {topSegments.map((m, i) => (
            <div key={(m.segmentId ?? "") + m.entryId} className="flex items-center gap-3 px-4 py-2.5">
              <span className="w-4 text-xs tabular-nums text-ice-100/40">{i + 1}</span>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-semibold text-white">
                  {m.segmentId ? (
                    <Link href={`/scores/s/${m.segmentId}?entry=${m.entryId}`} className="hover:underline">{m.segment}</Link>
                  ) : (
                    m.segment
                  )}
                  <span className="ml-2 text-xs font-normal text-ice-100/50">{m.event}</span>
                </div>
                <Where m={m} />
              </div>
              <div className="flex items-center gap-2">
                <span className="text-base font-bold tabular-nums text-gold">{f2(m.value)}</span>
                <RankBadge rank={m.rank} />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
