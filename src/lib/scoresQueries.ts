import { compKind } from "@/lib/scoresFilters";
import { scoresDb as db } from "@/lib/scoresDb";
import { normalizeName } from "@/lib/normalizeName";
import { cleanCode } from "@/lib/elementCode";

export const originOf = (e: { country?: string | null; club?: string | null }) => e.country || e.club || "";

async function _getSeasons(): Promise<string[]> {
  const rows = await db.competition.findMany({ select: { season: true }, distinct: ["season"] });
  return rows.map((r: { season: string }) => r.season).sort((a: string, b: string) => b.localeCompare(a, undefined, { numeric: true }));
}

async function _getCompetitionsBySeason(season: string) {
  const comps = await db.competition.findMany({
    where: { season },
    orderBy: [{ startDate: "desc" }, { name: "asc" }],
    include: { _count: { select: { events: true } } },
  });
  return comps;
}

// Pruebas de cada competición de una temporada (modalidad, categoría, género), para filtrar la portada.
async function _getSeasonEvents(season: string) {
  const rows = await db.event.findMany({ where: { competition: { season } }, select: { competitionId: true, discipline: true, category: true, gender: true } });
  return rows.map((r: any) => ({ cid: r.competitionId as string, d: (r.discipline ?? "Otros") as string, c: (r.category ?? null) as string | null }));
}

async function _searchPeople(q: string, country?: string) {
  const norm = normalizeName(q || "");
  const where: Record<string, unknown> = {};
  if (norm) where.OR = [{ normName: { contains: norm } }, { aliases: { some: { alias: { contains: norm } } } }];
  if (country) where.country = country;
  const rows = await db.person.findMany({
    where: where as any,
    take: 100,
    orderBy: { name: "asc" },
    include: { _count: { select: { entries: true, partnerEntries: true } } },
  });
  return rows.map((p: any) => ({
    id: p.id as string,
    name: p.name as string,
    country: p.country as string | null,
    n: (p._count.entries + p._count.partnerEntries) as number,
  }));
}

// Clasificación final "efectiva" de una prueba: la oficial del acta si existe; si ninguna participación
// la tiene (actas de un solo segmento o sin "FINAL RESULT"), se calcula sumando los segmentos.
export function effectiveFinal<T extends { finalRank: number | null; points: number | null; results: { total: number }[] }>(entries: T[]): T[] {
  if (entries.some((e) => e.finalRank != null)) return entries;
  const sums = entries.map((e) => (e.results.length ? e.results.reduce((a, r) => a + r.total, 0) : null));
  const order = sums.map((v, i) => ({ v, i })).filter((x) => x.v != null).sort((a, b) => (b.v as number) - (a.v as number));
  const rank = new Map<number, number>();
  order.forEach((o, pos) => rank.set(o.i, pos > 0 && Math.abs((o.v as number) - (order[pos - 1].v as number)) < 1e-9 ? (rank.get(order[pos - 1].i) as number) : pos + 1));
  return entries.map((e, i) => (rank.has(i) ? { ...e, finalRank: rank.get(i) as number, points: Math.round((sums[i] as number) * 100) / 100 } : e));
}

async function _getCompetition(id: string) {
  const comp = await db.competition.findUnique({
    where: { id },
    include: {
      events: {
        orderBy: { name: "asc" },
        include: {
          segments: { orderBy: { order: "asc" }, select: { id: true, name: true, order: true } },
          entries: { include: { person: true, partner: true, results: { select: { total: true } } } },
          _count: { select: { entries: true } },
        },
      },
    },
  });
  if (!comp) return comp;
  // Top 3 de cada prueba con la clasificación efectiva.
  const events = (comp.events as any[]).map((ev) => {
    const top = effectiveFinal(ev.entries as any[])
      .filter((e: any) => e.finalRank != null)
      .sort((a: any, b: any) => a.finalRank - b.finalRank)
      .slice(0, 3);
    return { ...ev, entries: top };
  });
  return { ...comp, events } as typeof comp;
}

async function _getEvent(id: string) {
  const event = await db.event.findUnique({
    where: { id },
    include: {
      competition: true,
      segments: { orderBy: { order: "asc" } },
      entries: {
        include: { person: true, partner: true, results: { select: { segmentId: true, rank: true, total: true } } },
      },
    },
  });
  if (!event) return null;
  const sumTotal = (e: any) => e.results.reduce((s: number, r: any) => s + r.total, 0);
  const entries = [...effectiveFinal(event.entries as any[])].sort((a: any, b: any) => {
    if (a.finalRank != null && b.finalRank != null) return a.finalRank - b.finalRank;
    if (a.finalRank != null) return -1;
    if (b.finalRank != null) return 1;
    return sumTotal(b) - sumTotal(a);
  });
  return { ...event, entries };
}

async function _getSegment(id: string) {
  const segment = await db.segment.findUnique({
    where: { id },
    include: {
      event: { include: { competition: true, segments: { orderBy: { order: "asc" } } } },
      results: {
        orderBy: [{ rank: "asc" }, { total: "desc" }],
        include: { entry: { include: { person: true, partner: true } } },
      },
    },
  });
  return segment;
}

// Etiquetas PB / SB de cada patinador en un segmento: PB si es su mejor marca en ese tipo de segmento
// (mismo nombre y modalidad), SB si es la mejor de esa temporada.
async function _getSegmentMarks(segmentId: string) {
  const seg: any = await db.segment.findUnique({
    where: { id: segmentId },
    select: {
      name: true,
      event: { select: { discipline: true } },
      results: { select: { id: true, entry: { select: { personId: true, partnerId: true } } } },
    },
  });
  if (!seg) return null;
  const ev = seg.event;
  const nameWhere = { equals: seg.name as string, mode: "insensitive" as const };

  const ids = [...new Set<string>(seg.results.map((r: any) => r.entry.personId))];
  const hist: any[] = ids.length
    ? await db.segmentResult.findMany({
        where: { total: { gt: 0 }, entry: { personId: { in: ids } }, segment: { name: nameWhere, event: { discipline: ev.discipline } } },
        select: { id: true, total: true, entry: { select: { personId: true, partnerId: true } }, segment: { select: { event: { select: { competition: { select: { season: true } } } } } } },
      })
    : [];
  const key = (e: { personId: string; partnerId: string | null }) => e.personId + "|" + (e.partnerId ?? "");
  const byKey = new Map<string, any[]>();
  for (const h of hist) byKey.set(key(h.entry), [...(byKey.get(key(h.entry)) ?? []), h]);
  const tags: Record<string, "pb" | "sb"> = {};
  for (const r of seg.results as any[]) {
    const list = byKey.get(key(r.entry)) ?? [];
    if (list.length < 2) continue;
    const mine = list.find((h) => h.id === r.id);
    if (!mine) continue;
    const bestAll = list.reduce((m, h) => (h.total > m.total ? h : m), list[0]);
    if (bestAll.id === r.id) {
      tags[r.id] = "pb";
      continue;
    }
    const season = mine.segment.event.competition.season;
    const inSeason = list.filter((h) => h.segment.event.competition.season === season);
    if (inSeason.length > 1 && inSeason.reduce((m, h) => (h.total > m.total ? h : m), inSeason[0]).id === r.id) tags[r.id] = "sb";
  }
  return { tags };
}

const personInclude = {
  event: { include: { competition: true } },
  partner: true,
  person: true,
  results: { include: { segment: true } },
} as const;

// Modalidad con la que se agrupa el perfil de un patinador o club. Los equipos (Show, Quartets,
// Precision) se separan además por categoría o tamaño ("Show · Small", "Quartets · Juniores"),
// porque sus puntuaciones no son comparables entre sí.
const TEAM_DISCIPLINES = ["Show", "Quartets", "Precision"];
export function modalityOf(e: { discipline?: string | null; category?: string | null }): string {
  const d = e.discipline ?? "Otros";
  if (!TEAM_DISCIPLINES.includes(d)) return d;
  const c = (e.category ?? "").trim();
  if (!c) return d;
  const key = c.toLowerCase();
  const label = /^junior/.test(key) ? "Juniores" : /^senior/.test(key) ? "Seniores" : /^cadet/.test(key) ? "Cadets" : c;
  // En Show, "Junior Groups" se llama así; Small/Large son los tamaños de grupo.
  return `${d} · ${d === "Show" && label === "Juniores" ? "Junior" : label}`;
}

async function _getPerson(id: string) {
  const person = await db.person.findUnique({ where: { id } });
  if (!person) return null;
  const [own, asPartner] = await Promise.all([
    db.entry.findMany({ where: { personId: id }, include: personInclude as any }),
    db.entry.findMany({ where: { partnerId: id }, include: personInclude as any }),
  ]);
  const entries = ([...own, ...asPartner] as any[])
    .map((e) => {
      const isPartner = e.partnerId === id;
      return {
        entryId: e.id as string,
        competitionId: e.event.competition.id as string,
        competition: e.event.competition.name as string,
        season: e.event.competition.season as string,
        date: (e.event.competition.startDate ?? null) as Date | null,
        eventId: e.event.id as string,
        event: e.event.name as string,
        category: (e.event.category ?? null) as string | null,
        discipline: (e.event.discipline ?? "Otros") as string,
        finalRank: e.finalRank as number | null,
        points: e.points as number | null,
        segRanks: (e.segRanks ?? null) as Record<string, number | { rank: number; total?: number }> | null,
        origin: originOf(e),
        partner: (isPartner ? e.person : e.partner) as { id: string; name: string } | null,
        results: [...e.results]
          .sort((a: any, b: any) => a.segment.order - b.segment.order || String(a.segment.name).localeCompare(String(b.segment.name)))
          .map((r: any) => ({
            id: r.id as string,
            segmentId: r.segmentId as string,
            segment: r.segment.name as string,
            rank: r.rank as number | null,
            tes: r.tes as number,
            pcs: r.pcs as number,
            ded: r.ded as number,
            total: r.total as number,
          })),
      };
    })
    .sort((a, b) => (b.date?.getTime() ?? 0) - (a.date?.getTime() ?? 0));

  // Participaciones sin clasificación oficial: se calcula con todos los participantes de esa prueba.
  const pending = entries.filter((e) => e.finalRank == null).map((e) => e.eventId);
  if (pending.length) {
    const all = (await db.entry.findMany({
      where: { eventId: { in: [...new Set(pending)] } },
      select: { id: true, eventId: true, finalRank: true, points: true, results: { select: { total: true } } },
    })) as any[];
    const byEvent = new Map<string, any[]>();
    for (const x of all) byEvent.set(x.eventId, [...(byEvent.get(x.eventId) ?? []), x]);
    const eff = new Map<string, { finalRank: number | null; points: number | null }>();
    for (const list of byEvent.values()) for (const x of effectiveFinal(list)) eff.set(x.id, { finalRank: x.finalRank, points: x.points });
    for (const e of entries) {
      const v = eff.get(e.entryId);
      if (v && e.finalRank == null) {
        e.finalRank = v.finalRank;
        e.points = v.points;
      }
    }
  }
  return { person, entries };
}

// Estadísticas por elemento a partir del detalle de todos sus resultados.
export type ElementGroup =
  | "Saltos"
  | "Saltos por tipo"
  | "Piruetas"
  | "Piruetas por posición"
  | "Pasos y secuencias"
  | "Elevaciones"
  | "Otros";

export interface ElementStat {
  key: string;
  group: ElementGroup;
  n: number;
  positive: number; // QOE > 0
  neutral: number; // QOE = 0
  negative: number; // QOE < 0
  falls: number; // elementos con -3 de TODOS los jueces (= caída)
  under: number; // saltos con < (under-rotated)
  half: number; // saltos con << (half-rotated)
  down: number; // saltos con <<< (downgraded)
  combo: number; // saltos: veces que iba dentro de una combinación
  posN: number; // piruetas completas: posiciones totales
  noLevel: number; // posiciones sin nivel (NL)
  levels: Record<string, number>; // nivel (B, 1, 2, 3, 4) -> veces
  sumQoe: number;
  qoeN: number; // veces con QOE conocido
  markSum: number; // suma de la nota media de los jueces (escala -3..+3) de cada vez
  markN: number;
}

const groupOf = (type: string): ElementGroup => {
  if (/jump/i.test(type)) return "Saltos";
  if (/spin/i.test(type)) return "Piruetas";
  if (/lift|spiral/i.test(type)) return "Elevaciones";
  if (/step|sequence|traveling|pattern|choreo/i.test(type)) return "Pasos y secuencias";
  return "Otros";
};

export const TOTAL_SPINS = "Todas las piruetas";

// Nota media de los jueces (escala -3..+3) de un elemento: las notas van en las
// filas (saltos, pasos) o en la cabecera del elemento (piruetas).
function elementMark(e: any, rows: any[]): number | null {
  const nums: number[] = [];
  for (const x of rows) if (Array.isArray(x.judges)) for (const j of x.judges) if (typeof j === "number") nums.push(j);
  if (!nums.length && Array.isArray(e.judges)) for (const j of e.judges) if (typeof j === "number") nums.push(j);
  return nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : null;
}

// Marcas de rotación pegadas al código del salto ("3Lz<", "3Lz<<", "3Lz<<<"; la "q" no existe en ruedas). Ya tienen sus propias columnas
// (<, <<, <<<), así que no deben crear un salto distinto: "3Lz" y "3Lz<" son el mismo salto.
const ROT_MARKS = /\s*[<>]+\s*$/;
const jumpBase = (code: unknown) => String(code ?? "").trim().replace(ROT_MARKS, "");
const jumpMarks = (x: any) => String(x?.marks || "") + (String(x?.code ?? "").trim().match(ROT_MARKS)?.[0] ?? "");

const SPIN_FAMILY: Record<string, string> = { Upr: "U", Sit: "S", Inv: "In", Bro: "Br" };
const isNoLevel = (code: unknown) => /^(NL|No [Ll]evel)/.test(String(code));

// Quita prefijos "No Level"/"NL" y unifica nombres largos de piruetas (NLSit -> S).
function spinFamily(code: string) {
  // Primero se quita "No Level"/"NL" (viene como "No LevelNLSit") y luego los
  // símbolos pegados ("U %+B"); si se cortase antes por el espacio quedaría "No".
  const rest = code.replace(/^(No [Ll]evel)?(NL)?/, "").trim().split(" ")[0] || code.split(" ")[0];
  return SPIN_FAMILY[rest] ?? rest;
}

// Nivel que lleva el código al final: ClSq3 -> 3, ChStB -> B, NLTr -> NL.
function levelOf(code: string): { family: string; level: string | null } {
  if (/^NL/.test(code) || /^No [Ll]evel/.test(code)) return { family: code.replace(/^(No [Ll]evel)?NL/, "") || code, level: "NL" };
  const m = code.match(/^(.*?)(?:L)?([1-4]|B)$/);
  if (m && m[1]) return { family: m[1], level: m[2] };
  return { family: code, level: null };
}

export interface ElementFilter {
  season?: string;
  category?: string;
  competitionId?: string;
}

async function _getElementStats(id: string, discipline?: string, filter?: ElementFilter) {
  const person = await db.person.findUnique({ where: { id } });
  if (!person) return null;
  // Cada modalidad (Free Skating, Solo Dance, Parejas…) se calcula por separado.
  const discName = discipline ? discipline.split(" · ")[0] : "";
  // Filtros opcionales (comparador): temporada, categoría y competición.
  const ev: Record<string, unknown> = {};
  if (discName) ev.discipline = discName === "Otros" ? null : discName;
  if (filter?.category) ev.category = filter.category;
  if (filter?.competitionId) ev.competitionId = filter.competitionId;
  if (filter?.season) ev.competition = { season: filter.season };
  const disc = Object.keys(ev).length ? { event: ev } : {};
  const results = await db.segmentResult.findMany({
    where: { entry: { OR: [{ personId: id }, { partnerId: id }], ...disc } },
    select: { detail: true },
  });
  const map = new Map<string, ElementStat>();
  const stat = (group: ElementGroup, key: string) => {
    const k = group + "|" + key;
    let st = map.get(k);
    if (!st) {
      st = {
        key, group, n: 0, positive: 0, neutral: 0, negative: 0, falls: 0, under: 0, half: 0, down: 0,
        combo: 0, posN: 0, noLevel: 0, levels: {}, sumQoe: 0, qoeN: 0, markSum: 0, markN: 0,
      };
      map.set(k, st);
    }
    return st;
  };
  const addQoe = (st: ElementStat, q: number | null) => {
    if (q == null) return;
    st.qoeN++;
    st.sumQoe += q;
    if (q > 0) st.positive++;
    else if (q < 0) st.negative++;
    else st.neutral++;
  };
  const addMark = (st: ElementStat, m: number | null) => {
    if (m == null) return;
    st.markSum += m;
    st.markN++;
  };
  const meanQ = (rows: any[]) => {
    const qs = rows.map((x) => x.qoe).filter((v) => typeof v === "number") as number[];
    return qs.length ? qs.reduce((a, b) => a + b, 0) / qs.length : null;
  };
  const addMarks = (st: ElementStat, marks: string) => {
    if (marks.includes("<<<")) st.down++;
    else if (marks.includes("<<")) st.half++;
    else if (marks.includes("<")) st.under++;
  };
  // Caída: todos los jueces ponen -3 al elemento (en el acta coincide con la
  // deducción "Falls"). Las notas van en la fila (saltos, pasos) o en la
  // cabecera del elemento (piruetas).
  const isFall = (v: unknown) => Array.isArray(v) && v.length > 0 && v.every((j) => typeof j === "number" && j <= -3);

  for (const r of results as { detail: any }[]) {
    const els = r.detail?.elements;
    if (!Array.isArray(els)) continue;
    for (const e of els) {
      const rows: any[] = e.rows || [];
      if (!rows.length) continue;
      const group = groupOf(String(e.type || ""));
      const fellEl = isFall(e.judges) || rows.some((x) => isFall(x.judges));

      if (group === "Saltos") {
        // Elemento completo (4Lz+3T): falls/marcas si cualquiera de sus saltos los tiene.
        const st = stat("Saltos", rows.map((x) => jumpBase(x.code)).join("+"));
        st.n++;
        addQoe(st, meanQ(rows));
        for (const x of rows) addMarks(st, jumpMarks(x));
        if (fellEl) st.falls++;
        addMark(st, elementMark(e, rows));
        // Cada salto por separado (una fila de la combinación = un salto).
        for (const x of rows) {
          // "NJ" (no jump) es un enlace de la combinación: sale en el elemento completo, pero no es un salto suelto.
          if (/^NJ\b/i.test(String(x.code).trim())) continue;
          const sj = stat("Saltos por tipo", jumpBase(x.code));
          sj.n++;
          if (rows.length > 1) sj.combo++;
          addMarks(sj, jumpMarks(x));
          if (isFall(x.judges) || (rows.length === 1 && isFall(e.judges))) sj.falls++;
          addQoe(sj, typeof x.qoe === "number" ? x.qoe : null);
          addMark(sj, elementMark(e, [x]));
        }
      } else if (group === "Piruetas") {
        const chain = rows.map((x) => spinFamily(String(x.code))).join("+");
        const nl = rows.filter((x) => isNoLevel(x.code)).length;
        const mark = elementMark(e, rows);
        for (const st of [stat("Piruetas", chain), stat("Piruetas", TOTAL_SPINS)]) {
          st.n++;
          st.posN += rows.length;
          st.noLevel += nl;
          if (fellEl) st.falls++;
          addQoe(st, meanQ(rows));
          addMark(st, mark);
        }
        for (const x of rows) {
          const sp = stat("Piruetas por posición", spinFamily(String(x.code)));
          sp.n++;
          if (isNoLevel(x.code)) sp.noLevel++;
          addQoe(sp, typeof x.qoe === "number" ? x.qoe : null);
          addMark(sp, mark);
        }
      } else {
        for (const x of rows) {
          const { family, level } = levelOf(String(x.code));
          const st = stat(group, family);
          st.n++;
          if (fellEl) st.falls++;
          addMark(st, elementMark(e, [x]));
          if (level) st.levels[level] = (st.levels[level] || 0) + 1;
          addQoe(st, typeof x.qoe === "number" ? x.qoe : null);
        }
      }
    }
  }
  const stats = Array.from(map.values()).sort(
    (a, b) => (a.key === TOTAL_SPINS ? -1 : b.key === TOTAL_SPINS ? 1 : 0) || b.n - a.n || a.key.localeCompare(b.key)
  );
  return { person, stats };
}

// ── Jueces ────────────────────────────────────────────────────────────────
export interface PanelJudge {
  n: number;
  role: string;
  country: string;
  name: string;
}

import { judgeKey, buildJudgeCanon } from "@/lib/judgeScores";
import { unstable_cache } from "next/cache";

// Caché de datos (7 días): los resultados solo cambian cuando se importan actas, así que no hace falta
// consultar la base de datos en cada visita. unstable_cache serializa a JSON; se revive las fechas.
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;
function revive(v: any): any {
  if (v instanceof Date) return v; // en el primer cálculo (sin caché) llegan fechas reales
  if (typeof v === "string" && ISO.test(v)) return new Date(v);
  if (Array.isArray(v)) return v.map(revive);
  if (v && typeof v === "object") {
    const o: any = {};
    for (const k in v) o[k] = revive(v[k]);
    return o;
  }
  return v;
}
function cached<A extends any[], R>(name: string, fn: (...a: A) => Promise<R>): (...a: A) => Promise<R> {
  const c = unstable_cache(async (...a: A) => fn(...a), ["scores", name], { revalidate: 604800, tags: ["scores"] });
  return async (...a: A) => revive(await c(...a)) as R;
}


async function allPanels() {
  const all = await db.segment.findMany({
    select: { id: true, judges: true, event: { select: { competitionId: true } } },
  });
  const segs = (all as any[]).filter((s) => Array.isArray(s.judges) && s.judges.length);
  const list = (segs as any[]).flatMap((s) => ((s.judges ?? []) as PanelJudge[]).map((j) => ({ name: j.name, country: j.country })));
  return { segs: segs as any[], canon: buildJudgeCanon(list) };
}

async function _getJudges() {
  const { segs, canon } = await allPanels();
  const map = new Map<string, { key: string; names: Map<string, number>; country: string; segments: number; comps: Set<string> }>();
  for (const s of segs) {
    for (const j of (s.judges ?? []) as PanelJudge[]) {
      const slug = judgeKey(j.name);
      const key = canon.get(slug) ?? slug;
      const cur = map.get(key) ?? { key, names: new Map(), country: j.country, segments: 0, comps: new Set<string>() };
      cur.names.set(j.name, (cur.names.get(j.name) ?? 0) + 1);
      if (j.n > 0) cur.segments++;
      cur.comps.add(s.event.competitionId);
      map.set(key, cur);
    }
  }
  return [...map.values()]
    .map((j) => ({
      key: j.key,
      name: [...j.names.entries()].sort((a, b) => b[1] - a[1] || b[0].length - a[0].length)[0][0],
      country: j.country,
      segments: j.segments,
      comps: j.comps.size,
    }))
    .sort((a, b) => b.segments - a.segments || a.name.localeCompare(b.name));
}

// Segmentos en los que ha puntuado un juez (con resultados y panel).
async function _getJudgeSegments(key: string) {
  const { segs: panels, canon } = await allPanels();
  const target = canon.get(key) ?? key;
  const ids = panels
    .filter((s) => ((s.judges ?? []) as PanelJudge[]).some((x) => (canon.get(judgeKey(x.name)) ?? judgeKey(x.name)) === target))
    .map((s) => s.id as string);
  const segs = await db.segment.findMany({
    where: { id: { in: ids } },
    include: {
      event: { include: { competition: true } },
      results: { include: { entry: { include: { person: true, partner: true } } }, orderBy: [{ rank: "asc" }] },
    },
  });
  const out: { seg: any; n: number; judge: PanelJudge }[] = [];
  const names = new Map<string, number>();
  for (const s of segs as any[]) {
    const j = ((s.judges ?? []) as PanelJudge[]).find((x) => {
      const slug = judgeKey(x.name);
      return (canon.get(slug) ?? slug) === target;
    });
    if (j) {
      out.push({ seg: s, n: j.n, judge: j });
      names.set(j.name, (names.get(j.name) ?? 0) + 1);
    }
  }
  out.sort((a, b) => (b.seg.event.competition.startDate?.getTime?.() ?? 0) - (a.seg.event.competition.startDate?.getTime?.() ?? 0));
  const name = [...names.entries()].sort((a, b) => b[1] - a[1] || b[0].length - a[0].length)[0]?.[0] ?? "";
  return { name, country: out[0]?.judge.country ?? "", items: out };
}

export const getSeasons = cached("getSeasons", _getSeasons);
export const getCompetitionsBySeason = cached("getCompetitionsBySeason", _getCompetitionsBySeason);
export const getSeasonEvents = cached("getSeasonEvents-v1", _getSeasonEvents);
export const searchPeople = cached("searchPeople", _searchPeople);
export const getCompetition = cached("getCompetition", _getCompetition);
export const getEvent = cached("getEvent", _getEvent);
export const getSegment = cached("getSegment", _getSegment);
export const getSegmentMarks = cached("getSegmentMarks-v2", _getSegmentMarks);
export const getPerson = cached("getPerson-v2", _getPerson);
export const getElementStats = cached("getElementStats", _getElementStats);
export const getJudges = cached("getJudges", _getJudges);
export const getJudgeSegments = cached("getJudgeSegments", _getJudgeSegments);

// ---------- Rankings (/scores/top) ----------
export interface TopParams {
  discs: string[];
  genders: string[]; // "MEN" | "LADIES" | "NONE"
  cats: string[]; // texto de categoría | "NONE"
  circuits: string[];
  kinds: string[]; // tipo de competición (worlds, euro, series, national…) deducido del nombre
  cid: string; // id de una competición concreta ("" = todas)
  countries: string[]; // códigos IOC
  comp: string; // texto contenido en el nombre de la competición
  skater: string; // texto contenido en el nombre del patinador/pareja
  from: string;
  to: string;
  metric: "short" | "long" | "combined";
  stat: "total" | "tes" | "pcs";
  unique: boolean; // solo la mejor marca de cada patinador
  limit: number;
}

async function _getTopOptions() {
  const rows = await db.event.findMany({ select: { competitionId: true, discipline: true, gender: true, category: true } });
  const comps = (await db.competition.findMany({ select: { id: true, name: true, season: true, circuit: true } })) as any[];
  const uniq = (xs: (string | null)[]) => Array.from(new Set(xs.filter((x): x is string => !!x))).sort((a, b) => a.localeCompare(b));
  const ent = await db.entry.findMany({ select: { country: true }, distinct: ["country"] });
  const disciplines = uniq(rows.map((r: any) => r.discipline));
  const categories = uniq(rows.map((r: any) => r.category));
  const compList = comps.map((c) => ({ id: c.id as string, n: c.name as string, s: c.season as string, c: (c.circuit ?? "") as string }));
  const compIdx = new Map(compList.map((c, i) => [c.id, i]));
  // Combinaciones (competición, modalidad, género, categoría) que existen de verdad. Con ellas los filtros
  // del navegador ocultan lo que no tiene datos. Formato compacto: [compIdx, discIdx, gender(0 MEN,1 LADIES,2 sin género), catIdx(-1 sin categoría)].
  const seen = new Set<string>();
  const facets: number[][] = [];
  for (const r of rows as any[]) {
    const ci = compIdx.get(r.competitionId);
    if (ci == null) continue;
    const di = disciplines.indexOf(r.discipline);
    const g = r.gender === "MEN" ? 0 : r.gender === "LADIES" ? 1 : 2;
    const cat = r.category ? categories.indexOf(r.category) : -1;
    const k = `${ci}|${di}|${g}|${cat}`;
    if (seen.has(k)) continue;
    seen.add(k);
    facets.push([ci, di, g, cat]);
  }
  return {
    disciplines,
    categories,
    seasons: uniq(compList.map((c) => c.s)),
    circuits: uniq(compList.map((c) => c.c)),
    countries: uniq(ent.map((e: any) => e.country)),
    hasNoGender: (rows as any[]).some((r) => !r.gender),
    hasNoCategory: (rows as any[]).some((r) => !r.category),
    comps: compList,
    facets,
  };
}

// Ids de las competiciones de los tipos pedidos (deducidos del nombre).
async function idsOfKinds(kinds: string[]): Promise<string[]> {
  const all = (await db.competition.findMany({ select: { id: true, name: true } })) as any[];
  return all.filter((c) => kinds.includes(compKind(c.name))).map((c) => c.id as string);
}
function compWhere(p: { from: string; to: string; circuits: string[]; comp: string; cid: string }, kindIds: string[] | null) {
  return {
    season: { gte: p.from, lte: p.to },
    ...(p.cid ? { id: p.cid } : kindIds ? { id: { in: kindIds } } : {}),
    ...(p.circuits.length ? { circuit: { in: p.circuits } } : {}),
    ...(p.comp ? { name: { contains: p.comp, mode: "insensitive" } } : {}),
  };
}

function orNull(field: string, values: string[]) {
  if (!values.length) return {};
  const real = values.filter((v) => v !== "NONE");
  const ors: any[] = [];
  if (real.length) ors.push({ [field]: { in: real } });
  if (values.includes("NONE")) ors.push({ [field]: null });
  return { OR: ors };
}

async function _getTop(p: TopParams) {
  const kindIds = p.kinds.length ? await idsOfKinds(p.kinds) : null;
  const evWhere: any = {
    competition: compWhere(p, kindIds),
    ...(p.discs.length ? { discipline: { in: p.discs } } : {}),
    AND: [orNull("gender", p.genders), orNull("category", p.cats)],
  };
  const sk = normalizeName(p.skater || "");
  const entryWhere: any = {
    ...(p.countries.length ? { country: { in: p.countries } } : {}),
    ...(sk
      ? { OR: [{ person: { normName: { contains: sk } } }, { partner: { normName: { contains: sk } } }] }
      : {}),
  };
  const eventSel = {
    select: {
      id: true, name: true, discipline: true, gender: true, category: true,
      competition: { select: { id: true, name: true, season: true } },
    },
  };
  const entrySel = {
    select: {
      id: true, country: true, club: true,
      person: { select: { id: true, name: true } },
      partner: { select: { id: true, name: true } },
    },
  };
  type Row = { value: number; entry: any; event: any; segment: string | null; segmentId: string | null; date: Date | null };
  // Un patinador/pareja solo una vez (su mejor marca). La clave es la persona principal + pareja.
  const dedupe = (rows: Row[]) => {
    const seen = new Set<string>();
    return rows.filter((r) => {
      const k = `${r.entry.person.id}|${r.entry.partner?.id ?? ""}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  };
  let rows: Row[];
  if (p.metric === "combined") {
    const entries = (await db.entry.findMany({
      where: { event: evWhere, ...entryWhere },
      select: { ...entrySel.select, eventId: true, points: true, event: eventSel, results: { select: { total: true } } },
    })) as any[];
    rows = entries
      .map((e) => {
        const sum = e.results.length ? e.results.reduce((a: number, r: any) => a + r.total, 0) : null;
        return { value: (e.points ?? sum) as number, entry: e, event: e.event, segment: null, segmentId: null, date: null } as Row;
      })
      .filter((r) => r.value != null && r.value > 0)
      .sort((a, b) => b.value - a.value);
  } else {
    const rs = (await db.segmentResult.findMany({
      where: { segment: { order: p.metric === "short" ? 1 : 2, event: evWhere }, entry: entryWhere },
      orderBy: { [p.stat]: "desc" },
      ...(p.unique ? {} : { take: p.limit }),
      select: {
        total: true, tes: true, pcs: true,
        entry: entrySel,
        segment: { select: { id: true, name: true, date: true, event: eventSel } },
      },
    })) as any[];
    rows = rs.map((r) => ({
      value: r[p.stat] as number,
      entry: r.entry,
      event: r.segment.event,
      segment: r.segment.name as string,
      segmentId: r.segment.id as string,
      date: r.segment.date as Date | null,
    }));
  }
  return (p.unique ? dedupe(rows) : rows).slice(0, p.limit);
}

export const getTopOptions = cached("getTopOptions-v3", _getTopOptions);
export const getTop = cached("getTop-v3", _getTop);

// ---------- Récords de elementos (/scores/records) ----------
export interface RecordParams {
  discs: string[];
  genders: string[];
  cats: string[];
  circuits: string[];
  kinds: string[];
  cid: string;
  countries: string[];
  comp: string;
  skater: string;
  from: string;
  to: string;
  group: string; // "all" | "g:Saltos" | "g:Piruetas"... (grupo) | "t:ComboJump"... (tipo exacto del acta)
  element: string; // texto contenido en el código (3Lz, 4T...)
  unique: boolean;
  limit: number;
}

async function _getRecords(p: RecordParams) {
  const kindIds = p.kinds.length ? await idsOfKinds(p.kinds) : null;
  const evWhere: any = {
    competition: compWhere(p, kindIds),
    ...(p.discs.length ? { discipline: { in: p.discs } } : {}),
    AND: [orNull("gender", p.genders), orNull("category", p.cats)],
  };
  const sk = normalizeName(p.skater || "");
  const entryWhere: any = {
    ...(p.countries.length ? { country: { in: p.countries } } : {}),
    ...(sk ? { OR: [{ person: { normName: { contains: sk } } }, { partner: { normName: { contains: sk } } }] } : {}),
  };
  const rs = (await db.segmentResult.findMany({
    where: { segment: { event: evWhere }, entry: entryWhere },
    select: {
      detail: true,
      entry: {
        select: {
          id: true, country: true, club: true,
          person: { select: { id: true, name: true } },
          partner: { select: { id: true, name: true } },
        },
      },
      segment: {
        select: {
          id: true, name: true, date: true,
          event: { select: { id: true, name: true, competition: { select: { id: true, name: true, season: true } } } },
        },
      },
    },
  })) as any[];

  const needle = (p.element || "").trim().toLowerCase();
  const types = new Map<string, number>(); // tipos de elemento presentes (con el resto de filtros aplicados)
  const all: { value: number; base: number; code: string; group: string; type: string; entry: any; segment: any }[] = [];
  for (const r of rs) {
    const els = r.detail?.elements;
    if (!Array.isArray(els)) continue;
    for (const e of els) {
      const rows: any[] = e.rows || [];
      if (!rows.length) continue;
      // El tipo del acta no es fiable (a veces una combinación sale como "Spin"): se decide por el nº de filas.
      let type = String(e.type || "").trim() || "Otros";
      if (/^(Combo)?Spin$/i.test(type)) type = rows.length > 1 ? "ComboSpin" : "Spin";
      else if (/^(Combo)?Jump$/i.test(type)) type = rows.length > 1 ? "ComboJump" : "Jump";
      const group = groupOf(type);
      types.set(type, (types.get(type) ?? 0) + 1);
      if (p.group.startsWith("g:") && group !== p.group.slice(2)) continue;
      if (p.group.startsWith("t:") && type !== p.group.slice(2)) continue;
      const code = rows.map((x) => cleanCode(String(x.code)) + String(x.marks || "")).join("+");
      if (needle && !code.toLowerCase().includes(needle)) continue;
      const value = rows.reduce((a, x) => a + (typeof x.score === "number" ? x.score : 0), 0);
      const base = rows.reduce((a, x) => a + (typeof x.base === "number" ? x.base : 0), 0);
      if (value <= 0) continue;
      all.push({ value, base, code, group, type, entry: r.entry, segment: r.segment });
    }
  }
  all.sort((a, b) => b.value - a.value);
  let out = all;
  if (p.unique) {
    const seen = new Set<string>();
    out = all.filter((x) => {
      const k = `${x.entry.person.id}|${x.entry.partner?.id ?? ""}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  }
  const rowsOut = out.slice(0, p.limit).map((x) => ({
    value: Math.round(x.value * 100) / 100,
    base: Math.round(x.base * 100) / 100,
    code: x.code,
    group: x.group,
    type: x.type,
    entry: x.entry,
    segmentId: x.segment.id as string,
    segmentName: x.segment.name as string,
    date: x.segment.date as Date | null,
    event: x.segment.event,
  }));
  return { rows: rowsOut, types: Array.from(types, ([type, n]) => ({ type, n })).sort((a, b) => b.n - a.n) };
}

export const getRecords = cached("getRecords-v5", _getRecords);
