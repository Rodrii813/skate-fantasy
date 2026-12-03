// Busca clubes/equipos (Show, Quartets, Precision) escritos de forma distinta dentro del mismo país:
//   "CPA OLOT" / "CLUB PATINATGE ARTISTIC OLOT",  "AS CUNIT" / "ARTISTIC SKATING CUNIT",  "SAY YES" / "SAY YES!".
// Expande siglas, quita palabras genéricas (club, de, patinaje…) y compara lo que queda. Solo propone: tú decides.
//   node --import tsx scores/find-club-duplicates.mjs
import { PrismaClient } from "./generated/client/index.js";

const TEAM = ["Show", "Quartets", "Precision"];
const base = (v) => v.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const EXPAND = { cpa: "club patinatge artistic", cp: "club patin", as: "artistic skating", cpl: "club patinaje", ad: "", asd: "", ssd: "", sd: "", cd: "club deportivo", ccd: "", gs: "", rc: "roller club", pa: "patinaje artistico", pat: "patinaje" };
const STOP = new Set(["club", "de", "del", "la", "el", "los", "las", "da", "do", "dos", "das", "di", "e", "y", "and", "the", "patinaje", "patinatge", "patinagem", "pattinaggio", "patin", "patines", "artistico", "artistic", "artistica", "artistique", "artistico", "skating", "roller", "rolling", "team", "show", "grup", "grupo", "group", "asociacion", "associazione", "deportivo", "sportiva", "sport", "sports", "escola", "escuela", "club", "a", "s", "c", "d"]);
export function key(name) {
  let t = base(name).split(" ").flatMap((w) => (w in EXPAND ? EXPAND[w].split(" ").filter(Boolean) : [w]));
  return [...new Set(t.filter((w) => w && !STOP.has(w)))].sort();
}
export function related(a, b) {
  if (!a.length || !b.length) return false;
  const A = new Set(a), B = new Set(b);
  const inter = a.filter((w) => B.has(w)).length;
  if (inter === 0) return false;
  if (a.length === b.length && inter === a.length) return true; // mismos tokens distintivos
  const [small, big] = a.length <= b.length ? [a, b] : [b, a];
  const sB = new Set(big);
  return small.every((w) => sB.has(w)) && small.join("").length >= 4; // uno contenido en el otro
}
if (process.argv[1] && process.argv[1].endsWith("find-club-duplicates.mjs")) {
  const db = new PrismaClient();
  try {
    const people = await db.person.findMany({ include: { entries: { include: { event: true } } } });
    const clubs = people.filter((p) => p.entries.length && p.entries.every((e) => TEAM.includes(e.event.discipline)));
    const items = clubs.map((p) => ({ p, k: key(p.name), n: p.entries.length }));
    const seen = new Set(); let n = 0;
    for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) {
      const A = items[i], B = items[j];
      if (A.p.country && B.p.country && A.p.country !== B.p.country) continue;
      if (!related(A.k, B.k)) continue;
      const [keep, drop] = A.n >= B.n ? [A, B] : [B, A];
      n++;
      console.log(`\n"${keep.p.name}" (${keep.n}) [${keep.p.country ?? "?"}]  ~  "${drop.p.name}" (${drop.n}) [${drop.p.country ?? "?"}]`);
      console.log(`   node --import tsx scores/merge-people.mjs "id:${keep.p.id}" "id:${drop.p.id}" --yes`);
    }
    console.log(n ? `\n${n} posibles clubes repetidos. Revisa cada pareja antes de unir (dos clubes distintos de la misma ciudad pueden parecerse).` : "No hay clubes repetidos.");
  } finally { await db.$disconnect(); }
}
