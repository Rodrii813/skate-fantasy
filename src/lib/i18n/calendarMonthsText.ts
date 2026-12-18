import type { Locale } from "./config";

// Textos de la vista por meses de /calendario. Aparte del diccionario grande para no tocarlo.
export interface CalendarMonthsText {
  subtitle: string;
  viewMonths: string;
  viewDays: string;
  yearLabel: string;
  circuitLabel: string;
  modalityLabel: string;
  all: string;
  clearFilters: string;
  provisional: string;
  noResults: string;
  empty: string;
  website: string;
  statusFilterLabel: string;
  searchPlaceholder: string;
  openCompetition: string;
  // Textos simples (no funciones): este objeto viaja a un componente cliente. "{n}" se sustituye allí.
  competitionsOne: string;
  competitionsMany: string;
  eventsOne: string;
  eventsMany: string;
  status: { upcoming: string; live: string; finished: string };
  dateProvisional: string;
  dateTbd: string;
  tbdSection: string;
}

export const calendarMonthsText: Record<Locale, CalendarMonthsText> = {
  es: {
    subtitle: "Competiciones de cada año, agrupadas por mes. Despliega una competición para ver sus pruebas día a día. Los calendarios se van completando a medida que se publican.",
    viewMonths: "Por meses",
    viewDays: "Por días (pruebas)",
    yearLabel: "Año",
    circuitLabel: "Circuito",
    modalityLabel: "Modalidad",
    all: "Todos",
    clearFilters: "Quitar filtros",
    provisional: "Calendario provisional: se añaden competiciones según se publican.",
    noResults: "No hay competiciones con estos filtros.",
    empty: "Aún no hay competiciones para este año.",
    website: "Web ↗",
    statusFilterLabel: "Estado",
    searchPlaceholder: "Buscar por nombre o sede…",
    openCompetition: "Ver competición →",
    competitionsOne: "1 competición",
    competitionsMany: "{n} competiciones",
    eventsOne: "1 prueba",
    eventsMany: "{n} pruebas",
    status: { upcoming: "Próxima", live: "En curso", finished: "Finalizada" },
    dateProvisional: "⚠ Fechas provisionales: pueden cambiar",
    dateTbd: "Fecha por determinar",
    tbdSection: "Fecha por determinar",
  },
  en: {
    subtitle: "Each year's competitions, grouped by month. Open a competition to see its events day by day. Calendars are completed as they are published.",
    viewMonths: "By month",
    viewDays: "By day (events)",
    yearLabel: "Year",
    circuitLabel: "Circuit",
    modalityLabel: "Discipline",
    all: "All",
    clearFilters: "Clear filters",
    provisional: "Provisional calendar: competitions are added as they are announced.",
    noResults: "No competitions match these filters.",
    empty: "No competitions for this year yet.",
    website: "Website ↗",
    statusFilterLabel: "Status",
    searchPlaceholder: "Search by name or venue…",
    openCompetition: "View competition →",
    competitionsOne: "1 competition",
    competitionsMany: "{n} competitions",
    eventsOne: "1 event",
    eventsMany: "{n} events",
    status: { upcoming: "Upcoming", live: "Live", finished: "Finished" },
    dateProvisional: "⚠ Provisional dates: may change",
    dateTbd: "Date to be determined",
    tbdSection: "Date to be determined",
  },
  it: {
    subtitle: "Le competizioni di ogni anno, raggruppate per mese. Apri una competizione per vedere le sue prove giorno per giorno. I calendari si completano man mano che vengono pubblicati.",
    viewMonths: "Per mese",
    viewDays: "Per giorno (gare)",
    yearLabel: "Anno",
    circuitLabel: "Circuito",
    modalityLabel: "Disciplina",
    all: "Tutti",
    clearFilters: "Rimuovi filtri",
    provisional: "Calendario provvisorio: le competizioni vengono aggiunte man mano che vengono annunciate.",
    noResults: "Nessuna competizione con questi filtri.",
    empty: "Ancora nessuna competizione per quest'anno.",
    website: "Sito ↗",
    statusFilterLabel: "Stato",
    searchPlaceholder: "Cerca per nome o sede…",
    openCompetition: "Vedi competizione →",
    competitionsOne: "1 competizione",
    competitionsMany: "{n} competizioni",
    eventsOne: "1 gara",
    eventsMany: "{n} gare",
    status: { upcoming: "In arrivo", live: "In corso", finished: "Conclusa" },
    dateProvisional: "⚠ Date provvisorie: possono cambiare",
    dateTbd: "Data da definire",
    tbdSection: "Data da definire",
  },
};

export const circuitLabels: Record<Locale, Record<string, string>> = {
  es: { WORLD_SKATE: "World Skate", WORLD_SKATE_EUROPE: "World Skate Europe", WORLD_SKATE_AMERICA: "World Skate America", NATIONAL: "Nacional", INTERNATIONAL: "Internacional" },
  en: { WORLD_SKATE: "World Skate", WORLD_SKATE_EUROPE: "World Skate Europe", WORLD_SKATE_AMERICA: "World Skate America", NATIONAL: "National", INTERNATIONAL: "International" },
  it: { WORLD_SKATE: "World Skate", WORLD_SKATE_EUROPE: "World Skate Europe", WORLD_SKATE_AMERICA: "World Skate America", NATIONAL: "Nazionale", INTERNATIONAL: "Internazionale" },
};
