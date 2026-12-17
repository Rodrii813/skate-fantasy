import Link from "next/link";
import { intlLocale, type Locale } from "@/lib/i18n/config";
import { chooserText } from "@/lib/i18n/competitionDaysText";
import { circuitLabels } from "@/lib/i18n/calendarMonthsText";
import type { CompetitionListItem } from "@/lib/competitionTypes";

// Pantalla previa de Predicciones y Fantasy: primero se elige la TEMPORADA y luego la COMPETICIÓN
// (ninguna se abre sola). Es un componente de servidor: los enlaces son normales, sin JavaScript en el cliente.
// `basePath` es la página de destino (p. ej. "/fantasy"); se le añade ?competition=ID.
export default function SeasonCompetitionChooser({
  title,
  basePath,
  competitions,
  season,
  locale,
}: {
  title: string;
  basePath: string;
  competitions: CompetitionListItem[]; // solo las que tienen pruebas
  season?: string;
  locale: Locale;
}) {
  const t = chooserText[locale];
  const intl = intlLocale(locale);
  const now = Date.now();

  const seasons = Array.from(new Set(competitions.map((c) => c.season))).sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));
  // Temporada por defecto: la de la competición en curso o próxima; si no hay, la más reciente.
  const next = competitions.find((c) => new Date(c.endDate).getTime() + 24 * 3600 * 1000 > now);
  const activeSeason = season && seasons.includes(season) ? season : next?.season ?? seasons[0];
  const inSeason = competitions
    .filter((c) => c.season === activeSeason)
    .sort((a, b) => a.startDate.localeCompare(b.startDate));

  const dayFmt = new Intl.DateTimeFormat(intl, { day: "numeric", timeZone: "UTC" });
  const dayMonthFmt = new Intl.DateTimeFormat(intl, { day: "numeric", month: "short", timeZone: "UTC" });
  const range = (c: CompetitionListItem) => {
    const s = new Date(c.startDate);
    const e = new Date(c.endDate);
    if (c.startDate.slice(0, 10) === c.endDate.slice(0, 10)) return dayMonthFmt.format(s);
    if (c.startDate.slice(0, 7) === c.endDate.slice(0, 7)) return `${dayFmt.format(s)}–${dayMonthFmt.format(e)}`;
    return `${dayMonthFmt.format(s)} – ${dayMonthFmt.format(e)}`;
  };
  const statusOf = (c: CompetitionListItem) => {
    if (now < new Date(c.startDate).getTime()) return `○ ${t.upcoming}`;
    if (now < new Date(c.endDate).getTime() + 24 * 3600 * 1000) return `● ${t.live}`;
    return `✓ ${t.finished}`;
  };
  const eventsText = (n: number) => (n === 1 ? t.eventsOne : t.eventsMany.replace("{n}", String(n)));

  const chip = (active: boolean) =>
    `min-h-[40px] inline-flex items-center rounded-xl border px-4 py-2 text-sm font-bold transition ${
      active
        ? "bg-indigo-600 border-indigo-500 text-white shadow-md shadow-indigo-900/20"
        : "bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700"
    }`;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-4 sm:p-6 md:p-10">
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="border-b border-slate-800 pb-5">
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white">{title}</h1>
          <p className="mt-1 text-sm text-slate-400">{t.heading}</p>
        </div>

        {seasons.length === 0 ? (
          <p className="rounded-2xl border border-slate-800 bg-slate-900/60 p-8 text-center text-slate-400">{t.noCompetitions}</p>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2" role="group" aria-label={t.seasonLabel}>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{t.seasonLabel}</span>
              {seasons.map((s) => (
                <Link
                  key={s}
                  href={`${basePath}?season=${encodeURIComponent(s)}`}
                  aria-current={s === activeSeason ? "true" : undefined}
                  className={chip(s === activeSeason)}
                >
                  {s === activeSeason ? "✓ " : ""}
                  {s}
                </Link>
              ))}
            </div>

            <ul className="space-y-3">
              {inSeason.map((c) => (
                <li key={c.id}>
                  <Link
                    href={`${basePath}?competition=${c.id}`}
                    className="block rounded-2xl border border-slate-800 bg-slate-900/60 p-4 transition hover:border-indigo-500/60 hover:bg-slate-900 sm:p-5"
                  >
                    <div className="flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
                      <div className="min-w-0">
                        <p className="break-words text-base font-bold text-white sm:text-lg">{c.name}</p>
                        <p className="text-sm text-slate-400">
                          {range(c)}
                          {c.location ? ` · 📍 ${c.location}` : ""}
                          {c.circuit ? ` · ${circuitLabels[locale][c.circuit] ?? c.circuit}` : ""}
                        </p>
                      </div>
                      <span className="shrink-0 whitespace-nowrap text-xs text-slate-300">
                        {statusOf(c)} · {eventsText(c.eventCount)}
                      </span>
                    </div>
                  </Link>
                </li>
              ))}
              {inSeason.length === 0 && <li className="text-sm text-slate-400">{t.noCompetitions}</li>}
            </ul>

            <Link href="/calendario" className="inline-block text-sm text-indigo-300 underline underline-offset-4 hover:text-indigo-200">
              {t.seeCalendar} →
            </Link>
          </>
        )}
      </div>
    </div>
  );
}
