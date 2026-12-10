import Link from "next/link";
import { scoresConfigured } from "@/lib/scoresDb";
import { LoginWall, isLoggedIn } from "../_components/gate";
import { getTop, getTopOptions } from "@/lib/scoresQueries";
import { getT } from "@/lib/scoresT";
import { categoryLabel, circuitLabel } from "@/lib/scoresI18n";
import { parseFilters, one, type SP } from "@/lib/scoresFilters";
import { NotConfigured, RankBadge, SkaterLink, f2, fmtDate } from "../_components/ui";
import RankFilters from "../_components/RankFilters";

export const dynamic = "force-dynamic";
export const metadata = { title: "Rankings" };

export default async function TopPage({ searchParams }: { searchParams: SP }) {
  if (!scoresConfigured) return <NotConfigured />;
  const t = getT();
  const GENDER_LABEL: Record<string, string> = { MEN: t("g_men"), LADIES: t("g_ladies"), NONE: t("g_none") };
  const METRICS = [
    { id: "short", label: t("m_short") },
    { id: "long", label: t("m_long") },
    { id: "combined", label: t("m_combined") },
  ];
  const STATS = [
    { id: "total", label: t("s_total") },
    { id: "tes", label: t("s_tes") },
    { id: "pcs", label: t("s_pcs") },
  ];
  if (!(await isLoggedIn())) return <LoginWall what={t("what_rankings")} path={"/scores/top"} />;
  const opt = await getTopOptions();
  const { discs, genders, cg, cats, kinds, circuits, cid, countries, comp, skater, unique, from, to, limit } = parseFilters(searchParams, opt);
  const metric = (METRICS.find((m) => m.id === one(searchParams.m))?.id ?? "long") as "short" | "long" | "combined";
  const stat = (STATS.find((s) => s.id === one(searchParams.s))?.id ?? "total") as "total" | "tes" | "pcs";

  const rows = await getTop({ discs, genders, cats, circuits, kinds, cid, countries, comp, skater, from, to, metric, stat, unique, limit });

  const cgLabel = (id: string) => (id === "NONE" ? t("no_category_l") : ["senior", "junior", "youth", "cadet"].includes(id) ? t(`cg_${id}` as any) : categoryLabel(opt.categories.find((c) => c.toLowerCase().startsWith(id)) ?? id, t.locale));
  const summary = [
    discs.length ? discs.join(", ") : t("all_modalities"),
    genders.length ? genders.map((g) => GENDER_LABEL[g]).join(" + ") : t("all_genders"),
    cg.length ? cg.map(cgLabel).join(" + ") : t("all_categories"),
    from === to ? from : `${from}–${to}`,
    METRICS.find((m) => m.id === metric)?.label,
    ...(kinds.length ? [kinds.map((k) => t(`kind_${k}` as any)).join(" + ")] : []),
    ...(cid ? [opt.comps.find((c) => c.id === cid)?.n ?? ""] : []),
    ...(circuits.length ? [circuits.map((k) => circuitLabel(k, t.locale)).join(" + ")] : []),
    ...(countries.length ? [countries.join(", ")] : []),
    ...(comp ? [`“${comp}”`] : []),
    ...(skater ? [`“${skater}”`] : []),
    ...(unique ? [t("best_per_skater_s")] : []),
  ].join(" · ");
  const chk = "accent-indigo-500";
  const label = "text-[11px] font-semibold uppercase tracking-wider text-ice-100/50 mb-1.5";
  const sel = "w-full max-w-full sm:w-auto rounded-lg border border-white/15 bg-[#161b2e] px-2.5 py-1.5 text-sm text-white [color-scheme:dark]";

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-3xl font-extrabold tracking-tight text-white">{t("rankings_title")}</h1>
        <p className="text-sm text-ice-100/60 mt-1">
          {t("rankings_sub")}
        </p>
      </div>

      <RankFilters
        action="/scores/top"
        locale={t.locale}
        summary={summary}
        comps={opt.comps}
        facets={opt.facets}
        disciplines={opt.disciplines}
        categories={opt.categories}
        seasons={opt.seasons}
        circuits={opt.circuits}
        hasNoGender={opt.hasNoGender}
        hasNoCategory={opt.hasNoCategory}
        init={{ d: discs, g: genders, cg, kd: kinds, k: circuits, from, to, cid, p: countries.join(", "), q: comp, b: skater }}
      >
        <div className="grid gap-4 rounded-xl bg-white/[0.03] p-3 sm:flex sm:flex-wrap sm:items-end">
          <div>
            <div className={label}>{t("rank_of")}</div>
            <select name="m" defaultValue={metric} className={sel}>
              {METRICS.map((m) => <option key={m.id} value={m.id} className="bg-[#161b2e] text-white">{m.label}</option>)}
            </select>
          </div>
          <div>
            <div className={label}>{t("mark")}</div>
            <select name="s" defaultValue={stat} className={sel} disabled={metric === "combined"}>
              {STATS.map((s) => <option key={s.id} value={s.id} className="bg-[#161b2e] text-white">{s.label}</option>)}
            </select>
          </div>
          <div>
            <div className={label}>{t("show_n")}</div>
            <select name="n" defaultValue={String(limit)} className={sel}>
              {[25, 50, 100, 200].map((n) => <option key={n} value={n} className="bg-[#161b2e] text-white">Top {n}</option>)}
            </select>
          </div>
          <label className="flex items-center gap-1.5 pb-2 text-sm">
            <input type="checkbox" name="u" value="1" defaultChecked={unique} className={chk} /> {t("only_best_skater")}
          </label>
          {metric === "combined" && <p className="text-[11px] text-ice-100/40 sm:w-full">{t("combined_note")}</p>}
        </div>
      </RankFilters>

      {rows.length === 0 ? (
        <p className="text-ice-100/60 text-sm">{t("no_results_filters")}</p>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-white/10">
          <table className="w-full text-sm">
            <thead className="bg-white/10 text-xs uppercase tracking-wider text-ice-100/70">
              <tr>
                <th className="px-3 py-2 text-left w-12">#</th>
                <th className="px-3 py-2 text-left">{t("skater")}</th>
                <th className="px-3 py-2 text-left">{t("event_col")}</th>
                <th className="px-3 py-2 text-left hidden md:table-cell">{t("competition_col")}</th>
                <th className="px-3 py-2 text-right">{metric === "combined" || stat === "total" ? t("col_total") : stat === "tes" ? "TES" : "PCS"}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {rows.map((r, i) => {
                const href = r.segmentId ? `/scores/s/${r.segmentId}?entry=${r.entry.id}` : `/scores/e/${r.event.id}`;
                return (
                  <tr key={(r.segmentId ?? r.event.id) + r.entry.id} className="hover:bg-white/5">
                    <td className="px-3 py-2.5"><RankBadge rank={i + 1} /></td>
                    <td className="px-3 py-2.5">
                      <SkaterLink person={r.entry.person} partner={r.entry.partner} />
                      <div className="text-[11px] text-ice-100/40">{r.entry.country || r.entry.club || ""}</div>
                    </td>
                    <td className="px-3 py-2.5 text-xs text-ice-100/70">
                      {r.event.name}
                      {r.segment && <div className="text-ice-100/40"><Link href={href} className="hover:underline">{r.segment}</Link></div>}
                      <div className="mt-1 text-[11px] text-ice-100/50 md:hidden">
                        <Link href={`/scores/c/${r.event.competition.id}`} className="hover:underline">{r.event.competition.name}</Link>
                        <div className="text-ice-100/40">{r.event.competition.season}{r.date ? ` · ${fmtDate(r.date)}` : ""}</div>
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-xs text-ice-100/60 hidden md:table-cell">
                      <Link href={`/scores/c/${r.event.competition.id}`} className="hover:underline">{r.event.competition.name}</Link>
                      <div className="text-ice-100/40">{r.event.competition.season}{r.date ? ` · ${fmtDate(r.date)}` : ""}</div>
                    </td>
                    <td className="px-3 py-2.5 text-right font-bold tabular-nums">
                      <Link href={href} className="text-accent hover:underline">{f2(r.value)}</Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
