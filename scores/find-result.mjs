// Busca resultados por nota total y dice a que ficha estan pegados.
//   node --import tsx scores/find-result.mjs 58.79
//   node --import tsx scores/find-result.mjs 58.79 34.5        (varias notas)
//   node --import tsx scores/find-result.mjs 58.79 --event "Nacional 2024"   (filtra por competicion/prueba)
import { PrismaClient } from "./generated/client/index.js";

const args = process.argv.slice(2);
const i = args.indexOf("--event");
const evFilter = i >= 0 ? (args[i + 1] || "").toLowerCase() : "";
const totals = args.filter((a, k) => !a.startsWith("--") && args[k - 1] !== "--event").map(Number).filter((n) => !Number.isNaN(n));
if (!totals.length) { console.error('Uso: find-result.mjs 58.79 [34.5 ...] [--event "Nacional 2024"]'); process.exit(1); }

const db = new PrismaClient();
try {
  for (const t of totals) {
    const rows = await db.segmentResult.findMany({
      where: { total: { gte: t - 0.005, lte: t + 0.005 } },
      include: { segment: true, entry: { include: { person: true, event: { include: { competition: true } } } } },
    });
    const list = rows.filter((r) => {
      if (!evFilter) return true;
      const e = r.entry?.event;
      return `${e?.competition?.name ?? ""} ${e?.name ?? ""}`.toLowerCase().includes(evFilter);
    });
    console.log(`\n== Nota ${t}: ${list.length} resultado(s)`);
    for (const r of list) {
      const e = r.entry?.event;
      const p = r.entry?.person;
      const seg = r.segment?.name ?? r.segment?.type ?? "?";
      console.log(`  ${p?.name ?? "?"} [${p?.country ?? "?"}] id:${p?.id}  ·  ${e?.competition?.name ?? "?"} · ${e?.name ?? "?"} · ${seg}  · puesto ${r.rank ?? "?"}`);
    }
  }
} finally {
  await db.$disconnect();
}
