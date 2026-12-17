import Link from "next/link";
import { SEASON_WORD } from "@/lib/i18n/config";
import { getLocale } from "@/lib/i18n/getLocale";
import { getDictionary } from "@/lib/i18n/dictionary";
import { calendarMonthsText, circuitLabels } from "@/lib/i18n/calendarMonthsText";
import { CIRCUITS, MODALITIES } from "@/lib/competitionMeta";
import { getCompetitionList } from "@/lib/competitionsCache";
import CompetitionsCatalog from "./CompetitionsCatalog";

// dynamic porque el idioma sale de una cookie; los datos de competiciones vienen de la caché (no tocan Neon).
export const dynamic = "force-dynamic";

export async function generateMetadata() {
  const t = getDictionary(getLocale()).meta.competitions;
  return { title: t.title, description: t.description };
}

export default async function CompetitionsPage() {
  const locale = getLocale();
  const t = getDictionary(locale).competitionsHub;
  const text = calendarMonthsText[locale];
  const competitions = await getCompetitionList();

  // Año por defecto y rótulo de temporada: los de la próxima competición (o la en curso); si no queda ninguna, la última.
  const now = Date.now();
  const next = competitions.find((c) => new Date(c.endDate).getTime() + 24 * 3600 * 1000 > now);
  const ref = next ?? competitions[competitions.length - 1];
  const defaultYear = ref ? new Date(ref.startDate).getUTCFullYear() : new Date(now).getUTCFullYear();
  const seasonBadge = ref ? `${SEASON_WORD[locale]} ${ref.season}` : t.season;

  return (
    <div className="min-h-screen p-6 text-ice-50 md:p-10">
      <div className="mx-auto max-w-6xl space-y-8">
        <div className="flex flex-col items-start justify-between gap-4 border-b border-white/10 pb-6 md:flex-row md:items-center">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xl">🏆</span>
              <h1 className="font-display text-3xl font-extrabold tracking-tight text-white">{t.title}</h1>
            </div>
            <p className="mt-1 text-sm text-ice-100/60">{t.subtitle}</p>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href="/calendario"
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-semibold text-ice-100/80 transition hover:border-white/30 hover:text-white"
            >
              {t.viewCalendar}
            </Link>
            <span className="rounded-lg border border-gold/30 bg-gold/10 px-3 py-1.5 font-mono text-xs text-gold">{seasonBadge}</span>
          </div>
        </div>

        {competitions.length === 0 ? (
          <div className="rounded-2xl border border-white/10 bg-white/5 p-12 text-center">
            <p className="text-base text-ice-100/60">{t.empty}</p>
            <p className="mt-2 text-xs text-ice-100/40">{t.emptyHint}</p>
          </div>
        ) : (
          <CompetitionsCatalog
            competitions={competitions}
            defaultYear={defaultYear}
            locale={locale}
            text={text}
            circuits={CIRCUITS.map((c) => ({ value: c.value, label: circuitLabels[locale][c.value] ?? c.label }))}
            modalities={MODALITIES.map((m) => ({ value: m.value, label: m.label }))}
            actions={{ hub: t.hubAndResults, calendar: t.calendarBtn, prediction: t.predictionBtn, fantasy: t.fantasyBtn }}
          />
        )}
      </div>
    </div>
  );
}
