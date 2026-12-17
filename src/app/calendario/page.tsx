import { getLocale } from "@/lib/i18n/getLocale";
import { getDictionary } from "@/lib/i18n/dictionary";
import { calendarMonthsText, circuitLabels } from "@/lib/i18n/calendarMonthsText";
import { competitionDaysText } from "@/lib/i18n/competitionDaysText";
import { CIRCUITS, MODALITIES } from "@/lib/competitionMeta";
import { getCompetitionList } from "@/lib/competitionsCache";
import CalendarMonths from "./CalendarMonths";

export const dynamic = "force-dynamic";

export async function generateMetadata() {
  const t = getDictionary(getLocale()).meta.calendario;
  return { title: t.title, description: t.description };
}

// Calendario del año: competiciones agrupadas por mes. Cada competición se despliega para ver sus pruebas
// día a día (el desglose se pide al servidor solo al desplegar). Lista ligera en caché: no toca la base de datos.
export default async function CalendarioPage() {
  const locale = getLocale();
  const dict = getDictionary(locale);
  const t = dict.calendario;
  const text = calendarMonthsText[locale];

  const competitions = await getCompetitionList();
  // Año por defecto: el de la próxima competición (o de la que está en curso); si no queda ninguna, el último.
  const now = Date.now();
  const next = competitions.find((c) => new Date(c.endDate).getTime() + 24 * 3600 * 1000 > now);
  const last = competitions[competitions.length - 1];
  const ref = next ?? last;
  const defaultYear = ref ? new Date(ref.startDate).getUTCFullYear() : new Date(now).getUTCFullYear();

  return (
    <div>
      <h1 className="font-display text-3xl font-semibold text-white">{t.title}</h1>
      <p className="mt-2 text-sm text-ice-100/60">{text.subtitle}</p>
      <CalendarMonths
        competitions={competitions}
        defaultYear={defaultYear}
        locale={locale}
        text={text}
        daysText={competitionDaysText[locale]}
        circuits={CIRCUITS.map((c) => ({ value: c.value, label: circuitLabels[locale][c.value] ?? c.label }))}
        modalities={MODALITIES.map((m) => ({ value: m.value, label: m.label }))}
      />
    </div>
  );
}
