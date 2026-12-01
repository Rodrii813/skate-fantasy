import { scoresDb as db } from "@/lib/scoresDb";
import { normalizeName } from "@/lib/normalizeName";

export const originOf = (e: { country?: string | null; club?: string | null }) => e.country || e.club || "";

export async function getSeasons(): Promise<string[]> {
  const rows = await db.competition.findMany({ select: { season: true }, distinct: ["season"] });
  return rows.map((r: { season: string }) => r.season).sort((a: string, b: string) => b.localeCompare(a, undefined, { numeric: true }));
}

export async function getCompetitionsBySeason(season: string) {
  const comps = await db.competition.findMany({
    where: { season },
    orderBy: [{ startDate: "desc" }, { name: "asc" }],
    include: { _count: { select: { events: true } } },
  });
  return comps;
}

export async function searchPeople(q: string, country?: string) {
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

export async function getCompetition(id: string) {
  return db.competition.findUnique({
    where: { id },
    include: {
      events: {
        orderBy: { name: "asc" },
        include: {
          segments: { orderBy: { order: "asc" }, select: { id: true, name: true, order: true } },
          entries: {
            where: { finalRank: { not: null } },
            orderBy: { finalRank: "asc" },
            take: 3,
            include: { person: true, partner: true },
          },
          _count: { select: { entries: true } },
        },
      },
    },
  });
}

export async function getEvent(id: string) {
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
  const entries = [...event.entries].sort((a: any, b: any) => {
    if (a.finalRank != null && b.finalRank != null) return a.finalRank - b.finalRank;
    if (a.finalRank != null) return -1;
    if (b.finalRank != null) return 1;
    return sumTotal(b) - sumTotal(a);
  });
  return { ...event, entries };
}

export async function getSegment(id: string) {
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

const personInclude = {
  event: { include: { competition: true } },
  partner: true,
  person: true,
  results: { include: { segment: true } },
} as const;

export async function getPerson(id: string) {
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
        finalRank: e.finalRank as number | null,
        points: e.points as number | null,
        origin: originOf(e),
        partner: (isPartner ? e.person : e.partner) as { id: string; name: string } | null,
        results: [...e.results]
          .sort((a: any, b: any) => a.segment.order - b.segment.order)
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

export async function getElementStats(id: string) {
  const person = await db.person.findUnique({ where: { id } });
  if (!person) return null;
  const results = await db.segmentResult.findMany({
    where: { entry: { OR: [{ personId: id }, { partnerId: id }] } },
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
        const st = stat("Saltos", rows.map((x) => x.code).join("+"));
        st.n++;
        addQoe(st, meanQ(rows));
        for (const x of rows) addMarks(st, String(x.marks || ""));
        if (fellEl) st.falls++;
        addMark(st, elementMark(e, rows));
        // Cada salto por separado (una fila de la combinación = un salto).
        for (const x of rows) {
          const sj = stat("Saltos por tipo", String(x.code));
          sj.n++;
          if (rows.length > 1) sj.combo++;
          addMarks(sj, String(x.marks || ""));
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
