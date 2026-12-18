"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { intlLocale, type Locale } from "@/lib/i18n/config";
import type { CalendarMonthsText } from "@/lib/i18n/calendarMonthsText";
import type { CompetitionListItem } from "@/lib/competitionTypes";

// Catálogo de competiciones (/competitions): una tarjeta por competición, SIN cargar sus pruebas.
// Las pruebas, Predicción, Fantasy y resultados están en la ficha de cada competición (/competitions/[id]).
// Recibe la lista ligera en caché del servidor y filtra en el navegador (sin consultas por cada filtro).
// Fechas de competición = días de calendario a medianoche UTC; se formatean en UTC.

interface Props {
  competitions: CompetitionListItem[];
  defaultYear: number;
  locale: Locale;
  text: CalendarMonthsText;
  circuits: { value: string; label: string }[];
  modalities: { value: string; label: string }[];
  // Etiquetas de los botones de acceso directo (ya traducidas en el servidor).
  actions: { hub: string; calendar: string; prediction: string; fantasy: string };
}

type Status = "upcoming" | "live" | "finished";
const DAY_MS = 24 * 60 * 60 * 1000;
const yearOf = (iso: string) => new Date(iso).getUTCFullYear();
const plural = (n: number, one: string, many: string) => (n === 1 ? one : many.replace("{n}", String(n)));
const normalize = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

export default function CompetitionsCatalog({ competitions, defaultYear, locale, text, circuits, modalities, actions }: Props) {
  const intl = intlLocale(locale);
  const [query, setQuery] = useState("");
  const [year, setYear] = useState(defaultYear);
  const [status, setStatus] = useState<Status | "">("");
  const [circuit, setCircuit] = useState("");
  const [mods, setMods] = useState<string[]>([]);
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => setNow(Date.now()), []);

  const years = useMemo(() => {
    const s = new Set<number>(competitions.map((c) => yearOf(c.startDate)));
    s.add(defaultYear);
    return Array.from(s).sort((a, b) => a - b);
  }, [competitions, defaultYear]);

  const modalityLabels = useMemo(() => Object.fromEntries(modalities.map((m) => [m.value, m.label])), [modalities]);
  const circuitLabelMap = useMemo(() => Object.fromEntries(circuits.map((c) => [c.value, c.label])), [circuits]);

  function statusOf(c: CompetitionListItem): Status | null {
    if (now === null || c.dateStatus === "TBD") return null;
    const start = new Date(c.startDate).getTime();
    const endExclusive = new Date(c.endDate).getTime() + DAY_MS;
    if (now < start) return "upcoming";
    if (now < endExclusive) return "live";
    return "finished";
  }

  const filtered = useMemo(() => {
    const q = normalize(query.trim());
    return competitions
      .filter((c) => {
        if (yearOf(c.startDate) !== year) return false;
        if (circuit && c.circuit !== circuit) return false;
        if (mods.length > 0 && !mods.some((m) => c.modalities.includes(m))) return false;
        if (status && statusOf(c) !== status) return false;
        if (q && !normalize(c.name).includes(q) && !normalize(c.location || "").includes(q)) return false;
        return true;
      })
      .sort(
        (a, b) =>
          Number(a.dateStatus === "TBD") - Number(b.dateStatus === "TBD") ||
          a.startDate.localeCompare(b.startDate) ||
          a.name.localeCompare(b.name)
      );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [competitions, year, circuit, mods, status, query, now]);

  const monthFmt = useMemo(() => new Intl.DateTimeFormat(intl, { month: "short", timeZone: "UTC" }), [intl]);
  const dayNumFmt = useMemo(() => new Intl.DateTimeFormat(intl, { day: "numeric", timeZone: "UTC" }), [intl]);
  const dayMonthFmt = useMemo(() => new Intl.DateTimeFormat(intl, { day: "numeric", month: "short", timeZone: "UTC" }), [intl]);
  const fullFmt = useMemo(() => new Intl.DateTimeFormat(intl, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }), [intl]);

  function range(c: CompetitionListItem): string {
    if (c.dateStatus === "TBD") return text.dateTbd;
    const s = new Date(c.startDate);
    const e = new Date(c.endDate);
    if (c.startDate.slice(0, 10) === c.endDate.slice(0, 10)) return fullFmt.format(s);
    if (c.startDate.slice(0, 7) === c.endDate.slice(0, 7)) return `${dayNumFmt.format(s)} – ${fullFmt.format(e)}`;
    return `${dayMonthFmt.format(s)} – ${fullFmt.format(e)}`;
  }

  const toggleMod = (m: string) => setMods((cur) => (cur.includes(m) ? cur.filter((x) => x !== m) : [...cur, m]));
  const hasFilters = circuit !== "" || mods.length > 0 || status !== "" || query !== "";

  const chip = (active: boolean) =>
    `rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
      active
        ? "border-gold/60 bg-gold/15 text-gold"
        : "border-white/15 bg-white/5 text-ice-100/70 hover:border-white/30 hover:text-white"
    }`;

  const statusOptions: { value: Status | ""; label: string }[] = [
    { value: "", label: text.all },
    { value: "upcoming", label: text.status.upcoming },
    { value: "live", label: text.status.live },
    { value: "finished", label: text.status.finished },
  ];

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={text.searchPlaceholder}
          className="w-full rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-sm text-ice-50 placeholder:text-ice-100/40 focus:border-gold focus:outline-none"
        />

        <div className="flex flex-wrap items-center gap-2" role="group" aria-label={text.yearLabel}>
          <span className="text-xs text-ice-100/60">{text.yearLabel}:</span>
          {years.map((y) => (
            <button key={y} type="button" onClick={() => setYear(y)} aria-pressed={y === year} className={chip(y === year)}>
              {y === year ? "✓ " : ""}
              {y}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2" role="group" aria-label={text.statusFilterLabel}>
          <span className="text-xs text-ice-100/60">{text.statusFilterLabel}:</span>
          {statusOptions.map((o) => (
            <button key={o.value || "all"} type="button" onClick={() => setStatus(o.value)} aria-pressed={status === o.value} className={chip(status === o.value)}>
              {status === o.value ? "✓ " : ""}
              {o.label}
            </button>
          ))}
        </div>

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
                setQuery("");
                setStatus("");
                setCircuit("");
                setMods([]);
              }}
              className="text-xs text-ice-100/60 underline hover:text-white"
            >
              {text.clearFilters}
            </button>
          )}
        </div>
      </div>

      <p className="text-sm text-ice-100/70">{plural(filtered.length, text.competitionsOne, text.competitionsMany)}</p>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-white/10 bg-white/5 p-10 text-center">
          <p className="text-base text-ice-100/60">{hasFilters ? text.noResults : text.empty}</p>
        </div>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {filtered.map((c) => {
            const st = statusOf(c);
            return (
              <li key={c.id} className="flex flex-col justify-between gap-4 rounded-2xl border border-white/10 bg-white/5 p-5 shadow-lg shadow-black/40">
                <div className="flex items-start gap-4">
                  <div className="shrink-0 rounded-xl border border-gold/30 bg-gold/10 px-3 py-2 text-center">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-gold">{c.dateStatus === "TBD" ? "—" : monthFmt.format(new Date(c.startDate))}</p>
                    <p className="mt-0.5 text-xl font-black leading-none text-white">{c.dateStatus === "TBD" ? "?" : dayNumFmt.format(new Date(c.startDate))}</p>
                  </div>
                  <div className="min-w-0">
                    <h2 className="font-display text-xl font-bold tracking-tight text-white">{c.name}</h2>
                    <p className="mt-1 text-sm font-semibold text-gold">📅 {range(c)}</p>
                    {c.dateStatus === "PROVISIONAL" && <p className="mt-0.5 text-xs text-gold/90">{text.dateProvisional}</p>}
                    {c.location && <p className="mt-1 text-xs text-ice-100/60">📍 {c.location}</p>}
                    <p className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                      {c.circuit && (
                        <span className="rounded border border-accent/30 bg-accent/10 px-2 py-0.5 font-medium text-accent">
                          {circuitLabelMap[c.circuit] ?? c.circuit}
                        </span>
                      )}
                      {st && (
                        <span className="rounded-full border border-white/15 px-2.5 py-0.5 text-ice-100/80">
                          {st === "live" ? "● " : st === "finished" ? "✓ " : "○ "}
                          {text.status[st]}
                        </span>
                      )}
                      {c.eventCount > 0 && <span className="text-ice-100/50">{plural(c.eventCount, text.eventsOne, text.eventsMany)}</span>}
                    </p>
                    {c.modalities.length > 0 && (
                      <p className="mt-1.5 text-xs text-ice-100/50">{c.modalities.map((m) => modalityLabels[m] ?? m).join(" · ")}</p>
                    )}
                  </div>
                </div>
                {/* Accesos directos: solo si la competición tiene pruebas. Predicción solo si hay patinadores inscritos,
                    y Fantasy solo si hay Fantasy montado (slots generados). Sin pruebas, solo la web oficial. */}
                <div className="flex flex-wrap items-center gap-2">
                  {c.eventCount > 0 && (
                    <>
                      <Link
                        href={`/competitions/${c.id}`}
                        className="rounded-lg border border-white/15 bg-white/10 min-h-[40px] inline-flex items-center px-3.5 py-2 text-xs font-semibold text-ice-100/90 transition hover:bg-white/15"
                      >
                        {actions.hub}
                      </Link>
                      <Link
                        href={`/competitions/${c.id}?cal=1`}
                        className="rounded-lg border border-white/15 bg-white/10 min-h-[40px] inline-flex items-center px-3.5 py-2 text-xs font-semibold text-ice-100/90 transition hover:bg-white/15"
                      >
                        {actions.calendar}
                      </Link>
                    </>
                  )}
                  {c.predictionEvents > 0 && (
                    <Link
                      href={`/predictions?competition=${c.id}`}
                      className="rounded-lg bg-accent min-h-[40px] inline-flex items-center px-3.5 py-2 text-xs font-semibold text-rink shadow-sm transition hover:bg-accent/90"
                    >
                      {actions.prediction}
                    </Link>
                  )}
                  {c.fantasyEvents > 0 && (
                    <Link
                      href={`/fantasy?competition=${c.id}`}
                      className="rounded-lg bg-gold min-h-[40px] inline-flex items-center px-3.5 py-2 text-xs font-semibold text-rink shadow-sm transition hover:bg-gold/90"
                    >
                      {actions.fantasy}
                    </Link>
                  )}
                  {c.website && (
                    <a href={c.website} target="_blank" rel="noopener noreferrer" className="text-xs text-accent underline underline-offset-4 hover:text-accent/80">
                      {text.website}
                    </a>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
