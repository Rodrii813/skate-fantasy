import Link from "next/link";
import { notFound } from "next/navigation";
import { scoresConfigured } from "@/lib/scoresDb";
import { getCompetition, originOf } from "@/lib/scoresQueries";
import { Crumbs, NotConfigured, RankBadge, SkaterLink, f2, fmtDate } from "../../_components/ui";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: { id: string } }) {
  if (!scoresConfigured) return { title: "Competición" };
  const c = await getCompetition(params.id);
  return { title: c ? c.name : "Competición" };
}

const GENDER_LABEL: Record<string, string> = { MEN: "Masculino", LADIES: "Femenino" };

export default async function CompetitionPage({
  params,
  searchParams,
}: {
  params: { id: string };
  searchParams: { d?: string; c?: string; g?: string };
}) {
  if (!scoresConfigured) return <NotConfigured />;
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
        <span className="w-20 text-[11px] font-semibold uppercase tracking-wider text-ice-100/50">{label}</span>
        <Link href={hrefWith({ [field]: "" })} className={chip(!current)}>
          Todas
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
      <Crumbs items={[{ href: "/scores", label: "Resultados" }, { href: `/scores?season=${comp.season}`, label: comp.season }, { label: comp.name }]} />
      <div>
        <h1 className="font-display text-3xl font-extrabold tracking-tight text-white">{comp.name}</h1>
        <p className="text-sm text-ice-100/60 mt-1">
          {[comp.location, comp.startDate && fmtDate(comp.startDate)].filter(Boolean).join(" · ")}
        </p>
      </div>

      <div className="space-y-2 rounded-2xl border border-white/10 bg-white/[0.03] p-3">
        <FilterRow label="Modalidad" items={disciplines.map((v) => ({ v, t: v }))} current={fd} field="d" />
        <FilterRow label="Categoría" items={categories.map((v) => ({ v, t: v }))} current={fc} field="c" />
        <FilterRow label="Género" items={genders.map((v) => ({ v, t: GENDER_LABEL[v] ?? v }))} current={fg} field="g" />
        <p className="text-[11px] text-ice-100/40">
          {events.length} de {allEvents.length} pruebas
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {events.map((ev: any) => (
          <div key={ev.id} className="overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03]">
            <div className="bg-white/10 px-4 py-2.5">
              <Link href={`/scores/e/${ev.id}`} className="font-bold text-white hover:underline">
                {ev.name}
              </Link>
              <span className="ml-2 text-xs text-ice-100/50">{ev._count.entries} participantes</span>
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-1 border-b border-white/5 px-4 py-2 text-xs">
              <Link href={`/scores/e/${ev.id}`} className="text-accent hover:underline">
                Resultados finales
              </Link>
              {ev.segments.map((s: any) => (
                <Link key={s.id} href={`/scores/s/${s.id}`} className="text-accent hover:underline">
                  {s.name}
                </Link>
              ))}
            </div>
            <table className="w-full text-sm">
              <tbody>
                {ev.entries.map((e: any) => (
                  <tr key={e.id} className="border-b border-white/5 last:border-0">
                    <td className="w-10 px-3 py-2">
                      <RankBadge rank={e.finalRank} />
                    </td>
                    <td className="py-2">
                      <SkaterLink person={e.person} partner={e.partner} />
                    </td>
                    <td className="px-2 py-2 text-xs text-ice-100/50">{originOf(e)}</td>
                    <td className="px-3 py-2 text-right tabular-nums text-ice-100">{f2(e.points)}</td>
                  </tr>
                ))}
                {ev.entries.length === 0 && (
                  <tr>
                    <td className="px-4 py-3 text-xs text-ice-100/50">Sin clasificación final.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        ))}
        {events.length === 0 && <p className="text-sm text-ice-100/60">Ninguna prueba con esos filtros.</p>}
      </div>
    </div>
  );
}
