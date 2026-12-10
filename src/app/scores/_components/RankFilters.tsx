"use client";

import Link from "next/link";
import { useMemo, useState, type ReactNode } from "react";
import type { Locale } from "@/lib/i18n/config";
import { categoryLabel, circuitLabel, makeT } from "@/lib/scoresI18n";
import { KIND_GROUPS, catGroup, catGroupSort, compKind } from "@/lib/scoresFilters";

// Filtros compartidos por Rankings y Récords. Las opciones se ajustan entre sí: si eliges 2022 o "Europeo",
// no salen categorías, modalidades ni competiciones que no existan en esa combinación.
// Los controles propios de cada página (qué ordenar, nº de filas…) entran como `children`.

export interface RankFiltersProps {
  action: string;
  locale: Locale;
  summary: string;
  comps: { id: string; n: string; s: string; c: string }[];
  facets: number[][]; // [compIdx, discIdx, gender(0 MEN,1 LADIES,2 ninguno), catIdx(-1 ninguna)]
  disciplines: string[];
  categories: string[];
  seasons: string[];
  circuits: string[];
  hasNoGender: boolean;
  hasNoCategory: boolean;
  init: { d: string[]; g: string[]; cg: string[]; kd: string[]; k: string[]; from: string; to: string; cid: string; p: string; q: string; b: string };
  children?: ReactNode;
}

type Tuple = { cid: string; season: string; circuit: string; kind: string; d: string; g: string; cg: string };
type Skip = "d" | "g" | "cg" | "kd" | "k" | "cid" | null;

function Pill({ name, value, checked, onChange, children }: { name: string; value: string; checked: boolean; onChange: () => void; children: ReactNode }) {
  // El estado se pinta con la propia casilla (checked), sin depender de selectores `peer`: así se ve siempre qué está marcado.
  return (
    <label className="cursor-pointer select-none">
      <input type="checkbox" name={name} value={value} checked={checked} onChange={onChange} className="sr-only" />
      <span
        className={
          "inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs transition " +
          (checked
            ? "border-indigo-300 bg-indigo-500 font-semibold text-white shadow-sm shadow-indigo-500/30"
            : "border-white/15 bg-transparent text-ice-100/70 hover:border-white/40 hover:text-white")
        }
      >
        {checked && <span aria-hidden>✓</span>}
        {children}
      </span>
    </label>
  );
}

export default function RankFilters(props: RankFiltersProps) {
  const { init, comps, disciplines, categories } = props;
  const t = makeT(props.locale);
  const [d, setD] = useState(init.d);
  const [g, setG] = useState(init.g);
  const [cg, setCg] = useState(init.cg);
  const [kd, setKd] = useState(init.kd);
  const [k, setK] = useState(init.k);
  const [from, setFrom] = useState(init.from);
  const [to, setTo] = useState(init.to);
  const [cid, setCid] = useState(init.cid);

  const flip = (arr: string[], set: (v: string[]) => void, v: string) => set(arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);
  const lo = from <= to ? from : to;
  const hi = from <= to ? to : from;

  const tuples = useMemo<Tuple[]>(
    () =>
      props.facets.map(([ci, di, gi, cat]) => {
        const c = comps[ci];
        return { cid: c.id, season: c.s, circuit: c.c, kind: compKind(c.n), d: disciplines[di], g: gi === 0 ? "MEN" : gi === 1 ? "LADIES" : "NONE", cg: cat < 0 ? "NONE" : catGroup(categories[cat]) };
      }),
    [props.facets, comps, disciplines, categories],
  );

  const ok = (x: Tuple, skip: Skip) =>
    x.season >= lo && x.season <= hi &&
    (skip === "cid" || !cid || x.cid === cid) &&
    (skip === "kd" || !kd.length || kd.includes(x.kind)) &&
    (skip === "k" || !k.length || k.includes(x.circuit)) &&
    (skip === "d" || !d.length || d.includes(x.d)) &&
    (skip === "g" || !g.length || g.includes(x.g)) &&
    (skip === "cg" || !cg.length || cg.includes(x.cg));
  const avail = (field: "d" | "g" | "cg" | "kind" | "circuit" | "cid", skip: Skip) => {
    const set = new Set<string>();
    for (const x of tuples) if (ok(x, skip)) set.add(x[field]);
    return set;
  };
  const aD = avail("d", "d"), aG = avail("g", "g"), aCg = avail("cg", "cg"), aKind = avail("kind", "kd"), aCirc = avail("circuit", "k"), aComp = avail("cid", "cid");
  const show = (set: Set<string>, sel: string[], v: string) => set.has(v) || sel.includes(v); // lo elegido siempre se ve, para poder quitarlo

  // Categorías agrupadas por nivel (Senior y Seniores son lo mismo)
  const catGroups = useMemo(() => {
    const m = new Map<string, string>(); // id de grupo -> categoría de ejemplo (para la etiqueta)
    for (const c of categories) if (!m.has(catGroup(c))) m.set(catGroup(c), c);
    return Array.from(m.keys()).sort(catGroupSort).map((id) => ({ id, label: ["senior", "junior", "youth", "cadet"].includes(id) ? t(`cg_${id}` as any) : categoryLabel(m.get(id)!, props.locale) }));
  }, [categories, props.locale]); // eslint-disable-line react-hooks/exhaustive-deps

  const genderOpts = [{ id: "MEN", label: t("g_men") }, { id: "LADIES", label: t("g_ladies") }, ...(props.hasNoGender ? [{ id: "NONE", label: t("g_none") }] : [])];
  const compOptions = comps
    .filter((c) => aComp.has(c.id) || c.id === cid)
    .sort((a, b) => b.s.localeCompare(a.s) || a.n.localeCompare(b.n));
  const bySeason = new Map<string, typeof compOptions>();
  for (const c of compOptions) bySeason.set(c.s, [...(bySeason.get(c.s) ?? []), c]);

  const lbl = "mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-ice-100/50";
  const sel = "max-w-full rounded-lg border border-white/15 bg-[#161b2e] px-2.5 py-1.5 text-sm text-white [color-scheme:dark]";
  const inp = "rounded-lg border border-white/15 bg-[#161b2e] px-2.5 py-1.5 text-sm text-white placeholder:text-ice-100/30 [color-scheme:dark]";
  const opt = "bg-[#161b2e] text-white";
  const pills = "flex flex-wrap gap-1.5";
  const worldsVisible = show(aKind, kd, "worlds");

  return (
    <details className="group rounded-2xl border border-white/10 bg-white/[0.03]">
      <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 text-sm">
        <span className="font-bold text-white">{t("filters")}</span>
        <span className="text-xs text-ice-100/60">{props.summary}</span>
        <span className="ml-auto text-xs text-accent group-open:hidden">{t("show")}</span>
        <span className="ml-auto hidden text-xs text-accent group-open:inline">{t("hide")}</span>
      </summary>

      <form method="get" action={props.action} className="space-y-5 border-t border-white/10 p-4">
        {/* 1) Qué patinadores: modalidad, género, categoría */}
        <div className="grid gap-5 md:grid-cols-3">
          <div>
            <div className={lbl}>{t("modality")}</div>
            <div className={pills}>
              {disciplines.filter((x) => show(aD, d, x)).map((x) => (
                <Pill key={x} name="d" value={x} checked={d.includes(x)} onChange={() => flip(d, setD, x)}>{x}</Pill>
              ))}
            </div>
          </div>
          <div>
            <div className={lbl}>{t("gender")}</div>
            <div className={pills}>
              {genderOpts.filter((x) => show(aG, g, x.id)).map((x) => (
                <Pill key={x.id} name="g" value={x.id} checked={g.includes(x.id)} onChange={() => flip(g, setG, x.id)}>{x.label}</Pill>
              ))}
            </div>
          </div>
          <div>
            <div className={lbl}>{t("category")}</div>
            <div className={pills}>
              {[...catGroups, ...(props.hasNoCategory ? [{ id: "NONE", label: t("no_category") }] : [])]
                .filter((x) => show(aCg, cg, x.id))
                .map((x) => (
                  <Pill key={x.id} name="cg" value={x.id} checked={cg.includes(x.id)} onChange={() => flip(cg, setCg, x.id)}>{x.label}</Pill>
                ))}
            </div>
          </div>
        </div>

        {/* 2) Cuándo y dónde: temporada, tipo de competición, competición concreta */}
        <div className="grid gap-5 md:grid-cols-[auto_1fr]">
          <div>
            <div className={lbl}>{t("seasons")}</div>
            <div className="flex items-center gap-2 text-sm">
              <select name="from" value={from} onChange={(e) => setFrom(e.target.value)} className={sel}>
                {props.seasons.map((s) => <option key={s} value={s} className={opt}>{s}</option>)}
              </select>
              <span className="text-ice-100/50">{t("to")}</span>
              <select name="to" value={to} onChange={(e) => setTo(e.target.value)} className={sel}>
                {props.seasons.map((s) => <option key={s} value={s} className={opt}>{s}</option>)}
              </select>
            </div>
          </div>
          <div>
            <div className={lbl}>{t("flt_event_type")}</div>
            <div className="space-y-2">
              {KIND_GROUPS.map((grp) => {
                const kinds = grp.kinds.filter((x) => show(aKind, kd, x));
                if (!kinds.length) return null;
                return (
                  <div key={grp.id} className="flex flex-wrap items-center gap-1.5">
                    <span className="w-full text-[11px] text-ice-100/40 sm:w-24 sm:shrink-0">{t(`flt_${grp.id}` as any)}</span>
                    {kinds.map((x) => (
                      <Pill key={x} name="kd" value={x} checked={kd.includes(x)} onChange={() => flip(kd, setKd, x)}>{t(`kind_${x}` as any)}</Pill>
                    ))}
                  </div>
                );
              })}
            </div>
            {worldsVisible && <p className="mt-2 text-[11px] text-ice-100/40">{t("flt_worlds_hint")}</p>}
          </div>
        </div>

        <div>
          <div className={lbl}>{t("flt_competition")}</div>
          <select name="cid" value={cid} onChange={(e) => setCid(e.target.value)} className={sel + " w-full md:w-auto md:min-w-[22rem]"}>
            <option value="" className={opt}>{t("flt_any_comp")}</option>
            {Array.from(bySeason).map(([season, list]) => (
              <optgroup key={season} label={season} className={opt}>
                {list.map((c) => <option key={c.id} value={c.id} className={opt}>{c.n}</option>)}
              </optgroup>
            ))}
          </select>
        </div>

        {/* 3) Controles propios de la página (qué ordenar, cuántos mostrar…) */}
        {props.children}

        {/* 4) Filtros finos, plegados */}
        <details className="rounded-xl border border-white/10">
          <summary className="cursor-pointer list-none px-3 py-2 text-xs font-semibold text-ice-100/70">{t("flt_more")} ▾</summary>
          <div className="space-y-4 border-t border-white/10 p-3">
            {props.circuits.filter((x) => show(aCirc, k, x)).length > 0 && (
              <div>
                <div className={lbl}>{t("flt_country_circuit")}</div>
                <div className={pills}>
                  {props.circuits.filter((x) => show(aCirc, k, x)).map((x) => (
                    <Pill key={x} name="k" value={x} checked={k.includes(x)} onChange={() => flip(k, setK, x)}>{circuitLabel(x, props.locale)}</Pill>
                  ))}
                </div>
              </div>
            )}
            <div className="grid gap-4 md:grid-cols-3">
              <div>
                <div className={lbl}>{t("country_codes")}</div>
                <input name="p" defaultValue={init.p} placeholder="ESP, ITA, FRA" className={inp + " w-full"} />
              </div>
              <div>
                <div className={lbl}>{t("comp_contains")}</div>
                <input name="q" defaultValue={init.q} placeholder="Cup of Europe" className={inp + " w-full"} />
              </div>
              <div>
                <div className={lbl}>{t("skater_contains")}</div>
                <input name="b" defaultValue={init.b} placeholder={t("name_ph")} className={inp + " w-full"} />
              </div>
            </div>
          </div>
        </details>

        <div className="flex flex-wrap items-center gap-4">
          <button type="submit" className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-bold text-white transition hover:bg-indigo-500">{t("apply")}</button>
          <Link href={props.action} className="text-xs text-ice-100/50 hover:underline">{t("reset")}</Link>
        </div>
      </form>
    </details>
  );
}
