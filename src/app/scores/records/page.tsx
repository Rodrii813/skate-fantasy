import Link from "next/link";
import { scoresConfigured } from "@/lib/scoresDb";
import { LoginWall, isLoggedIn } from "../_components/gate";
import { getRecords, getTopOptions } from "@/lib/scoresQueries";
import { getT } from "@/lib/scoresT";
import { categoryLabel, circuitLabel } from "@/lib/scoresI18n";
import { parseFilters, one, type SP } from "@/lib/scoresFilters";
import { NotConfigured, RankBadge, SkaterLink, f2, fmtDate } from "../_components/ui";
import RankFilters from "../_components/RankFilters";

export const dynamic = "force-dynamic";
export const metadata = { title: "Récords" };

const GROUP_IDS = ["all", "g:Saltos", "g:Piruetas", "g:Pasos y secuencias", "g:Elevaciones"] as const;
const GROUP_KEY: Record<string, "grp_all" | "grp_jumps" | "grp_spins" | "grp_steps" | "grp_lifts"> = {
  all: "grp_all",
  "g:Saltos": "grp_jumps",
  "g:Piruetas": "grp_spins",
  "g:Pasos y secuencias": "grp_steps",
  "g:Elevaciones": "grp_lifts",
};
const TYPE_KEYS = ["Jump", "ComboJump", "Spin", "ComboSpin", "Step Sequence"];

export default async function TopPage({ searchParams }: { searchParams: SP }) {
  if (!scoresConfigured) return <NotConfigured />;
  const t = getT();
  const GENDER_LABEL: Record<string, string> = { MEN: t("g_men"), LADIES: t("g_ladies"), NONE: t("g_none") };
  const GROUPS = GROUP_IDS.map((id) => ({ id, label: t(GROUP_KEY[id]) }));
  // Nombres legibles de los tipos que trae el acta; el resto se muestra tal cual.
  const typeLabel = (ty: string) => (TYPE_KEYS.includes(ty) ? t(`ty_${ty}` as any) : ty);
  if (!(await isLoggedIn())) return <LoginWall what={t("what_records")} path={"/scores/records"} />;
  const opt = await getTopOptions();
  const { discs, genders, cg, cats, kinds, circuits, cid, countries, comp, skater, unique, from, to, limit } = parseFilters(searchParams, opt);
  const kind = one(searchParams.m) || "g:Saltos";
  const element = (one(searchParams.e) || "").trim();

  const { rows, types } = await getRecords({ discs, genders, cats, circuits, kinds, cid, countries, comp, skater, from, to, group: kind, element, unique, limit });
  const kindLabel = kind.startsWith("t:") ? typeLabel(kind.slice(2)) : GROUPS.find((g) => g.id === kind)?.label ?? "";

  const cgLabel = (id: string) => (id === "NONE" ? t("no_category_l") : ["senior", "junior", "youth", "cadet"].includes(id) ? t(`cg_${id}` as any) : categoryLabel(opt.categories.find((c) => c.toLowerCase().startsWith(id)) ?? id, t.locale));
  const summary = [
    discs.length ? discs.join(", ") : t("all_modalities"),
    genders.length ? genders.map((g) => GENDER_LABEL[g]).join(" + ") : t("all_genders"),
    cg.length ? cg.map(cgLabel).join(" + ") : t("all_categories"),
    from === to ? from : `${from}–${to}`,
    kindLabel,
    ...(element ? [`“${element}”`] : []),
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
  const inp = "rounded-lg border border-white/15 bg-[#161b2e] px-2.5 py-1.5 text-sm text-white placeholder:text-ice-100/30 [color-scheme:dark]";

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-3xl font-extrabold tracking-tight text-white">{t("records_title")}</h1>
        <p className="text-sm text-ice-100/60 mt-1">
          {t("records_sub")}
        </p>
      </div>

      <RankFilters
        action="/scores/records"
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
            <div className={label}>{t("el_kind")}</div>
            <select name="m" defaultValue={kind} className={sel}>
              <optgroup label={t("el_grouped")} className="bg-[#161b2e] text-white">
                {GROUPS.map((g) => <option key={g.id} value={g.id} className="bg-[#161b2e] text-white">{g.label}</option>)}
              </optgroup>
              <optgroup label={t("el_exact")} className="bg-[#161b2e] text-white">
                {types.map((ty) => <option key={ty.type} value={"t:" + ty.type} className="bg-[#161b2e] text-white">{typeLabel(ty.type)}</option>)}
              </optgroup>
            </select>
          </div>
          <div>
            <div className={label}>{t("el_code")}</div>
            <input name="e" defaultValue={element} placeholder="3Lz, 2A, ChSt…" className={inp + " w-full sm:w-32"} />
          </div>
          <div>
            <div className={label}>{t("show_n")}</div>
            <select name="n" defaultValue={String(limit)} className={sel}>
              {[25, 50, 100, 200].map((n) => <option key={n} value={n} className="bg-[#161b2e] text-white">Top {n}</option>)}
            </select>
          </div>
          <label className="flex items-center gap-1.5 pb-2 text-sm">
            <input type="checkbox" name="u" value="1" defaultChecked={unique} className={chk} /> {t("only_best_el")}
          </label>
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
                <th className="px-3 py-2 text-left">{t("element")}</th>
                <th className="px-3 py-2 text-left">{t("skater")}</th>
                <th className="px-3 py-2 text-left hidden md:table-cell">{t("competition_col")}</th>
                <th className="px-3 py-2 text-right hidden sm:table-cell">{t("base")}</th>
                <th className="px-3 py-2 text-right">{t("value")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {rows.map((r, i) => (
                <tr key={r.segmentId + r.entry.id + i} className="hover:bg-white/5">
                  <td className="px-3 py-2.5"><RankBadge rank={i + 1} /></td>
                  <td className="px-3 py-2.5 font-semibold text-white">
                    {r.code}
                    <div className="text-[11px] font-normal text-ice-100/40">{typeLabel(r.type)}</div>
                    <div className="text-[11px] font-normal text-ice-100/50 sm:hidden">{t("base")} {f2(r.base)}</div>
                  </td>
                  <td className="px-3 py-2.5">
                    <SkaterLink person={r.entry.person} partner={r.entry.partner} />
                    <div className="text-[11px] text-ice-100/40">{r.entry.country || r.entry.club || ""}</div>
                    <div className="mt-1 text-[11px] text-ice-100/50 md:hidden">
                      <Link href={`/scores/c/${r.event.competition.id}`} className="hover:underline">{r.event.competition.name}</Link>
                      <div className="text-ice-100/40"><Link href={`/scores/s/${r.segmentId}?entry=${r.entry.id}`} className="hover:underline">{r.segmentName}</Link> · {r.event.competition.season}{r.date ? ` · ${fmtDate(r.date)}` : ""}</div>
                    </div>
                  </td>
                  <td className="px-3 py-2.5 text-xs text-ice-100/60 hidden md:table-cell">
                    <Link href={`/scores/c/${r.event.competition.id}`} className="hover:underline">{r.event.competition.name}</Link>
                    <div className="text-ice-100/40">{r.event.name} · <Link href={`/scores/s/${r.segmentId}?entry=${r.entry.id}`} className="hover:underline">{r.segmentName}</Link> · {r.event.competition.season}{r.date ? ` · ${fmtDate(r.date)}` : ""}</div>
                  </td>
                  <td className="px-3 py-2.5 text-right text-xs text-ice-100/50 tabular-nums hidden sm:table-cell">{f2(r.base)}</td>
                  <td className="px-3 py-2.5 text-right font-bold tabular-nums">
                    <Link href={`/scores/s/${r.segmentId}?entry=${r.entry.id}`} className="text-accent hover:underline">{f2(r.value)}</Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
