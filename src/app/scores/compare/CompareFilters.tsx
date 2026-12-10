"use client";
// Filtros del comparador, uno por patinador. Están relacionados entre sí: las opciones de cada desplegable
// salen solo de las participaciones que encajan con lo ya elegido en los otros dos (año ↔ categoría ↔ competición),
// y si al cambiar uno otro deja de ser válido, se vacía.
import Link from "next/link";
import { useState } from "react";

export interface Facet {
  y: string;
  c: string;
  k: string;
  kn: string;
}
export interface FilterSide {
  key: "a" | "b";
  name: string;
  facets: Facet[];
  value: { y: string; c: string; k: string };
  names: [string, string, string]; // nombres de los campos del formulario (año, categoría, competición)
}
export interface FilterLabels {
  filters: string;
  year: string;
  category: string;
  competition: string;
  any: string;
  apply: string;
  clear: string;
}

type Sel = { y: string; c: string; k: string };
type Field = "y" | "c" | "k";

// Valores posibles de un campo según lo elegido en los otros dos.
function optionsFor(facets: Facet[], sel: Sel, field: Field) {
  const rows = facets.filter((f) => (field === "y" || !sel.y || f.y === sel.y) && (field === "c" || !sel.c || f.c === sel.c) && (field === "k" || !sel.k || f.k === sel.k));
  const m = new Map<string, string>();
  for (const f of rows) m.set(f[field], field === "k" ? f.kn : f[field]);
  return [...m.entries()].filter(([v]) => v !== "");
}

const SEL = "w-full min-w-0 rounded-lg border border-white/15 bg-[#161b2e] px-2.5 py-2 text-sm text-white [color-scheme:dark]";
const OPT = "bg-[#161b2e] text-white";

function Side({ side, labels, catLabels }: { side: FilterSide; labels: FilterLabels; catLabels: Record<string, string> }) {
  const [sel, setSel] = useState<Sel>(side.value);

  const change = (field: Field, v: string) => {
    let next: Sel = { ...sel, [field]: v };
    // Lo que ya no encaja con la nueva elección se vacía.
    for (const f of ["y", "c", "k"] as Field[]) {
      if (f === field || !next[f]) continue;
      if (!optionsFor(side.facets, next, f).some(([val]) => val === next[f])) next = { ...next, [f]: "" };
    }
    setSel(next);
  };

  const years = optionsFor(side.facets, sel, "y").sort((a, b) => b[0].localeCompare(a[0], undefined, { numeric: true }));
  const cats = optionsFor(side.facets, sel, "c").sort((a, b) => (catLabels[a[0]] ?? a[0]).localeCompare(catLabels[b[0]] ?? b[0]));
  const comps = optionsFor(side.facets, sel, "k").sort((a, b) => a[1].localeCompare(b[1]));

  const field = (f: Field, label: string, name: string, opts: [string, string][], show: (v: string, text: string) => string) => (
    <label className="block min-w-0">
      <span className="mb-1 block text-[11px] text-ice-100/50">{label}</span>
      <select name={name} value={sel[f]} onChange={(e) => change(f, e.target.value)} className={SEL}>
        <option value="" className={OPT}>{labels.any}</option>
        {opts.map(([v, text]) => (
          <option key={v} value={v} className={OPT}>{show(v, text)}</option>
        ))}
      </select>
    </label>
  );

  return (
    <div className="min-w-0 space-y-2">
      <div className="truncate text-xs font-semibold text-white">{side.key.toUpperCase()} · {side.name}</div>
      {field("y", labels.year, side.names[0], years, (v) => v)}
      {field("c", labels.category, side.names[1], cats, (v) => catLabels[v] ?? v)}
      {field("k", labels.competition, side.names[2], comps, (_v, text) => text)}
    </div>
  );
}

export default function CompareFilters({
  hidden,
  sides,
  labels,
  catLabels,
  active,
  summary,
  clearHref,
}: {
  hidden: Record<string, string>;
  sides: FilterSide[];
  labels: FilterLabels;
  catLabels: Record<string, string>;
  active: number;
  summary: string;
  clearHref: string;
}) {
  return (
    <details className="group rounded-xl border border-white/10 bg-white/5">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-3 py-2.5 text-xs">
        <span className="font-semibold uppercase tracking-wider text-ice-100/60">
          {labels.filters}
          {active > 0 && <span className="ml-2 rounded-md bg-indigo-600/30 px-1.5 py-0.5 text-[10px] text-indigo-200">{active}</span>}
        </span>
        <span className="min-w-0 flex-1 truncate text-right text-ice-100/50">{summary}</span>
        <span className="shrink-0 text-ice-100/50 transition group-open:rotate-180">▾</span>
      </summary>
      <form action="/scores/compare" className="space-y-4 border-t border-white/10 px-3 py-3">
        {Object.entries(hidden).map(([k, v]) => (
          <input key={k} type="hidden" name={k} value={v} />
        ))}
        <div className="grid gap-4 sm:grid-cols-2">
          {sides.map((s) => (
            <Side key={s.key} side={s} labels={labels} catLabels={catLabels} />
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button className="rounded-lg border border-indigo-500 bg-indigo-600/20 px-4 py-2 text-xs font-semibold text-indigo-200 hover:bg-indigo-600/30">{labels.apply}</button>
          {active > 0 && (
            <Link href={clearHref} className="text-xs text-accent hover:underline">
              {labels.clear}
            </Link>
          )}
        </div>
      </form>
    </details>
  );
}
