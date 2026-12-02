import Link from "next/link";
import { scoresConfigured } from "@/lib/scoresDb";
import { LoginWall, isLoggedIn } from "../_components/gate";
import { getRecords, getTopOptions } from "@/lib/scoresQueries";
import { getT } from "@/lib/scoresT";
import { categoryLabel, circuitLabel } from "@/lib/scoresI18n";
import { NotConfigured, RankBadge, SkaterLink, f2, fmtDate } from "../_components/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Récords" };

type SP = Record<string, string | string[] | undefined>;
const arr = (v: string | string[] | undefined): string[] => (v == null ? [] : Array.isArray(v) ? v : [v]).filter(Boolean);
const one = (v: string | string[] | undefined) => arr(v)[0];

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
  const first = !Object.keys(searchParams).length;

  const discs = first ? (opt.disciplines.includes("Free Skating") ? ["Free Skating"] : opt.disciplines.slice(0, 1)) : arr(searchParams.d);
  const genders = arr(searchParams.g);
  const cats = arr(searchParams.c);
  const circuits = arr(searchParams.k);
  const countries = (one(searchParams.p) || "")
    .split(/[\s,;]+/)
    .map((x) => x.trim().toUpperCase())
    .filter(Boolean);
  const comp = (one(searchParams.q) || "").trim();
  const skater = (one(searchParams.b) || "").trim();
  const unique = one(searchParams.u) === "1";
  const seasons = opt.seasons;
  const lo = seasons[0] ?? "";
  const hi = seasons[seasons.length - 1] ?? "";
  let from = one(searchParams.from) && seasons.includes(one(searchParams.from)!) ? one(searchParams.from)! : lo;
  let to = one(searchParams.to) && seasons.includes(one(searchParams.to)!) ? one(searchParams.to)! : hi;
  if (from > to) [from, to] = [to, from];
  const kind = one(searchParams.m) || "g:Saltos";
  const element = (one(searchParams.e) || "").trim();
  const limit = [25, 50, 100, 200].includes(Number(one(searchParams.n))) ? Number(one(searchParams.n)) : 50;

  const { rows, types } = await getRecords({ discs, genders, cats, circuits, countries, comp, skater, from, to, group: kind, element, unique, limit });
  const kindLabel = kind.startsWith("t:") ? typeLabel(kind.slice(2)) : GROUPS.find((g) => g.id === kind)?.label ?? "";

  const summary = [
    discs.length ? discs.join(", ") : t("all_modalities"),
    genders.length ? genders.map((g) => GENDER_LABEL[g]).join(" + ") : t("all_genders"),
    cats.length ? cats.map((c) => (c === "NONE" ? t("no_category_l") : categoryLabel(c, t.locale))).join(" + ") : t("all_categories"),
    from === to ? from : `${from}–${to}`,
    kindLabel,
    ...(element ? [`“${element}”`] : []),
    ...(circuits.length ? [circuits.map((k) => circuitLabel(k, t.locale)).join(" + ")] : []),
    ...(countries.length ? [countries.join(", ")] : []),
    ...(comp ? [`“${comp}”`] : []),
    ...(skater ? [`“${skater}”`] : []),
    ...(unique ? [t("best_per_skater_s")] : []),
  ].join(" · ");
  const genderOpts = ["MEN", "LADIES", ...(opt.hasNoGender ? ["NONE"] : [])];
  const catOpts = [...opt.categories, ...(opt.hasNoCategory ? ["NONE"] : [])];
  const chk = "accent-indigo-500";
  const box = "flex flex-wrap gap-x-4 gap-y-1.5";
  const label = "text-[11px] font-semibold uppercase tracking-wider text-ice-100/50 mb-1.5";
  const sel = "rounded-lg border border-white/15 bg-[#161b2e] px-2.5 py-1.5 text-sm text-white [color-scheme:dark]";
  const inp = "rounded-lg border border-white/15 bg-[#161b2e] px-2.5 py-1.5 text-sm text-white placeholder:text-ice-100/30 [color-scheme:dark]";

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-3xl font-extrabold tracking-tight text-white">{t("records_title")}</h1>
        <p className="text-sm text-ice-100/60 mt-1">
          {t("records_sub")}
        </p>
      </div>

      <details className="group rounded-2xl border border-white/10 bg-white/[0.03]">
        <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 text-sm">
          <span className="font-bold text-white">{t("filters")}</span>
          <span className="text-xs text-ice-100/60">{summary}</span>
          <span className="ml-auto text-xs text-accent group-open:hidden">{t("show")}</span>
          <span className="ml-auto hidden text-xs text-accent group-open:inline">{t("hide")}</span>
        </summary>
      <form method="get" className="space-y-4 border-t border-white/10 p-4">
        <div className="grid gap-4 md:grid-cols-3">
          <div>
            <div className={label}>{t("modality")}</div>
            <div className={box}>
              {opt.disciplines.map((d) => (
                <label key={d} className="flex items-center gap-1.5 text-sm">
                  <input type="checkbox" name="d" value={d} defaultChecked={discs.includes(d)} className={chk} /> {d}
                </label>
              ))}
            </div>
          </div>
          <div>
            <div className={label}>{t("gender")}</div>
            <div className={box}>
              {genderOpts.map((g) => (
                <label key={g} className="flex items-center gap-1.5 text-sm">
                  <input type="checkbox" name="g" value={g} defaultChecked={genders.includes(g)} className={chk} /> {GENDER_LABEL[g]}
                </label>
              ))}
            </div>
          </div>
          <div>
            <div className={label}>{t("category")}</div>
            <div className={box}>
              {catOpts.map((c) => (
                <label key={c} className="flex items-center gap-1.5 text-sm">
                  <input type="checkbox" name="c" value={c} defaultChecked={cats.includes(c)} className={chk} /> {c === "NONE" ? t("no_category") : categoryLabel(c, t.locale)}
                </label>
              ))}
            </div>
          </div>
        </div>

        {opt.circuits.length > 0 && (
          <div>
            <div className={label}>{t("circuit")}</div>
            <div className={box}>
              {opt.circuits.map((k) => (
                <label key={k} className="flex items-center gap-1.5 text-sm">
                  <input type="checkbox" name="k" value={k} defaultChecked={circuits.includes(k)} className={chk} /> {circuitLabel(k, t.locale)}
                </label>
              ))}
            </div>
          </div>
        )}

        <div className="grid gap-4 md:grid-cols-3">
          <div>
            <div className={label}>{t("country_codes")}</div>
            <input name="p" defaultValue={countries.join(", ")} placeholder="ESP, ITA, FRA" className={inp + " w-full"} />
          </div>
          <div>
            <div className={label}>{t("comp_contains")}</div>
            <input name="q" defaultValue={comp} placeholder="World Skate Games" className={inp + " w-full"} />
          </div>
          <div>
            <div className={label}>{t("skater_contains")}</div>
            <input name="b" defaultValue={skater} placeholder={t("name_ph")} className={inp + " w-full"} />
          </div>
        </div>

        <div className="flex flex-wrap items-end gap-4">
          <div>
            <div className={label}>{t("seasons")}</div>
            <div className="flex items-center gap-2 text-sm">
              <select name="from" defaultValue={from} className={sel}>
                {seasons.map((s) => <option key={s} value={s} className="bg-[#161b2e] text-white">{s}</option>)}
              </select>
              <span className="text-ice-100/50">{t("to")}</span>
              <select name="to" defaultValue={to} className={sel}>
                {seasons.map((s) => <option key={s} value={s} className="bg-[#161b2e] text-white">{s}</option>)}
              </select>
            </div>
          </div>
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
            <input name="e" defaultValue={element} placeholder="4Lz, 3A, ChSt…" className={inp + " w-32"} />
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
          <button type="submit" className="rounded-lg bg-indigo-600 hover:bg-indigo-500 px-4 py-2 text-sm font-bold text-white transition">
            {t("apply")}
          </button>
          <Link href="/scores/records" className="text-xs text-ice-100/50 hover:underline pb-2">{t("reset")}</Link>
        </div>
      </form>
      </details>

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
