// Datos del "Recap" de un patinador (o pareja) para una temporada: lo que se dibuja en las láminas
// descargables de /scores/p/[id]/recap. Solo lee la base de datos de Scores.
import { scoresDb as db } from "@/lib/scoresDb";
import { getPerson, modalityOf } from "@/lib/scoresQueries";
import { cleanCode } from "@/lib/elementCode";
import { normalizeName } from "@/lib/normalizeName";
import { RECAP_YEARS } from "@/lib/recapConfig";
import { unstable_cache } from "next/cache";

export interface RecapItem {
  code: string; // código del elemento (p. ej. 3Lz+3T)
  score: number; // puntuación del elemento
  goe: number; // puntos de GOE (score - base)
  competition: string;
  segment: string;
}

export interface RecapData {
  person: { id: string; name: string; country: string | null };
  partner: string | null;
  year: string;
  modality: string;
  discipline: string;
  years: string[];
  modalities: string[];
  competitions: { competition: string; date: string | null; event: string; rank: number | null; total: number | null }[];
  nSegments: number;
  golds: number;
  silvers: number;
  bronzes: number;
  bestTotal: { total: number; competition: string; event: string; rank: number | null } | null;
  // Mejor puntuación de cada programa (corto y libre; estilo y libre en danza), en el orden en que se patinan.
  bestSegments: { total: number; segment: string; competition: string; rank: number | null }[];
  groups: { key: string; item: RecapItem }[];
  components: { name: string; avg: number; best: number }[];
}

// Temporadas con Recap (ver recapConfig.ts).
export { RECAP_YEARS };

const TEAM = ["Show", "Quartets", "Precision"];
const r2 = (n: number) => Math.round(n * 100) / 100;

// Patinaje libre / inline: saltos, trompos y secuencias.
function classifyFree(type: string, rows: any[]): string | null {
  const names = rows.map((x) => String(x.name || "")).join(" ");
  const real = rows.filter((x) => !/^NJ\b/i.test(String(x.code).trim()));
  if (/choreo/i.test(names) || /choreo/i.test(type)) return "choreo";
  if (/cluster/i.test(names)) return null;
  if (/jump/i.test(type)) return real.length > 1 || /combo/i.test(type) ? "comboJump" : "jump";
  if (/spin/i.test(type)) return rows.length > 1 || /combo/i.test(type) ? "comboSpin" : "spin";
  if (/foot/i.test(names + type) || /step/i.test(type)) return "footwork";
  return null;
}

// Danza y parejas (mismos grupos que scores/recap-elements.mjs).
function classifyOther(discipline: string, type: string, name: string, code: string): string | null {
  const n = name;
  if (discipline === "Couple Dance") {
    if (/choreo/i.test(n)) return "Choreo";
    if (type === "Pattern Sequence") return "Pattern";
    if (type === "Lift") return "Lift";
    if (/cluster/i.test(n)) return "Cluster";
    if (/no\s*hold/i.test(n)) return "No hold seq";
    if (/hold/i.test(n)) return "Hold seq";
    if (type === "Dance Traveling" || /travel/i.test(n)) return "Traveling";
    return null;
  }
  if (discipline === "Solo Dance") {
    if (type === "Pattern Sequence") return "Pattern";
    if (type === "Dance Traveling" || /travel/i.test(n)) return "Traveling";
    if (/choreo/i.test(n)) return "Choreo";
    if (/cluster/i.test(n)) return "Cluster";
    if (/art(istic)?\s*seq/i.test(n)) return "Art seq";
    if (/foot/i.test(n)) return "Footwork";
    if (/dance\s*step/i.test(n)) return "Dance step seq";
    return null;
  }
  if (discipline === "Pairs") {
    if (type === "Step Sequence") return /choreo/i.test(n) ? "Choreo" : "Footwork";
    if (type === "Spiral") return /death/i.test(n) || /^DS/i.test(code) ? "Death spiral" : null;
    if (/twist/i.test(n) || /^\d?Tw/i.test(code)) return "Twist";
    if (/throw/i.test(n)) return "Throw jump";
    if (type === "Jump" || type === "ComboJump") return "Side by side jump";
    if (type === "Lift" || type === "ComboLift") return "Lift";
    if (type === "Spin" || type === "ComboSpin") return "Spin";
  }
  return null;
}

const ORDER: Record<string, string[]> = {
  free: ["jump", "comboJump", "spin", "comboSpin", "footwork", "choreo"],
  "Solo Dance": ["Pattern", "Traveling", "Dance step seq", "Footwork", "Art seq", "Cluster", "Choreo"],
  "Couple Dance": ["Pattern", "Lift", "Cluster", "Hold seq", "No hold seq", "Traveling", "Choreo"],
  Pairs: ["Death spiral", "Twist", "Throw jump", "Side by side jump", "Lift", "Spin", "Footwork", "Choreo"],
};

async function _getRecap(id: string, year?: string, disc?: string): Promise<RecapData | null> {
  const data = await getPerson(id);
  if (!data) return null;
  const { person, entries: all } = data;

  // Solo cuentan las participaciones de temporadas con Recap.
  const recapEntries = all.filter((e) => RECAP_YEARS.includes(e.season));
  const counts = new Map<string, number>();
  for (const e of recapEntries) counts.set(modalityOf(e), (counts.get(modalityOf(e)) ?? 0) + 1);
  const modalities = [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([k]) => k);
  if (!modalities.length) return null;
  const modality = disc && modalities.includes(disc) ? disc : modalities[0];
  const ofMod = recapEntries.filter((e) => modalityOf(e) === modality);
  const years = Array.from(new Set(ofMod.map((e) => e.season))).sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));
  const y = year && years.includes(year) ? year : years[0];
  const sel = ofMod.filter((e) => e.season === y).sort((a, b) => (a.date?.getTime() ?? 0) - (b.date?.getTime() ?? 0));
  const discipline = sel[0]?.discipline ?? "";

  const placing = (e: (typeof sel)[number]) => e.finalRank ?? (e.results.length === 1 ? e.results[0].rank : null);
  const entryTotal = (e: (typeof sel)[number]) => (e.points != null ? e.points : e.results.length ? r2(e.results.reduce((a: number, r: { total: number }) => a + r.total, 0)) : null);

  const competitions = sel.map((e) => ({
    competition: e.competition,
    date: e.date ? e.date.toISOString() : null,
    event: e.event,
    rank: placing(e),
    total: entryTotal(e),
  }));
  const medals = (n: number) => sel.filter((e) => placing(e) === n).length;

  let bestTotal: RecapData["bestTotal"] = null;
  const segBest = new Map<string, { total: number; segment: string; competition: string; rank: number | null; idx: number }>();
  let nSegments = 0;
  for (const e of sel) {
    const t = entryTotal(e);
    if (t != null && (!bestTotal || t > bestTotal.total)) bestTotal = { total: t, competition: e.competition, event: e.event, rank: placing(e) };
    e.results.forEach((r: { total: number; segment: string; rank: number | null }, idx: number) => {
      nSegments++;
      const cur = segBest.get(r.segment);
      if (!cur) segBest.set(r.segment, { total: r.total, segment: r.segment, competition: e.competition, rank: r.rank, idx });
      else {
        cur.idx = Math.min(cur.idx, idx);
        if (r.total > cur.total) Object.assign(cur, { total: r.total, competition: e.competition, rank: r.rank });
      }
    });
  }

  // Elementos y componentes (detalle de cada programa).
  const groupsBest = new Map<string, RecapItem>();
  const comp = new Map<string, { sum: number; n: number; best: number }>();
  const ids = sel.map((e) => e.entryId);
  const compOf = new Map(sel.map((e) => [e.entryId, e.competition]));
  const isTeam = TEAM.some((t) => modality.startsWith(t));
  if (ids.length && !isTeam) {
    const rows: any[] = await db.segmentResult.findMany({
      where: { entryId: { in: ids } },
      select: { entryId: true, detail: true, segment: { select: { name: true } } },
    });
    const freeStyle = discipline === "Free Skating" || discipline === "Inline Free Skating";
    for (const r of rows) {
      const d: any = r.detail;
      for (const c of Array.isArray(d?.components) ? d.components : []) {
        const v = Number(c?.score);
        if (!c?.name || !Number.isFinite(v)) continue;
        const k = String(c.name).trim();
        const cur = comp.get(k) ?? { sum: 0, n: 0, best: 0 };
        cur.sum += v;
        cur.n += 1;
        cur.best = Math.max(cur.best, v);
        comp.set(k, cur);
      }
      for (const el of Array.isArray(d?.elements) ? d.elements : []) {
        const rws = (el.rows || []).filter((x: any) => x && typeof x.score === "number" && x.code !== "NJ");
        if (!rws.length) continue;
        const type = String(el.type || "");
        const code = rws.map((x: any) => cleanCode(String(x.code || ""))).filter(Boolean).join("+");
        const name = rws.map((x: any) => String(x.name || "")).join(" + ");
        const key = freeStyle ? classifyFree(type, rws) : classifyOther(discipline, type, name, String(rws[0].code || ""));
        if (!key) continue;
        const score = r2(rws.reduce((a: number, x: any) => a + x.score, 0));
        const base = r2(rws.reduce((a: number, x: any) => a + (x.base || 0), 0));
        const prev = groupsBest.get(key);
        if (!prev || score > prev.score) {
          groupsBest.set(key, { code: code || name || "?", score, goe: r2(score - base), competition: compOf.get(r.entryId) ?? "", segment: r.segment.name });
        }
      }
    }
  }
  const order = ORDER[freeOrOther(discipline)] ?? [];
  const groups = order.filter((k) => groupsBest.has(k)).map((k) => ({ key: k, item: groupsBest.get(k)! }));
  const components = [...comp.entries()]
    .map(([name, v]) => ({ name, avg: r2(v.sum / v.n), best: r2(v.best) }))
    .sort((a, b) => b.avg - a.avg);

  // Pareja más habitual del año (Pairs / Couple Dance).
  const pc = new Map<string, number>();
  for (const e of sel) if (e.partner) pc.set(e.partner.name, (pc.get(e.partner.name) ?? 0) + 1);
  const partner = [...pc.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;

  return {
    person: { id: person.id, name: person.name, country: person.country ?? null },
    partner,
    year: y,
    modality,
    discipline,
    years,
    modalities,
    competitions,
    nSegments,
    golds: medals(1),
    silvers: medals(2),
    bronzes: medals(3),
    bestTotal,
    bestSegments: [...segBest.values()].sort((a, b) => a.idx - b.idx || a.segment.localeCompare(b.segment)).slice(0, 2).map(({ idx, ...v }) => v),
    groups,
    components,
  };
}

function freeOrOther(discipline: string) {
  return discipline === "Free Skating" || discipline === "Inline Free Skating" ? "free" : discipline;
}

// Buscador del banner del Recap: solo personas con participaciones en temporadas con Recap.
async function _searchRecapPeople(q: string) {
  const norm = normalizeName(q || "");
  if (norm.length < 2) return [];
  const inYears = { event: { competition: { season: { in: RECAP_YEARS } } } };
  const rows: any[] = await db.person.findMany({
    where: {
      AND: [
        { OR: [{ normName: { contains: norm } }, { aliases: { some: { alias: { contains: norm } } } }] },
        { OR: [{ entries: { some: inYears } }, { partnerEntries: { some: inYears } }] },
      ],
    },
    take: 60,
    orderBy: { name: "asc" },
    include: { _count: { select: { entries: true, partnerEntries: true } } },
  });
  return rows.map((p) => ({ id: p.id as string, name: p.name as string, country: (p.country ?? null) as string | null, n: (p._count.entries + p._count.partnerEntries) as number }));
}

// Caché de datos (7 días, misma etiqueta "scores" que el resto: se limpia con /api/scores/revalidate).
// Antes cada apertura del Recap y cada pulsación del buscador recalculaban todo en una función de Vercel.
// RecapData es JSON plano (las fechas ya van como texto ISO), así que no hace falta revivir fechas.
export const getRecap: (id: string, year?: string, disc?: string) => Promise<RecapData | null> = unstable_cache(
  _getRecap,
  ["scores", "recap"],
  { revalidate: 604800, tags: ["scores"] },
);
export const searchRecapPeople: (q: string) => ReturnType<typeof _searchRecapPeople> = unstable_cache(
  _searchRecapPeople,
  ["scores", "recap-search"],
  { revalidate: 604800, tags: ["scores"] },
);
