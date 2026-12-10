import Link from "next/link";
import { notFound } from "next/navigation";
import { scoresConfigured } from "@/lib/scoresDb";
import { getCompetition, originOf } from "@/lib/scoresQueries";
import { categoryLabel, circuitLabel } from "@/lib/scoresI18n";
import { getT } from "@/lib/scoresT";
import { Crumbs, Flag, NotConfigured, RankBadge, SkaterLink, f2, fmtDate } from "../../_components/ui";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: { id: string } }) {
  if (!scoresConfigured) return { title: "Competición" };
  const c = await getCompetition(params.id);
  return { title: c ? c.name : "Competición" };
}


export default async function CompetitionPage({
  params,
  searchParams,
}: {
  params: { id: string };
  searchParams: { d?: string; c?: string; g?: string };
}) {
  if (!scoresConfigured) return <NotConfigured />;
  const t = getT();
  const genderLabel = (g: string) => (g === "MEN" ? t("g_men_s") : g === "LADIES" ? t("g_ladies_s") : g);
  const comp = await getCompetition(params.id);
  if (!comp) notFound();

  const allEvents: any[] = comp.events;
  const uniq = (key: string) =>
    Array.from(new Set(allEvents.map((e) => e[key]).filter(Boolean))).sort((a: any, b: any) => String(a).localeCompare(String(b))) as string[];
  const disciplines = uniq("discipline");
  const categories = uniq("category");
  const genders = uniq("gender");
  const fd = disciplines.includes(searchParams.d || "") ? searchParams.d! : "";
  const fc = categories.includes(searchParams.c || "") ? searchParams.c! : "";
  const fg = genders.includes(searchParams.g || "") ? searchParams.g! : "";
  const events = allEvents.filter((e) => (!fd || e.discipline === fd) && (!fc || e.category === fc) && (!fg || e.gender === fg));
  const hrefWith = (patch: { d?: string; c?: string; g?: string }) => {
    const next = { d: fd, c: fc, g: fg, ...patch };
    const qs = new URLSearchParams();
    if (next.d) qs.set("d", next.d);
    if (next.c) qs.set("c", next.c);
    if (next.g) qs.set("g", next.g);
    const str = qs.toString();
    return `/scores/c/${comp.id}${str ? `?${str}` : ""}`;
  };
  const chip = (active: boolean) =>
    `rounded-lg border px-2.5 py-1 text-xs transition ${
      active ? "border-accent bg-accent/15 text-white" : "border-white/10 bg-white/5 text-ice-100/70 hover:border-white/30"
    }`;
  const FilterRow = ({ label, items, current, field }: { label: string; items: { v: string; t: string }[]; current: string; field: "d" | "c" | "g" }) =>
    items.length < 2 ? null : (
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="w-full text-[11px] font-semibold uppercase tracking-wider text-ice-100/50 sm:w-20">{label}</span>
        <Link href={hrefWith({ [field]: "" })} className={chip(!current)}>
          {t("all_f")}
        </Link>
        {items.map((it) => (
          <Link key={it.v} href={hrefWith({ [field]: it.v })} className={chip(current === it.v)}>
            {it.t}
          </Link>
        ))}
      </div>
    );

  return (
    <div className="space-y-5">
      <Crumbs items={[{ href: "/scores", label: t("results") }, { href: `/scores?season=${comp.season}`, label: comp.season }, { label: comp.name }]} />
      <div>
        <h1 className="font-display text-2xl font-extrabold sm:text-3xl tracking-tight text-white">{comp.name}</h1>
        <p className="text-sm text-ice-100/60 mt-1">
          {[comp.location, comp.startDate && fmtDate(comp.startDate)].filter(Boolean).join(" · ")}
        </p>
      </div>

      <details open={!!(fd || fc || fg)} className="group rounded-2xl border border-white/10 bg-white/[0.03] p-3">
        <summary className="flex cursor-pointer list-none items-center justify-between text-xs font-semibold text-ice-100/80">
          <span>
            {t("filters")}{(fd || fc || fg) && <span className="ml-1 text-accent">· {t("active")}</span>}
            <span className="ml-2 font-normal text-ice-100/40">
              {t("n_of_events", { a: events.length, b: allEvents.length })}
            </span>
          </span>
          <span className="text-ice-100/50 transition group-open:rotate-180">▾</span>
        </summary>
        <div className="mt-3 space-y-2">
        <FilterRow label={t("modality")} items={disciplines.map((v) => ({ v, t: v }))} current={fd} field="d" />
        <FilterRow label={t("category")} items={categories.map((v) => ({ v, t: categoryLabel(v, t.locale) }))} current={fc} field="c" />
        <FilterRow label={t("gender")} items={genders.map((v) => ({ v, t: genderLabel(v) }))} current={fg} field="g" />
        </div>
      </details>

      <div className="grid gap-4 lg:grid-cols-2">
        {events.map((ev: any) => (
          <div key={ev.id} className="overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03]">
            <div className="bg-white/10 px-3 py-2.5 sm:px-4">
              <Link href={`/scores/e/${ev.id}`} className="font-bold leading-snug text-white hover:underline">
                {ev.name}
              </Link>
              <span className="ml-2 whitespace-nowrap text-xs text-ice-100/50">{t("participants", { n: ev._count.entries })}</span>
            </div>
            <div className="flex flex-wrap gap-1.5 border-b border-white/5 px-3 py-2 text-xs sm:px-4">
              <Link href={`/scores/e/${ev.id}`} className="rounded-md border border-white/15 px-2 py-0.5 text-accent hover:border-white/40">
                {t("final_results")}
              </Link>
              {ev.segments.map((s: any) => (
                <Link key={s.id} href={`/scores/s/${s.id}`} className="rounded-md border border-white/15 px-2 py-0.5 text-accent hover:border-white/40">
                  {s.name}
                </Link>
              ))}
            </div>
            <table className="w-full text-[13px] sm:text-sm">
              <tbody>
                {ev.entries.map((e: any) => (
                  <tr key={e.id} className="border-b border-white/5 last:border-0">
                    <td className="w-9 px-2 py-1.5 sm:w-10 sm:px-3 sm:py-2">
                      <RankBadge rank={e.finalRank} />
                    </td>
                    <td className="py-1.5 leading-tight sm:py-2">
                      <SkaterLink person={e.person} partner={e.partner} />
                      {/* En móvil la bandera va en su propia línea bajo el nombre (si no, queda pegada a la última palabra). */}
                    <div className="mt-1.5 text-[11px] text-ice-100/50 sm:hidden">
                      <Flag code={originOf(e)} />
                    </div>
                    </td>
                    <td className="hidden px-2 py-2 text-xs text-ice-100/50 sm:table-cell">{originOf(e)}</td>
                    <td className="px-2 py-1.5 text-right tabular-nums text-ice-100 sm:px-3 sm:py-2">{f2(e.points)}</td>
                  </tr>
                ))}
                {ev.entries.length === 0 && (
                  <tr>
                    <td className="px-4 py-3 text-xs text-ice-100/50">{t("no_final")}</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        ))}
        {events.length === 0 && <p className="text-sm text-ice-100/60">{t("no_events_filters")}</p>}
      </div>
    </div>
  );
}
