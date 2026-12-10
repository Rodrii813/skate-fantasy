import Link from "next/link";
import { scoresConfigured } from "@/lib/scoresDb";
import { getSeasons, getCompetitionsBySeason, getSeasonEvents, searchPeople } from "@/lib/scoresQueries";
import { NotConfigured, fmtDate } from "./_components/ui";
import { circuitLabel, categoryLabel } from "@/lib/scoresI18n";
import { KIND_GROUPS, arr, catGroup, catGroupSort, compKind } from "@/lib/scoresFilters";
import HomeFilters from "./_components/HomeFilters";
import { getT } from "@/lib/scoresT";
import { getLocale } from "@/lib/i18n/getLocale";
import { searchRecapPeople } from "@/lib/scoresRecap";
import { RECAP_YEARS } from "@/lib/recapConfig";
import RecapBanner from "@/app/_components/RecapBanner";

export const dynamic = "force-dynamic";

export default async function ScoresHome({ searchParams }: { searchParams: { q?: string; season?: string; circuit?: string; recap?: string; d?: string | string[]; cg?: string | string[]; lv?: string | string[] } }) {
  if (!scoresConfigured) return <NotConfigured />;
  const t = getT();

  const q = (searchParams.q || "").trim();
  // Búsqueda desde el banner del Recap: solo personas con Recap y enlace directo a él.
  if (q && searchParams.recap) {
    const people = await searchRecapPeople(q);
    const year = RECAP_YEARS[0];
    const T = {
      es: { h: `Recap ${year} · “${q}”`, none: `No hay nadie con ese nombre con competiciones en ${year}.`, all: "Buscar en todos los resultados", n: "competiciones" },
      en: { h: `Recap ${year} · “${q}”`, none: `Nobody with that name has competitions in ${year}.`, all: "Search all results", n: "competitions" },
      it: { h: `Recap ${year} · “${q}”`, none: `Nessuno con questo nome ha competizioni in ${year}.`, all: "Cerca in tutti i risultati", n: "competizioni" },
    }[getLocale()];
    return (
      <div className="space-y-4">
        <h1 className="font-display text-2xl font-extrabold">{T.h}</h1>
        {people.length === 0 ? (
          <p className="text-ice-100/60 text-sm">{T.none}</p>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {people.map((p) => (
              <Link
                key={p.id}
                href={`/scores/p/${p.id}/recap?y=${year}`}
                className="rounded-xl border border-gold/30 bg-white/5 px-4 py-3 transition hover:border-gold/60"
              >
                <div className="font-semibold text-white">{p.name}</div>
                <div className="text-xs text-ice-100/50">
                  {p.country || "–"} · Recap {year}
                </div>
              </Link>
            ))}
          </div>
        )}
        <Link href={`/scores?q=${encodeURIComponent(q)}`} className="inline-block text-xs text-accent hover:underline">
          {T.all}
        </Link>
      </div>
    );
  }
  if (q) {
    const people = await searchPeople(q);
    return (
      <div className="space-y-4">
        <h1 className="font-display text-2xl font-extrabold">{t("skaters_q", { q })}</h1>
        {people.length === 0 ? (
          <p className="text-ice-100/60 text-sm">{t("no_results")}</p>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {people.map((p) => (
              <Link
                key={p.id}
                href={`/scores/p/${p.id}`}
                className="rounded-xl border border-white/10 bg-white/5 px-4 py-3 hover:border-white/30 transition"
              >
                <div className="font-semibold text-white">{p.name}</div>
                <div className="text-xs text-ice-100/50">
                  {p.country || "–"} · {p.n} {t.n("participation", p.n)}
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    );
  }

  const seasons = await getSeasons();
  const season = seasons.includes(searchParams.season || "") ? (searchParams.season as string) : seasons[0];
  const allComps: any[] = season ? await getCompetitionsBySeason(season) : [];
  const seasonEvents: { cid: string; d: string; c: string | null }[] = season ? await getSeasonEvents(season) : [];

  // Filtros de modalidad / categoría / nivel: una competición entra si alguna de sus pruebas cumple modalidad Y categoría.
  const INTL = new Set<string>(KIND_GROUPS[0].kinds);
  const levelOf = (name: string) => (INTL.has(compKind(name)) ? "int" : "nat");
  const evByComp = new Map<string, { d: string; cg: string }[]>();
  const catExample = new Map<string, string>();
  for (const e of seasonEvents) {
    const cg = e.c ? catGroup(e.c) : "NONE";
    if (e.c && !catExample.has(cg)) catExample.set(cg, e.c);
    evByComp.set(e.cid, [...(evByComp.get(e.cid) ?? []), { d: e.d, cg }]);
  }
  const selD = arr(searchParams.d);
  const selCg = arr(searchParams.cg);
  const selLv = arr(searchParams.lv).filter((v) => v === "int" || v === "nat");
  const comps = allComps.filter((c) => {
    if (selLv.length && !selLv.includes(levelOf(c.name))) return false;
    if (!selD.length && !selCg.length) return true;
    return (evByComp.get(c.id) ?? []).some((e) => (!selD.length || selD.includes(e.d)) && (!selCg.length || selCg.includes(e.cg)));
  });
  const discOpts = Array.from(new Set(seasonEvents.map((e) => e.d))).sort((a, b) => a.localeCompare(b)).map((d) => ({ id: d, label: d }));
  const catOpts = Array.from(catExample.keys()).sort(catGroupSort).map((id) => ({ id, label: ["senior", "junior", "youth", "cadet"].includes(id) ? t(`cg_${id}` as any) : categoryLabel(catExample.get(id)!, t.locale) }));
  const lvOpts = [{ id: "int", label: t("lv_int") }, { id: "nat", label: t("lv_nat") }];

  // Bloques de la portada: circuitos conocidos primero, el resto por orden alfabético, "Otras" al final.
  const ORDER = ["World Skate", "Europa", "España", "Italia"];
  const OTHER = "Otras";
  const circuitOf = (c: any): string => c.circuit || OTHER;
  const circuits = Array.from(new Set(comps.map(circuitOf))).sort((a, b) => {
    const ia = a === OTHER ? 999 : ORDER.indexOf(a) === -1 ? 500 : ORDER.indexOf(a);
    const ib = b === OTHER ? 999 : ORDER.indexOf(b) === -1 ? 500 : ORDER.indexOf(b);
    return ia - ib || a.localeCompare(b);
  });
  const circuitFilter = circuits.includes(searchParams.circuit || "") ? (searchParams.circuit as string) : "";
  const sections = circuits
    .filter((c) => !circuitFilter || c === circuitFilter)
    .map((c) => ({ circuit: c, comps: comps.filter((x) => circuitOf(x) === c) }));

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl font-extrabold sm:text-3xl tracking-tight text-white">{t("results")}</h1>
        <p className="text-sm text-ice-100/60 mt-1">
          {t("home_sub")}
        </p>
      </div>

      <RecapBanner />

      {seasons.length === 0 ? (
        <p className="text-ice-100/60 text-sm">{t("no_comps")}</p>
      ) : (
        <>
          <div className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">
            {seasons.map((s) => (
              <Link
                key={s}
                href={`/scores?${new URLSearchParams([["season", s], ...selD.map((v) => ["d", v]), ...selCg.map((v) => ["cg", v]), ...selLv.map((v) => ["lv", v])]).toString()}`}
                className={`shrink-0 rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                  s === season
                    ? "bg-indigo-600 border-indigo-500 text-white"
                    : "bg-white/5 border-white/10 text-ice-100/80 hover:border-white/30"
                }`}
              >
                {s}
              </Link>
            ))}
          </div>

          {circuits.length > 1 && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-ice-100/50">{t("circuit")}</span>
              {[{ id: "", label: t("all_m") }, ...circuits.map((c) => ({ id: c, label: circuitLabel(c, t.locale) }))].map((c) => (
                <Link
                  key={c.id || "all"}
                  href={`/scores?${new URLSearchParams([["season", season], ...(c.id ? [["circuit", c.id]] : []), ...selD.map((v) => ["d", v]), ...selCg.map((v) => ["cg", v]), ...selLv.map((v) => ["lv", v])]).toString()}`}
                  className={`rounded-lg border px-2.5 py-1 text-xs transition ${
                    c.id === circuitFilter
                      ? "border-accent bg-accent/15 text-white"
                      : "border-white/10 bg-white/5 text-ice-100/70 hover:border-white/30"
                  }`}
                >
                  {c.label}
                </Link>
              ))}
            </div>
          )}

          <HomeFilters
            season={season}
            circuit={circuitFilter}
            disciplines={discOpts}
            categories={catOpts}
            levels={lvOpts}
            selD={selD}
            selCg={selCg}
            selLv={selLv}
            labels={{ filters: t("hf_filters"), modality: t("hf_modality"), category: t("hf_category"), level: t("hf_level"), clear: t("hf_clear") }}
          />

          {(selD.length > 0 || selCg.length > 0 || selLv.length > 0) && (
            <p className="text-xs text-ice-100/60">{comps.length === 0 ? t("hf_none") : t("hf_count", { n: comps.length })}</p>
          )}

          {sections.map((sec) => (
            <div key={sec.circuit} className="overflow-hidden rounded-2xl border border-white/10">
              <div className="bg-white/10 px-4 py-2 text-xs font-bold uppercase tracking-wider text-ice-100/80">
                {circuitLabel(sec.circuit, t.locale)} · {season}
              </div>
              <div className="divide-y divide-white/5 bg-white/[0.03]">
                {sec.comps.map((c: any) => (
                  <Link
                    key={c.id}
                    href={`/scores/c/${c.id}`}
                    className="flex flex-col gap-0.5 px-3 py-2.5 transition hover:bg-white/5 sm:flex-row sm:flex-wrap sm:items-baseline sm:gap-x-4 sm:px-4 sm:py-3"
                  >
                    <span className="text-sm font-semibold leading-snug text-accent sm:text-base">{c.name}</span>
                    <span className="text-xs text-ice-100/50">{c.location || ""}</span>
                    <span className="whitespace-nowrap text-xs text-ice-100/60 sm:ml-auto">
                      {fmtDate(c.startDate)} · {c._count.events} {t.n("event", c._count.events)}
                    </span>
                  </Link>
                ))}
              </div>
            </div>
          ))}
        </>
      )}
    </div>
  );
}
