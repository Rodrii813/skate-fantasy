// Busca posibles patinadores duplicados (misma persona escrita de dos formas).
//   node --import tsx scores/find-duplicates.mjs
// Muestra pares con el mismo país y nombres casi iguales (mínimo 2 palabras contenidas en el otro
// o ≤2 letras de diferencia). Para unir uno: scores/merge-people.mjs
import { PrismaClient } from "./generated/client/index.js";

const tokenKey = (n) => n.replace(/[^a-z0-9]+/g, " ").trim().split(" ").filter(Boolean).sort();
function lev(a, b) {
  if (a === b) return 0;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length];
}

const db = new PrismaClient();
try {
  const people = await db.person.findMany({ include: { _count: { select: { entries: true, partnerEntries: true } } } });
  const byCountry = new Map();
  for (const p of people) byCountry.set(p.country ?? "?", [...(byCountry.get(p.country ?? "?") ?? []), p]);
  let n = 0;
  for (const [country, list] of byCountry) {
    for (let i = 0; i < list.length; i++)
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i], b = list[j];
        const ta = tokenKey(a.normName), tb = tokenKey(b.normName);
        const [small, big] = ta.length <= tb.length ? [ta, tb] : [tb, ta];
        const subset = small.length >= 2 && small.every((t) => big.includes(t));
        const close = Math.min(a.normName.length, b.normName.length) >= 8 && lev(a.normName, b.normName) <= 2;
        if (!subset && !close) continue;
        n++;
        const c = (p) => p._count.entries + p._count.partnerEntries;
        console.log(`[${country}] "${a.name}" (${c(a)})  <->  "${b.name}" (${c(b)})`);
      }
  }
  console.log(n ? `\n${n} posibles duplicados. Une los que lo sean con merge-people.mjs.` : "No he encontrado duplicados probables.");
} finally {
  await db.$disconnect();
}
