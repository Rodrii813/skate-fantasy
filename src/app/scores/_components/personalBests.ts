import { segmentAt } from "./segmentName";

// Marcas personales de un patinador (ya filtrado por modalidad): mejor histórica y mejor de una temporada,
// por segmento, total de prueba, TES y PCS. Función pura: sirve en servidor y en cliente.

export interface PBResult {
  id: string;
  segmentId: string;
  segment: string;
  rank: number | null;
  tes: number;
  pcs: number;
  total: number;
}
export interface PBEntry {
  entryId: string;
  competitionId: string;
  competition: string;
  season: string;
  date: Date | string | null;
  eventId: string;
  event: string;
  category: string | null;
  points: number | null;
  finalRank: number | null;
  results: PBResult[];
}
export interface Mark {
  value: number;
  entryId: string;
  competitionId: string;
  competition: string;
  eventId: string;
  event: string;
  season: string;
  date: Date | string | null;
  segmentId?: string;
  rank?: number | null;
}
export type PBKey = "s0" | "s1" | "total" | "tes" | "pcs";
export interface BestRow {
  key: PBKey;
  all: Mark | null; // mejor histórica
  season: Mark | null; // mejor de la temporada elegida
}
export interface PBTag {
  pb: boolean;
  sb: boolean;
}

const r2 = (v: number) => Math.round(v * 100) / 100;
const COMP_SUM = "Compulsory Dances";

function mark(e: PBEntry, value: number, r?: PBResult): Mark {
  return { value, entryId: e.entryId, competitionId: e.competitionId, competition: e.competition, eventId: e.eventId, event: e.event, season: e.season, date: e.date, segmentId: r?.segmentId, rank: r ? r.rank : e.finalRank };
}

export function eventTotal(e: PBEntry): number | null {
  if (e.points != null) return e.points;
  return e.results.length ? r2(e.results.reduce((a, r) => a + r.total, 0)) : null;
}

// Candidatas de cada marca: [entrada, valor, resultado]
function candidates(entries: PBEntry[], key: PBKey): Mark[] {
  const out: Mark[] = [];
  for (const e of entries) {
    if (key === "s0" || key === "s1") {
      const r = segmentAt(e.results, key === "s0" ? 0 : 1);
      if (r && r.total > 0) out.push(mark(e, r.total, r));
    } else if (key === "total") {
      const v = eventTotal(e);
      if (v != null && v > 0) out.push(mark(e, v));
    } else {
      for (const r of e.results) {
        const v = key === "tes" ? r.tes : r.pcs;
        if (v > 0) out.push(mark(e, v, r));
      }
    }
  }
  return out;
}

const best = (list: Mark[]) => list.reduce<Mark | null>((m, x) => (m == null || x.value > m.value ? x : m), null);

export function computeBests(entries: PBEntry[], season: string) {
  const keys: PBKey[] = ["s0", "s1", "total", "tes", "pcs"];
  const rows: BestRow[] = keys.map((key) => {
    const list = candidates(entries, key);
    return { key, all: best(list), season: best(list.filter((m) => m.season === season)) };
  });
  // Los mejores segmentos sueltos (cada segmento patinado, sin sumas inventadas)
  const segs: (Mark & { segment: string })[] = [];
  for (const e of entries) for (const r of e.results) if (r.total > 0) segs.push({ ...mark(e, r.total, r), segment: r.segment });
  segs.sort((a, b) => b.value - a.value);
  return { rows, topSegments: segs.slice(0, 5) };
}

// Etiquetas PB / SB para pintar junto a cada total o segmento en el historial.
// Clave: "r:<resultId>" para segmentos y "e:<entryId>" para el total de la prueba.
export function pbTags(entries: PBEntry[]): Map<string, PBTag> {
  const tags = new Map<string, PBTag>();
  const put = (k: string, patch: Partial<PBTag>) => tags.set(k, { pb: false, sb: false, ...tags.get(k), ...patch });
  const seasons = [...new Set(entries.map((e) => e.season))];
  for (const key of ["s0", "s1", "total"] as PBKey[]) {
    const list = candidates(entries, key);
    const keyOf = (m: Mark) => {
      if (key === "total") return "e:" + m.entryId;
      const e = entries.find((x) => x.entryId === m.entryId)!;
      const r = segmentAt(e.results, key === "s0" ? 0 : 1);
      return r && r.segment !== COMP_SUM ? "r:" + r.id : null;
    };
    const pb = best(list);
    const pk = pb && keyOf(pb);
    if (pk) put(pk, { pb: true });
    for (const s of seasons) {
      const sb = best(list.filter((m) => m.season === s));
      const sk = sb && keyOf(sb);
      if (sk && sk !== pk) put(sk, { sb: true });
    }
  }
  return tags;
}
