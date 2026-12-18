// Valores permitidos para el circuito y las modalidades de una competición.
// Se guardan como texto (Competition.circuit / Competition.modalities) y se validan aquí,
// así añadir un valor nuevo no necesita migración.

export const CIRCUITS = [
  { value: "WORLD_SKATE", label: "World Skate" },
  { value: "WORLD_SKATE_EUROPE", label: "World Skate Europe" },
  { value: "WORLD_SKATE_AMERICA", label: "World Skate America" },
  { value: "NATIONAL", label: "Nacional" },
  { value: "INTERNATIONAL", label: "Internacional" },
] as const;

export const MODALITIES = [
  { value: "FREE_SKATING", label: "Free Skating" },
  { value: "SOLO_DANCE", label: "Solo Dance" },
  { value: "COUPLE_DANCE", label: "Couple Dance" },
  { value: "PAIRS", label: "Pairs" },
  { value: "SHOW", label: "Show" },
  { value: "PRECISION", label: "Precision" },
  { value: "INLINE", label: "Inline Free Skating" },
] as const;

export type CircuitValue = (typeof CIRCUITS)[number]["value"];
export type ModalityValue = (typeof MODALITIES)[number]["value"];

const CIRCUIT_VALUES = new Set<string>(CIRCUITS.map((c) => c.value));
const MODALITY_VALUES = new Set<string>(MODALITIES.map((m) => m.value));

export const DATE_STATUSES = [
  { value: "PROVISIONAL", label: "Fechas provisionales (pueden cambiar)" },
  { value: "TBD", label: "Fecha por determinar" },
] as const;
export type DateStatusValue = (typeof DATE_STATUSES)[number]["value"];

/** "PROVISIONAL" o "TBD"; cualquier otra cosa (fechas confirmadas) = null. */
export function parseDateStatus(v: unknown): DateStatusValue | null {
  return v === "PROVISIONAL" || v === "TBD" ? v : null;
}

/** Devuelve el circuito si es válido; si no, null. */
export function parseCircuit(v: unknown): CircuitValue | null {
  return typeof v === "string" && CIRCUIT_VALUES.has(v) ? (v as CircuitValue) : null;
}

/** Filtra una lista cualquiera dejando solo modalidades válidas, sin repetidas y en orden fijo. */
export function parseModalities(v: unknown): ModalityValue[] {
  if (!Array.isArray(v)) return [];
  const set = new Set(v.filter((x): x is string => typeof x === "string" && MODALITY_VALUES.has(x)));
  return MODALITIES.map((m) => m.value).filter((m) => set.has(m));
}

export function circuitLabel(v: string | null | undefined): string {
  return CIRCUITS.find((c) => c.value === v)?.label ?? "";
}

export function modalityLabel(v: string): string {
  return MODALITIES.find((m) => m.value === v)?.label ?? v;
}
