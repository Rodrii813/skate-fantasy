// Comparador de dos patinadores (o parejas) en una misma modalidad: resumen, segmentos, componentes,
// elementos (QOE) y enfrentamientos directos. Solo lee la base de datos de Scores y va en caché (7 días,
// etiqueta "scores", igual que el resto: se limpia con /api/scores/revalidate).
import { scoresDb as db } from "@/lib/scoresDb";
import { getElementStats, getPerson, modalityOf, TOTAL_SPINS, type ElementFilter, type ElementStat } from "@/lib/scoresQueries";
import { unstable_cache } from "next/cache";

const r2 = (n: number) => Math.round(n * 100) / 100;
const TEAM = ["Show", "Quartets", "Precision"];

export interface CmpSegment {
  segment: string;
  n: number;
  best: number;
  avg: number;
  tes: number; // media de TES
  pcs: number; // media de PCS
}
// Una participación (prueba) de un patinador, para la gráfica de trayectoria.
export interface CmpPoint {
  eventId: string;
  date: string | null;
  season: string;
  comp: string;
  event: string;
  category: string | null;
  total: number;
  rank: number | null;
  segs: number; // nº de segmentos de la prueba (1 = solo programa corto/libre; 2 = corto + libre...)
}
export interface CmpSide {
  id: string;
  name: string;
  country: string | null;
  participations: number;
  competitions: number;
  golds: number;
  silvers: number;
  bronzes: number;
  bestTotal: number | null;
  segments: CmpSegment[];
  components: { name: string; avg: number }[];
  points: CmpPoint[]; // por orden cronológico
}
export interface CmpCell {
  n: number;
  qoe: number | null; // QOE medio (puntos)
  noError: number | null; // proporción de veces con QOE >= 0
  falls: number;
}
export interface CmpElement {
  group: string;
  key: string;
  a: CmpCell;
  b: CmpCell;
}
export interface CmpH2H {
  competitionId: string;
  competition: string;
  eventId: string;
  event: string;
  date: string | null;
  a: { rank: number | null; total: number | null };
  b: { rank: number | null; total: number | null };
}
export type CompareData =
  | { kind: "missing" }
  | { kind: "noShared"; a: { id: string; name: string; modalities: string[] }; b: { id: string; name: string; modalities: string[] } }
  | { kind: "ok"; modality: string; modalities: string[]; facets: { a: CmpFacet[]; b: CmpFacet[] }; filter: { a: SideFilter; b: SideFilter }; a: CmpSide; b: CmpSide; elements: CmpElement[]; h2h: CmpH2H[] };

// Filtros de un patinador (todos opcionales). Cada lado tiene los suyos: p. ej. el 2021 de uno contra el 2026 de otro.
export interface SideFilter {
  year?: string;
  cat?: string;
  comp?: string;
}
export interface CmpFilter {
  disc?: string;
  a?: SideFilter;
  b?: SideFilter;
}
// Combinación año / categoría / competición en la que ha competido un patinador. Con ellas el selector de filtros
// se relaciona solo (al elegir un año, solo quedan sus categorías y competiciones).
export interface CmpFacet {
  y: string;
  c: string; // "" si la prueba no tiene categoría
  k: string; // id de la competición
  kn: string; // nombre de la competición
}
// Valores disponibles para filtrar a cada patinador (de sus propias participaciones en la modalidad).
export interface CmpOptions {
  years: string[];
  categories: string[];
  competitions: { id: string; name: string }[];
}

const ELEMENT_GROUPS = ["Saltos por tipo", "Piruetas", "Piruetas por posición", "Pasos y secuencias", "Elevaciones"];

function cell(s: ElementStat | undefined): CmpCell {
  if (!s) return { n: 0, qoe: null, noError: null, falls: 0 };
  return {
    n: s.n,
    qoe: s.qoeN ? r2(s.sumQoe / s.qoeN) : null,
    noError: s.qoeN ? (s.positive + s.neutral) / s.qoeN : null,
    falls: s.falls,
  };
}

async function _getCompare(idA: string, idB: string, f: CmpFilter = {}): Promise<CompareData> {
  const disc = f.disc;
  const [pa, pb] = await Promise.all([getPerson(idA), getPerson(idB)]);
  if (!pa || !pb) return { kind: "missing" };

  const mods = (entries: typeof pa.entries) => {
    const c = new Map<string, number>();
    for (const e of entries) c.set(modalityOf(e), (c.get(modalityOf(e)) ?? 0) + 1);
    return c;
  };
  const ma = mods(pa.entries);
  const mb = mods(pb.entries);
  const shared = [...ma.keys()].filter((k) => mb.has(k)).sort((x, y) => (mb.get(y)! + ma.get(y)!) - (mb.get(x)! + ma.get(x)!));
  if (!shared.length) {
    return {
      kind: "noShared",
      a: { id: pa.person.id, name: pa.person.name, modalities: [...ma.keys()] },
      b: { id: pb.person.id, name: pb.person.name, modalities: [...mb.keys()] },
    };
  }
  const modality = disc && shared.includes(disc) ? disc : shared[0];
  const isTeam = TEAM.some((t) => modality.startsWith(t));

  // Opciones de filtro de cada patinador: de sus propias participaciones en la modalidad (antes de filtrar).
  const optionsOf = (p: typeof pa): CmpOptions => {
    const all = p.entries.filter((e) => modalityOf(e) === modality);
    return {
      years: [...new Set(all.map((e) => e.season))].sort((x, y) => y.localeCompare(x, undefined, { numeric: true })),
      categories: [...new Set(all.map((e) => e.category).filter((c): c is string => !!c))].sort((x, y) => x.localeCompare(y)),
      competitions: [...new Map(all.map((e) => [e.competitionId, e.competition])).entries()]
        .map(([id, name]) => ({ id, name }))
        .sort((x, y) => x.name.localeCompare(y.name)),
    };
  };
  const options = { a: optionsOf(pa), b: optionsOf(pb) };
  const facetsOf = (p: typeof pa): CmpFacet[] => {
    const m = new Map<string, CmpFacet>();
    for (const e of p.entries) {
      if (modalityOf(e) !== modality) continue;
      m.set(`${e.season}|${e.category ?? ""}|${e.competitionId}`, { y: e.season, c: e.category ?? "", k: e.competitionId, kn: e.competition });
    }
    return [...m.values()];
  };
  const facets = { a: facetsOf(pa), b: facetsOf(pb) };
  // Un filtro que no existe en las opciones de ese patinador se ignora (enlaces antiguos o a mano).
  const clean = (sf: SideFilter | undefined, o: CmpOptions): SideFilter => ({
    year: sf?.year && o.years.includes(sf.year) ? sf.year : undefined,
    cat: sf?.cat && o.categories.includes(sf.cat) ? sf.cat : undefined,
    comp: sf?.comp && o.competitions.some((c) => c.id === sf.comp) ? sf.comp : undefined,
  });
  const filter = { a: clean(f.a, options.a), b: clean(f.b, options.b) };
  const keepWith = (sf: SideFilter) => (e: { season: string; category: string | null; competitionId: string }) =>
    (!sf.year || e.season === sf.year) && (!sf.cat || e.category === sf.cat) && (!sf.comp || e.competitionId === sf.comp);
  const elFilter = (sf: SideFilter): ElementFilter => ({ season: sf.year, category: sf.cat, competitionId: sf.comp });

  const side = async (p: typeof pa, sf: SideFilter): Promise<CmpSide> => {
    const entries = p.entries.filter((e) => modalityOf(e) === modality && keepWith(sf)(e));
    const placing = (e: (typeof entries)[number]) => e.finalRank ?? (e.results.length === 1 ? e.results[0].rank : null);
    const total = (e: (typeof entries)[number]) => (e.points != null ? e.points : e.results.length ? r2(e.results.reduce((a, r) => a + r.total, 0)) : null);
    const medals = (n: number) => entries.filter((e) => placing(e) === n).length;
    const totals = entries.map(total).filter((v): v is number => v != null);

    const segMap = new Map<string, { idx: number; n: number; best: number; sum: number; tes: number; pcs: number }>();
    for (const e of entries) {
      e.results.forEach((r, idx) => {
        const cur = segMap.get(r.segment) ?? { idx, n: 0, best: 0, sum: 0, tes: 0, pcs: 0 };
        cur.idx = Math.min(cur.idx, idx);
        cur.n++;
        cur.best = Math.max(cur.best, r.total);
        cur.sum += r.total;
        cur.tes += r.tes;
        cur.pcs += r.pcs;
        segMap.set(r.segment, cur);
      });
    }
    const segments = [...segMap.entries()]
      .sort((x, y) => x[1].idx - y[1].idx || x[0].localeCompare(y[0]))
      .map(([segment, v]) => ({ segment, n: v.n, best: r2(v.best), avg: r2(v.sum / v.n), tes: r2(v.tes / v.n), pcs: r2(v.pcs / v.n) }));

    const comp = new Map<string, { sum: number; n: number }>();
    const ids = entries.map((e) => e.entryId);
    if (ids.length && !isTeam) {
      const rows: any[] = await db.segmentResult.findMany({ where: { entryId: { in: ids } }, select: { detail: true } });
      for (const r of rows) {
        for (const c of Array.isArray(r.detail?.components) ? r.detail.components : []) {
          const v = Number(c?.score);
          if (!c?.name || !Number.isFinite(v)) continue;
          const k = String(c.name).trim();
          const cur = comp.get(k) ?? { sum: 0, n: 0 };
          cur.sum += v;
          cur.n++;
          comp.set(k, cur);
        }
      }
    }
    return {
      id: p.person.id,
      name: p.person.name,
      country: p.person.country ?? null,
      participations: entries.length,
      competitions: new Set(entries.map((e) => e.competitionId)).size,
      golds: medals(1),
      silvers: medals(2),
      bronzes: medals(3),
      bestTotal: totals.length ? Math.max(...totals) : null,
      segments,
      components: [...comp.entries()].map(([name, v]) => ({ name, avg: r2(v.sum / v.n) })),
      points: entries
        .map((e) => ({ e, t: total(e) }))
        .filter((x): x is { e: (typeof entries)[number]; t: number } => x.t != null && x.t > 0)
        .map(({ e, t }) => ({
          eventId: e.eventId,
          date: e.date ? e.date.toISOString() : null,
          season: e.season,
          comp: e.competition,
          event: e.event,
          category: e.category ?? null,
          total: t,
          rank: placing(e),
          segs: e.results.length,
        }))
        .sort((x, y) => (x.date ?? x.season).localeCompare(y.date ?? y.season)),
    };
  };

  const [sa, sb, ea, eb] = await Promise.all([side(pa, filter.a), side(pb, filter.b), getElementStats(idA, modality, elFilter(filter.a)), getElementStats(idB, modality, elFilter(filter.b))]);

  // Elementos: solo los que han hecho los dos (o ambos tienen datos), los más habituales primero.
  const index = (stats: ElementStat[] | undefined) => new Map((stats ?? []).map((s) => [s.group + "|" + s.key, s]));
  const ia = index(ea?.stats);
  const ib = index(eb?.stats);
  const elements: CmpElement[] = [];
  for (const group of ELEMENT_GROUPS) {
    const keys = [...ia.keys()].filter((k) => k.startsWith(group + "|") && ib.has(k));
    const rows = keys
      .map((k) => ({ key: k.slice(group.length + 1), a: ia.get(k)!, b: ib.get(k)! }))
      .sort((x, y) => (x.key === TOTAL_SPINS ? -1 : y.key === TOTAL_SPINS ? 1 : 0) || y.a.n + y.b.n - (x.a.n + x.b.n))
      .slice(0, 14);
    for (const r of rows) elements.push({ group, key: r.key, a: cell(r.a), b: cell(r.b) });
  }

  // Enfrentamientos directos: pruebas en las que han participado los dos.
  const ofMod = (p: typeof pa, sf: SideFilter) => p.entries.filter((e) => modalityOf(e) === modality && keepWith(sf)(e));
  const byEvent = new Map(ofMod(pb, filter.b).map((e) => [e.eventId, e]));
  const h2h: CmpH2H[] = [];
  for (const e of ofMod(pa, filter.a)) {
    const o = byEvent.get(e.eventId);
    if (!o) continue;
    const tot = (x: typeof e) => (x.points != null ? x.points : x.results.length ? r2(x.results.reduce((a, r) => a + r.total, 0)) : null);
    h2h.push({
      competitionId: e.competitionId,
      competition: e.competition,
      eventId: e.eventId,
      event: e.event,
      date: e.date ? e.date.toISOString() : null,
      a: { rank: e.finalRank ?? (e.results.length === 1 ? e.results[0].rank : null), total: tot(e) },
      b: { rank: o.finalRank ?? (o.results.length === 1 ? o.results[0].rank : null), total: tot(o) },
    });
  }
  h2h.sort((x, y) => (y.date ?? "").localeCompare(x.date ?? ""));

  return { kind: "ok", modality, modalities: shared, facets, filter, a: sa, b: sb, elements, h2h };
}

export const getCompare: (a: string, b: string, f?: CmpFilter) => Promise<CompareData> = unstable_cache(_getCompare, ["scores", "compare-v6"], {
  revalidate: 604800,
  tags: ["scores"],
});
