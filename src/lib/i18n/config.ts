// Idiomas soportados por el selector ES/EN/IT de la web. El texto que viene de
// la base de datos (nombres de competición, evento, patinador...) NO se traduce
// aquí: solo el texto fijo de la interfaz y las etiquetas conocidas (circuitos,
// categorías, géneros, tipos de elemento) con tablas de equivalencias.
export type Locale = "es" | "en" | "it";

export const LOCALES: Locale[] = ["es", "en", "it"];

export const defaultLocale: Locale = "es";

export const LOCALE_COOKIE = "locale";

export function isLocale(value: string | undefined | null): value is Locale {
  return value === "es" || value === "en" || value === "it";
}

// Código para Intl (fechas, números) según el idioma de la interfaz.
export function intlLocale(locale: Locale): string {
  return locale === "en" ? "en-US" : locale === "it" ? "it-IT" : "es-ES";
}

export const SEASON_WORD: Record<Locale, string> = { es: "Temporada", en: "Season", it: "Stagione" };
