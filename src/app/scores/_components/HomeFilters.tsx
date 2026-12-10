"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";

// Filtros de la portada de Scores: modalidad, categoría y nivel (internacional / nacional).
// Cada clic actualiza la URL al instante (sin botón "Aplicar"); el servidor filtra las competiciones.

interface Opt {
  id: string;
  label: string;
}

export default function HomeFilters({
  season,
  circuit,
  disciplines,
  categories,
  levels,
  selD,
  selCg,
  selLv,
  labels,
}: {
  season: string;
  circuit: string;
  disciplines: Opt[];
  categories: Opt[];
  levels: Opt[];
  selD: string[];
  selCg: string[];
  selLv: string[];
  labels: { filters: string; modality: string; category: string; level: string; clear: string };
}) {
  const router = useRouter();
  const [pending, start] = useTransition();

  const go = (d: string[], cg: string[], lv: string[]) => {
    const q = new URLSearchParams();
    q.set("season", season);
    if (circuit) q.set("circuit", circuit);
    d.forEach((v) => q.append("d", v));
    cg.forEach((v) => q.append("cg", v));
    lv.forEach((v) => q.append("lv", v));
    start(() => router.push(`/scores?${q.toString()}`, { scroll: false }));
  };
  const flip = (a: string[], v: string) => (a.includes(v) ? a.filter((x) => x !== v) : [...a, v]);
  const active = selD.length + selCg.length + selLv.length;
  const any = active > 0;

  const Group = ({ title, opts, sel, onToggle }: { title: string; opts: Opt[]; sel: string[]; onToggle: (v: string) => void }) =>
    opts.length < 2 ? null : (
      <div className="flex flex-wrap items-center gap-2">
        <span className="w-full text-[11px] font-semibold uppercase tracking-wider text-ice-100/50 sm:w-24">{title}</span>
        {opts.map((o) => {
          const on = sel.includes(o.id);
          return (
            <button
              key={o.id}
              type="button"
              onClick={() => onToggle(o.id)}
              aria-pressed={on}
              className={
                "inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs transition " +
                (on ? "border-indigo-300 bg-indigo-500 font-semibold text-white shadow-sm shadow-indigo-500/30" : "border-white/15 text-ice-100/70 hover:border-white/40 hover:text-white")
              }
            >
              {on && <span aria-hidden>✓</span>}
              {o.label}
            </button>
          );
        })}
      </div>
    );

  return (
    <details open={any} className="group rounded-2xl border border-white/10 bg-white/[0.03]">
      <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-2.5 text-xs font-semibold text-ice-100/80 [&::-webkit-details-marker]:hidden">
        <span aria-hidden className="transition-transform group-open:rotate-90">▸</span>
        {labels.filters}
        {any && <span className="rounded-full bg-indigo-500 px-2 py-0.5 text-[10px] font-bold text-white">{active}</span>}
      </summary>
      <div className={`space-y-2.5 px-3 pb-3 transition-opacity ${pending ? "opacity-60" : ""}`}>
        <Group title={labels.modality} opts={disciplines} sel={selD} onToggle={(v) => go(flip(selD, v), selCg, selLv)} />
        <Group title={labels.category} opts={categories} sel={selCg} onToggle={(v) => go(selD, flip(selCg, v), selLv)} />
        <Group title={labels.level} opts={levels} sel={selLv} onToggle={(v) => go(selD, selCg, flip(selLv, v))} />
        {any && (
          <button type="button" onClick={() => go([], [], [])} className="text-xs text-accent hover:underline">
            {labels.clear}
          </button>
        )}
      </div>
    </details>
  );
}
