import Link from "next/link";
import { notFound } from "next/navigation";
import { scoresConfigured } from "@/lib/scoresDb";
import { getSegment, getSegmentMarks } from "@/lib/scoresQueries";
import { getT } from "@/lib/scoresT";
import { Crumbs, NotConfigured } from "../../_components/ui";
import ProtocolCard from "../../_components/ProtocolCard";
import SegmentSummary, { MarkBadge, componentRanks, markFor } from "../../_components/SegmentSummary";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: { id: string } }) {
  if (!scoresConfigured) return { title: "Resultados detallados" };
  const s = await getSegment(params.id);
  return { title: s ? `${s.event.name} · ${s.name}` : "Resultados detallados" };
}

export default async function SegmentProtocolPage({
  params,
  searchParams,
}: {
  params: { id: string };
  searchParams: { entry?: string };
}) {
  if (!scoresConfigured) return <NotConfigured />;
  const t = getT();
  const seg = await getSegment(params.id);
  if (!seg) notFound();
  const ev = seg.event;
  // ?entry=… → solo el protocolo de ese patinador (enlaces desde su perfil y los resultados finales).
  const only = searchParams.entry ? seg.results.filter((r: any) => r.entry.id === searchParams.entry) : [];
  const results = only.length ? only : seg.results;
  const single = only.length === 1;
  const marks = await getSegmentMarks(seg.id);
  const { out: ranks } = componentRanks(seg.results as any[]);

  return (
    <div className="space-y-5">
      <Crumbs
        items={[
          { href: "/scores", label: t("results") },
          { href: `/scores/c/${ev.competition.id}`, label: ev.competition.name },
          { href: `/scores/e/${ev.id}`, label: ev.name },
          { label: seg.name },
        ]}
      />
      <div>
        <h1 className="font-display text-2xl font-extrabold sm:text-3xl tracking-tight text-white">
          {ev.name} · {seg.name}
        </h1>
        <div className="mt-2 flex flex-wrap gap-2 text-xs">
          <Link href={`/scores/e/${ev.id}`} className="rounded-lg border border-white/15 px-2.5 py-1 text-accent hover:border-white/40">
            {t("final_results")}
          </Link>
          <Link href={`/scores/s/${seg.id}/tallies`} className="rounded-lg border border-white/15 px-2.5 py-1 text-accent hover:border-white/40">
            {t("judge_scores")}
          </Link>
          {ev.segments.map((s: any) => (
            <Link
              key={s.id}
              href={`/scores/s/${s.id}`}
              className={`rounded-lg border px-2.5 py-1 ${
                s.id === seg.id ? "border-indigo-500 bg-indigo-600/20 text-indigo-200" : "border-white/15 text-accent hover:border-white/40"
              }`}
            >
              {s.name}
            </Link>
          ))}
        </div>
      </div>

      {!single && <SegmentSummary results={seg.results as any[]} marks={marks as any} t={t} />}

      {single && (
        <p className="text-sm text-ice-100/60">
          {t("protocol_one")}
          <Link href={`/scores/s/${seg.id}`} className="text-accent hover:underline">
            {t("see_all_skaters", { n: seg.results.length })}
          </Link>
        </p>
      )}

      <div className="grid gap-4">
        {results.map((r: any) => (
          <ProtocolCard key={r.id} result={r} ranks={ranks.get(r.id)} mark={<MarkBadge kind={markFor(r.id, marks as any)} t={t} />} />
        ))}
      </div>
    </div>
  );
}
