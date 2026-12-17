import { NextResponse } from "next/server";
import { unstable_cache } from "next/cache";
import { prisma } from "@/lib/prisma";
import { getLocale } from "@/lib/i18n/getLocale";
import { getDictionary } from "@/lib/i18n/dictionary";
import { intlLocale, type Locale } from "@/lib/i18n/config";
import { translateCategoryName, translateDisciplineName } from "@/lib/i18n/categoryTranslations";
import { buildCalendarRows } from "@/lib/calendarGrouping";
import { COMPETITIONS_TAG } from "@/lib/competitionsCache";

// Desglose por días de UNA competición (lo que se ve al desplegarla en /calendario). Se pide solo al desplegar,
// y se guarda en la caché de datos 5 minutos: abrir el calendario no consulta pruebas de ninguna competición.
export const dynamic = "force-dynamic";

export interface DaysItem {
  key: string;
  time: string;
  eventId: string;
  name: string;
  rowLabel: string | null;
  meta: string;
  status: string;
  statusLabel: string;
}
export interface DaysDay {
  key: string;
  label: string;
  items: DaysItem[];
}
export interface DaysResponse {
  timezone: string;
  days: DaysDay[];
  unscheduled: Omit<DaysItem, "time">[];
}

const load = unstable_cache(
  async (competitionId: string, locale: Locale): Promise<DaysResponse | null> => {
    const competition = await prisma.competition.findUnique({
      where: { id: competitionId },
      select: { timezone: true },
    });
    if (!competition) return null;
    const timezone = competition.timezone || "America/Asuncion";

    const events = await prisma.event.findMany({
      where: { competitionId, isTest: false },
      include: {
        discipline: true,
        category: true,
        segments: { orderBy: { order: "asc" } },
      },
    });

    const dict = getDictionary(locale);
    const genderLabel = dict.common.gender as Record<string, string>;
    const statusLabel = dict.common.status as Record<string, string>;
    const showFormat = dict.common.showFormat as Record<string, string>;
    const intl = intlLocale(locale);

    const dayKeyFmt = new Intl.DateTimeFormat("en-CA", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit" });
    const dayLabelFmt = new Intl.DateTimeFormat(intl, { timeZone: timezone, weekday: "long", day: "numeric", month: "long" });
    const timeFmt = new Intl.DateTimeFormat("en-GB", { timeZone: timezone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

    const metaOf = (e: (typeof events)[number]) =>
      [
        translateDisciplineName(e.discipline.name, locale),
        translateCategoryName(e.category.name, locale),
        e.gender ? genderLabel[e.gender] ?? e.gender : null,
        e.showFormat ? showFormat[e.showFormat] ?? null : null,
      ]
        .filter(Boolean)
        .join(" · ");

    const rows = buildCalendarRows(events).sort((a, b) => a.scheduledAt.getTime() - b.scheduledAt.getTime());
    const days: DaysDay[] = [];
    rows.forEach((row, i) => {
      const key = dayKeyFmt.format(row.scheduledAt);
      let day = days.find((d) => d.key === key);
      if (!day) {
        const raw = dayLabelFmt.format(row.scheduledAt);
        day = { key, label: raw.charAt(0).toUpperCase() + raw.slice(1), items: [] };
        days.push(day);
      }
      day.items.push({
        key: `${row.event.id}-${i}`,
        time: timeFmt.format(row.scheduledAt),
        eventId: row.event.id,
        name: row.event.name,
        rowLabel: row.rowLabel,
        meta: metaOf(row.event),
        status: row.event.status,
        statusLabel: statusLabel[row.event.status] ?? row.event.status,
      });
    });

    const scheduledIds = new Set(rows.map((r) => r.event.id));
    const unscheduled = events
      .filter((e) => !scheduledIds.has(e.id))
      .map((e) => ({
        key: e.id,
        eventId: e.id,
        name: e.name,
        rowLabel: null,
        meta: metaOf(e),
        status: e.status,
        statusLabel: statusLabel[e.status] ?? e.status,
      }));

    return { timezone, days, unscheduled };
  },
  ["competition-days"],
  { revalidate: 300, tags: [COMPETITIONS_TAG] }
);

export async function GET(_req: Request, { params }: { params: { id: string } }) {
  const data = await load(params.id, getLocale());
  if (!data) return NextResponse.json({ error: "not_found" }, { status: 404 });
  return NextResponse.json(data, { headers: { "Cache-Control": "private, max-age=60" } });
}
