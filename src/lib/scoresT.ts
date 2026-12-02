import { getLocale } from "@/lib/i18n/getLocale";
import { makeT } from "./scoresI18n";

// Solo servidor: traductor de Scores con el idioma de la cookie.
export function getT() {
  return makeT(getLocale());
}
