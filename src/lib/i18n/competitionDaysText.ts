import type { Locale } from "./config";

// Textos del desglose por días de cada competición (/calendario) y de la pantalla "elige temporada y
// competición" de Predicciones y Fantasy. Solo cadenas (viajan a componentes cliente); "{n}" / "{tz}" se sustituyen allí.
export interface CompetitionDaysText {
  showDays: string;
  hideDays: string;
  loading: string;
  loadError: string;
  retry: string;
  noSchedule: string;
  scheduleTbc: string;
  venueTimes: string; // "Horas en la sede ({tz})"
  unscheduled: string;
  viewCompetition: string;
}

export const competitionDaysText: Record<Locale, CompetitionDaysText> = {
  es: {
    showDays: "Ver días",
    hideDays: "Ocultar días",
    loading: "Cargando programa…",
    loadError: "No se pudo cargar el programa.",
    retry: "Reintentar",
    noSchedule: "Todavía no hay pruebas publicadas para esta competición.",
    scheduleTbc: "Programa por publicar",
    venueTimes: "Horas de la sede ({tz})",
    unscheduled: "Sin horario todavía",
    viewCompetition: "Ver competición",
  },
  en: {
    showDays: "Show days",
    hideDays: "Hide days",
    loading: "Loading schedule…",
    loadError: "Could not load the schedule.",
    retry: "Try again",
    noSchedule: "No events have been published for this competition yet.",
    scheduleTbc: "Schedule to be published",
    venueTimes: "Venue times ({tz})",
    unscheduled: "No time yet",
    viewCompetition: "View competition",
  },
  it: {
    showDays: "Mostra i giorni",
    hideDays: "Nascondi i giorni",
    loading: "Caricamento programma…",
    loadError: "Impossibile caricare il programma.",
    retry: "Riprova",
    noSchedule: "Non ci sono ancora prove pubblicate per questa competizione.",
    scheduleTbc: "Programma da pubblicare",
    venueTimes: "Orari della sede ({tz})",
    unscheduled: "Ancora senza orario",
    viewCompetition: "Vedi la competizione",
  },
};

export interface ChooserText {
  heading: string; // "Elige temporada y competición"
  seasonLabel: string;
  noCompetitions: string;
  upcoming: string;
  live: string;
  finished: string;
  eventsOne: string;
  eventsMany: string;
  seeCalendar: string;
}

export const chooserText: Record<Locale, ChooserText> = {
  es: {
    heading: "Elige temporada y competición",
    seasonLabel: "Temporada",
    noCompetitions: "No hay competiciones con pruebas en esta temporada.",
    upcoming: "Próxima",
    live: "En curso",
    finished: "Finalizada",
    eventsOne: "1 prueba",
    eventsMany: "{n} pruebas",
    seeCalendar: "Ver el calendario completo",
  },
  en: {
    heading: "Choose a season and a competition",
    seasonLabel: "Season",
    noCompetitions: "There are no competitions with events in this season.",
    upcoming: "Upcoming",
    live: "In progress",
    finished: "Finished",
    eventsOne: "1 event",
    eventsMany: "{n} events",
    seeCalendar: "See the full calendar",
  },
  it: {
    heading: "Scegli stagione e competizione",
    seasonLabel: "Stagione",
    noCompetitions: "Non ci sono competizioni con prove in questa stagione.",
    upcoming: "In arrivo",
    live: "In corso",
    finished: "Conclusa",
    eventsOne: "1 prova",
    eventsMany: "{n} prove",
    seeCalendar: "Vedi il calendario completo",
  },
};
