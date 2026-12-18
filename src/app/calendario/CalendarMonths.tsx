"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { intlLocale, type Locale } from "@/lib/i18n/config";
import type { CalendarMonthsText } from "@/lib/i18n/calendarMonthsText";
import type { CompetitionListItem } from "@/lib/competitionTypes";
import type { CompetitionDaysText } from "@/lib/i18n/competitionDaysText";
import type { DaysResponse } from "@/app/api/competitions/[id]/days/route";

// Vista por meses de /calendario. Recibe TODAS las competiciones (lista ligera, en caché en el servidor)
// y filtra aquí, en el navegador: cambiar de año o de filtro no llama al servidor ni a la base de datos.
// Las fechas de competición son días de calendario guardados a medianoche UTC, así que todo se formatea en UTC
// (si no, en algunas zonas horarias saldría un día antes).

interface Props {
  competitions: CompetitionListItem[];
  defaultYear: number;
  locale: Locale;
  text: CalendarMonthsText;
  daysText: CompetitionDaysText;
  circuits: { value: string; label: string }[];
  modalities: { value: string; label: string }[];
}

const DAY_MS = 24 * 60 * 60 * 1000;
const yearOf = (iso: string) => new Date(iso).getUTCFullYear();
const plural = (n: number, one: string, many: string) => (n === 1 ? one : many.replace("{n}", String(n)));

type DaysState = { status: "loading" } | { status: "error" } | { status: "ok"; data: DaysResponse };

export default function CalendarMonths({ competitions, defaultYear, locale, text, daysText, circuits, modalities }: Props) {
  const intl = intlLocale(locale);
  const [year, setYear] = useState(defaultYear);
  const [circuit, setCircuit] = useState("");
  const [mods, setMods] = useState<string[]>([]);
  // "Ahora" solo se conoce en el navegador; hasta entonces no se pinta el estado (evita desajustes de hidratación).
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => setNow(Date.now()), []);

  // Desglose por días de cada competición: se pide al servidor solo al desplegarla y se recuerda.
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [days, setDays] = useState<Record<string, DaysState>>({});
  function loadDays(id: string) {
    setDays((cur) => ({ ...cur, [id]: { status: "loading" } }));
    fetch(`/api/competitions/${id}/days`)
      .then((r) => (r.ok ? (r.json() as Promise<DaysResponse>) : Promise.reject(new Error(String(r.status)))))
      .then((data) => setDays((cur) => ({ ...cur, [id]: { status: "ok", data } })))
      .catch(() => setDays((cur) => ({ ...cur, [id]: { status: "error" } })));
  }
  function toggle(id: string) {
    const willOpen = !open[id];
    setOpen((cur) => ({ ...cur, [id]: willOpen }));
    if (willOpen && !days[id]) loadDays(id);
  }

  const years = useMemo(() => {
    const s = new Set<number>(competitions.map((c) => yearOf(c.startDate)));
    s.add(defaultYear);
    return Array.from(s).sort((a, b) => a - b);
  }, [competitions, defaultYear]);

  const modalityLabels = useMemo(() => Object.fromEntries(modalities.map((m) => [m.value, m.label])), [modalities]);
  const circuitLabelMap = useMemo(() => Object.fromEntries(circuits.map((c) => [c.value, c.label])), [circuits]);

  const filtered = useMemo(
    () =>
      competitions
        .filter(
          (c) =>
            yearOf(c.startDate) === year &&
            (!circuit || c.circuit === circuit) &&
            (mods.length === 0 || mods.some((m) => c.modalities.includes(m)))
        )
        .sort(
          (a, b) =>
            Number(a.dateStatus === "TBD") - Number(b.dateStatus === "TBD") ||
            a.startDate.localeCompare(b.startDate) ||
            a.name.localeCompare(b.name)
        ),
    [competitions, year, circuit, mods]
  );

  const groups = useMemo(() => {
    const out: { key: string; label: string; items: CompetitionListItem[] }[] = [];
    const monthFmt = new Intl.DateTimeFormat(intl, { month: "long", year: "numeric", timeZone: "UTC" });
    for (const c of filtered) {
      const tbd = c.dateStatus === "TBD";
      const key = tbd ? "tbd" : c.startDate.slice(0, 7);
      let g = out.find((x) => x.key === key);
      if (!g) {
        const raw = monthFmt.format(new Date(c.startDate));
        g = { key, label: tbd ? text.tbdSection : raw.charAt(0).toUpperCase() + raw.slice(1), items: [] };
        out.push(g);
      }
      g.items.push(c);
    }
    return out;
  }, [filtered, intl, text.tbdSection]);

  const dayFmt = useMemo(() => new Intl.DateTimeFormat(intl, { day: "numeric", timeZone: "UTC" }), [intl]);
  const dayMonthFmt = useMemo(() => new Intl.DateTimeFormat(intl, { day: "numeric", month: "short", timeZone: "UTC" }), [intl]);

  function range(c: CompetitionListItem): string {
    if (c.dateStatus === "TBD") return text.dateTbd;
    const s = new Date(c.startDate);
    const e = new Date(c.endDate);
    if (c.startDate.slice(0, 10) === c.endDate.slice(0, 10)) return dayMonthFmt.format(s);
    if (c.startDate.slice(0, 7) === c.endDate.slice(0, 7)) return `${dayFmt.format(s)}–${dayMonthFmt.format(e)}`;
    return `${dayMonthFmt.format(s)} – ${dayMonthFmt.format(e)}`;
  }

  function statusOf(c: CompetitionListItem): "upcoming" | "live" | "finished" | null {
    if (now === null || c.dateStatus === "TBD") return null;
    const start = new Date(c.startDate).getTime();
    const endExclusive = new Date(c.endDate).getTime() + DAY_MS;
    if (now < start) return "upcoming";
    if (now < endExclusive) return "live";
    return "finished";
  }

  const toggleMod = (m: string) => setMods((cur) => (cur.includes(m) ? cur.filter((x) => x !== m) : [...cur, m]));
  const hasFilters = circuit !== "" || mods.length > 0;
  const currentYear = now === null ? defaultYear : new Date(now).getUTCFullYear();

  const chip = (active: boolean) =>
    `rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
      active
        ? "border-gold/60 bg-gold/15 text-gold"
        : "border-white/15 bg-white/5 text-ice-100/70 hover:border-white/30 hover:text-white"
    }`;

  return (
    <div className="mt-6 space-y-5">
      {/* Año */}
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label={text.yearLabel}>
        <span className="text-xs text-ice-100/60">{text.yearLabel}:</span>
        {years.map((y) => (
          <button key={y} type="button" onClick={() => setYear(y)} aria-pressed={y === year} className={chip(y === year)}>
            {y === year ? "✓ " : ""}
            {y}
          </button>
        ))}
      </div>

      {/* Circuito */}
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label={text.circuitLabel}>
        <span className="text-xs text-ice-100/60">{text.circuitLabel}:</span>
        <button type="button" onClick={() => setCircuit("")} aria-pressed={circuit === ""} className={chip(circuit === "")}>
          {circuit === "" ? "✓ " : ""}
          {text.all}
        </button>
        {circuits.map((c) => (
          <button key={c.value} type="button" onClick={() => setCircuit(c.value)} aria-pressed={circuit === c.value} className={chip(circuit === c.value)}>
            {circuit === c.value ? "✓ " : ""}
            {c.label}
          </button>
        ))}
      </div>

      {/* Modalidad (se pueden marcar varias) */}
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label={text.modalityLabel}>
        <span className="text-xs text-ice-100/60">{text.modalityLabel}:</span>
        {modalities.map((m) => {
          const on = mods.includes(m.value);
          return (
            <button key={m.value} type="button" onClick={() => toggleMod(m.value)} aria-pressed={on} className={chip(on)}>
              {on ? "✓ " : ""}
              {m.label}
            </button>
          );
        })}
        {hasFilters && (
          <button
            type="button"
            onClick={() => {
              setCircuit("");
              setMods([]);
            }}
            className="text-xs text-ice-100/60 underline hover:text-white"
          >
            {text.clearFilters}
          </button>
        )}
      </div>

      {year >= currentYear && <p className="text-xs italic text-ice-100/50">{text.provisional}</p>}

      <p className="text-sm text-ice-100/70">{plural(filtered.length, text.competitionsOne, text.competitionsMany)}</p>

      {groups.length === 0 ? (
        <p className="rounded-xl border border-white/10 bg-white/5 px-4 py-6 text-sm text-ice-100/60">
          {hasFilters ? text.noResults : text.empty}
        </p>
      ) : (
        groups.map((g) => (
          <section key={g.key}>
            <h2 className="font-display text-lg font-semibold text-ice-100/90">{g.label}</h2>
            <ul className="mt-2 space-y-2">
              {g.items.map((c) => {
                const st = statusOf(c);
                const isOpen = !!open[c.id];
                const ds = days[c.id];
                const panelId = `dias-${c.id}`;
                return (
                  <li key={c.id} className="rounded-xl border border-white/10 bg-white/5">
                    {/* Cabecera: en móvil, la fecha va encima y el resto debajo; en pantallas anchas, en fila. */}
                    <div className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-start sm:gap-4">
                      <span className="font-display shrink-0 text-sm font-semibold text-gold sm:w-28 sm:pt-0.5">{range(c)}</span>
                      <div className="min-w-0 flex-1">
                        <Link href={`/competitions/${c.id}`} className="font-display break-words text-base font-semibold text-white hover:underline">
                          {c.name}
                        </Link>
                        <p className="text-sm text-ice-100/60">
                          {c.location ? `📍 ${c.location}` : ""}
                          {c.circuit ? `${c.location ? " · " : ""}${circuitLabelMap[c.circuit] ?? c.circuit}` : ""}
                          {c.eventCount > 0 ? ` · ${plural(c.eventCount, text.eventsOne, text.eventsMany)}` : ""}
                        </p>
                        {c.modalities.length > 0 && (
                          <p className="mt-0.5 text-xs text-ice-100/50">{c.modalities.map((m) => modalityLabels[m] ?? m).join(" · ")}</p>
                        )}
                        <div className="mt-2 flex flex-wrap items-center gap-2">
                          {c.dateStatus === "PROVISIONAL" && (
                            <span className="whitespace-nowrap rounded-full border border-gold/40 px-3 py-1 text-xs text-gold">{text.dateProvisional}</span>
                          )}
                          {st && (
                            <span className="whitespace-nowrap rounded-full border border-white/15 px-3 py-1 text-xs text-ice-100/80">
                              {st === "live" ? "● " : st === "finished" ? "✓ " : "○ "}
                              {text.status[st]}
                            </span>
                          )}
                          {c.eventCount > 0 ? (
                            <button
                              type="button"
                              onClick={() => toggle(c.id)}
                              aria-expanded={isOpen}
                              aria-controls={panelId}
                              className="min-h-[36px] rounded-lg border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-semibold text-ice-100/90 transition hover:bg-white/15"
                            >
                              {isOpen ? "▲ " : "▼ "}
                              {isOpen ? daysText.hideDays : daysText.showDays}
                            </button>
                          ) : (
                            <span className="text-xs italic text-ice-100/50">{daysText.scheduleTbc}</span>
                          )}
                        </div>
                      </div>
                    </div>

                    {isOpen && (
                      <div id={panelId} className="border-t border-white/10 px-4 py-3">
                        {(!ds || ds.status === "loading") && <p className="text-sm text-ice-100/60">{daysText.loading}</p>}
                        {ds?.status === "error" && (
                          <p className="text-sm text-ice-100/70">
                            {daysText.loadError}{" "}
                            <button type="button" onClick={() => loadDays(c.id)} className="underline hover:text-white">
                              {daysText.retry}
                            </button>
                          </p>
                        )}
                        {ds?.status === "ok" && (
                          <div className="space-y-4">
                            {ds.data.days.length === 0 && ds.data.unscheduled.length === 0 && (
                              <p className="text-sm text-ice-100/60">{daysText.noSchedule}</p>
                            )}
                            {ds.data.days.length > 0 && (
                              <p className="text-xs text-ice-100/50">{daysText.venueTimes.replace("{tz}", ds.data.timezone)}</p>
                            )}
                            {ds.data.days.map((d) => (
                              <div key={d.key}>
                                <h3 className="text-sm font-semibold text-ice-100/90">{d.label}</h3>
                                <ul className="mt-1.5 space-y-1.5">
                                  {d.items.map((it) => (
                                    <li key={it.key}>
                                      <Link
                                        href={`/competitions/${c.id}?event=${it.eventId}`}
                                        className="flex gap-3 rounded-lg border border-white/10 bg-white/5 px-3 py-2.5 transition hover:border-white/25 hover:bg-white/10"
                                      >
                                        <span className="font-display w-12 shrink-0 text-sm font-semibold text-gold">{it.time}</span>
                                        <span className="min-w-0 flex-1">
                                          <span className="block break-words text-sm font-semibold text-white">
                                            {it.name}
                                            {it.rowLabel && <span className="font-normal text-ice-100/60"> — {it.rowLabel}</span>}
                                          </span>
                                          {it.meta && <span className="block break-words text-xs text-ice-100/60">{it.meta}</span>}
                                          <span className="mt-1 block text-xs text-ice-100/70">
                                            {it.status === "FINISHED" || it.status === "RESULTS_IN" ? "✓ " : it.status === "LOCKED" ? "● " : "○ "}
                                            {it.statusLabel}
                                          </span>
                                        </span>
                                      </Link>
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            ))}
                            {ds.data.unscheduled.length > 0 && (
                              <div>
                                <h3 className="text-sm font-semibold text-ice-100/90">{daysText.unscheduled}</h3>
                                <ul className="mt-1.5 space-y-1.5">
                                  {ds.data.unscheduled.map((it) => (
                                    <li key={it.key}>
                                      <Link
                                        href={`/competitions/${c.id}?event=${it.eventId}`}
                                        className="block rounded-lg border border-white/10 bg-white/5 px-3 py-2.5 transition hover:border-white/25 hover:bg-white/10"
                                      >
                                        <span className="block break-words text-sm font-semibold text-white">{it.name}</span>
                                        {it.meta && <span className="block break-words text-xs text-ice-100/60">{it.meta}</span>}
                                      </Link>
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            )}
                            <Link href={`/competitions/${c.id}`} className="inline-block text-xs text-accent underline underline-offset-4 hover:text-accent/80">
                              {daysText.viewCompetition} →
                            </Link>
                          </div>
                        )}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        ))
      )}
    </div>
  );
}
