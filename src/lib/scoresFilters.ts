// Lógica común de los filtros de Rankings y Récords. Funciones puras (sirven en servidor y en cliente).

// ---------- Tipo de competición (se deduce del nombre; no hace falta tocar la base de datos) ----------
export type CompKind = "worlds" | "pan" | "euro" | "series" | "cupeu" | "cup" | "national" | "trofeo" | "other";

export function compKind(name: string): CompKind {
  const n = name.trim();
  if (/^(World Championships|World Skate Games)\b/i.test(n)) return "worlds"; // Mundiales (años impares) y WSG (años pares): mismo torneo
  if (/^Pan American/i.test(n)) return "pan";
  if (/^European (Show )?Championships/i.test(n)) return "euro";
  if (/^(AIS|AWC)\b/i.test(n)) return "series";
  if (/^Cup of Europe/i.test(n)) return "cupeu";
  if (/(Interland|Sedmak|Crystal Tulip|German Cup|Americas Cup|South American)/i.test(n)) return "cup";
  if (/^(Campeonato Nacional|Campeonato de Espa|Campionato Italiano|Open de Espa)/i.test(n)) return "national";
  if (/^(Trofeo|Ta[cç]a)/i.test(n)) return "trofeo";
  return "other";
}

export const KIND_GROUPS: { id: "international" | "national" | "other"; kinds: CompKind[] }[] = [
  { id: "international", kinds: ["worlds", "pan", "euro", "series", "cupeu", "cup"] },
  { id: "national", kinds: ["national", "trofeo"] },
  { id: "other", kinds: ["other"] },
];

// ---------- Categorías agrupadas por nivel ("Seniores" y "Senior" son lo mismo para quien filtra) ----------
const strip = (v: string) => v.normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toLowerCase();

export function catGroup(raw: string): string {
  const n = strip(raw);
  if (/^senior/.test(n)) return "senior";
  if (/^junior/.test(n)) return "junior";
  if (/^(youth|juvenil)/.test(n)) return "youth";
  if (/^cadet/.test(n)) return "cadet";
  return n; // espoire, minis, tots, large, small… cada una la suya
}

const CAT_ORDER = ["senior", "junior", "youth", "cadet", "espoire", "minis", "tots"];
export function catGroupSort(a: string, b: string): number {
  const ia = CAT_ORDER.indexOf(a), ib = CAT_ORDER.indexOf(b);
  if (ia >= 0 || ib >= 0) return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
  return a.localeCompare(b);
}

// ---------- Lectura de los parámetros de la URL (Rankings y Récords comparten filtros) ----------
export type SP = Record<string, string | string[] | undefined>;
export const arr = (v: string | string[] | undefined): string[] => (v == null ? [] : Array.isArray(v) ? v : [v]).filter(Boolean);
export const one = (v: string | string[] | undefined) => arr(v)[0];

export function parseFilters(
  sp: SP,
  opt: { disciplines: string[]; categories: string[]; seasons: string[]; comps: { id: string }[] },
) {
  const first = !Object.keys(sp).length;
  const discs = first ? (opt.disciplines.includes("Free Skating") ? ["Free Skating"] : opt.disciplines.slice(0, 1)) : arr(sp.d);
  const genders = arr(sp.g);
  const cg = arr(sp.cg);
  // `c` (categorías sueltas) se mantiene por si hay enlaces antiguos guardados
  const cats = [...arr(sp.c), ...opt.categories.filter((c) => cg.includes(catGroup(c))), ...(cg.includes("NONE") ? ["NONE"] : [])];
  const allKinds = KIND_GROUPS.flatMap((g) => g.kinds) as string[];
  const kinds = arr(sp.kd).filter((k) => allKinds.includes(k));
  const circuits = arr(sp.k);
  const wanted = one(sp.cid);
  const cid = wanted && opt.comps.some((c) => c.id === wanted) ? wanted : "";
  const countries = (one(sp.p) || "").split(/[\s,;]+/).map((x) => x.trim().toUpperCase()).filter(Boolean);
  const comp = (one(sp.q) || "").trim();
  const skater = (one(sp.b) || "").trim();
  const unique = one(sp.u) === "1";
  const seasons = opt.seasons;
  const lo = seasons[0] ?? "";
  const hi = seasons[seasons.length - 1] ?? "";
  let from = one(sp.from) && seasons.includes(one(sp.from)!) ? one(sp.from)! : lo;
  let to = one(sp.to) && seasons.includes(one(sp.to)!) ? one(sp.to)! : hi;
  if (from > to) [from, to] = [to, from];
  const limit = [25, 50, 100, 200].includes(Number(one(sp.n))) ? Number(one(sp.n)) : 50;
  return { discs, genders, cg, cats, kinds, circuits, cid, countries, comp, skater, unique, from, to, limit };
}
