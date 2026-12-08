// Elementos con mayor puntuación del año. Solo LEE la base de datos.
//   node --import tsx scores/recap-elements.mjs --year 2026 --top 10 --cats "Seniores,Juniores"
// Una "puntuación de elemento" es la suma de las filas del elemento en el acta (un combinado de saltos suma sus partes).
// Para cada tipo de prueba da (a) la mejor ejecución de cada patinador (top N) y (b) las N ejecuciones más altas del año.
// Escribe scores/recap-elementos-<año>.json.
import fs from "node:fs";
import { fileURLToPath } from "node:url";

const r2 = (n) => Math.round(n * 100) / 100;
const TEAM = new Set(["Show", "Precision", "Quartets"]);

// Solo Dance: Pattern, Traveling, Art seq, Choreo, Cluster, Footwork, Dance step seq. Inline: Combo spin, Combo jump.
// Grupos que se enseñan en las stories de parejas y danza en pareja. Se clasifican por el NOMBRE del elemento del acta.
//   Couple Dance: Pattern, Lift, Cluster (One Set Cluster, Hold Cluster, No Hold Cluster...). NO: Hold/No Hold Sequence, Choreo, Traveling.
//   Pairs: Death spiral, Side by side jump, Throw jump, Twist, Lift, Spin.
export function grupoDe(discipline, tipo, nombre, code) {
  const n = String(nombre || "");
  if (discipline === "Couple Dance") {
    if (tipo === "Pattern Sequence") return "Pattern";
    if (tipo === "Lift") return "Lift";
    if (tipo === "Dance Step" && /cluster/i.test(n)) return "Cluster";
    return null;
  }
  if (discipline === "Solo Dance") {
    if (tipo === "Pattern Sequence") return "Pattern";
    if (tipo === "Dance Traveling" || /travel/i.test(n)) return "Traveling";
    if (/choreo/i.test(n)) return "Choreo";
    if (/cluster/i.test(n)) return "Cluster";
    if (/art(istic)?\s*seq/i.test(n)) return "Art seq";
    if (/foot/i.test(n)) return "Footwork";
    if (/dance\s*step/i.test(n)) return "Dance step seq";
    return null;
  }
  if (discipline === "Inline Free Skating") {
    if (tipo === "ComboSpin") return "Combo spin";
    if (tipo === "ComboJump") return "Combo jump";
    return null;
  }
  if (discipline === "Pairs") {
    if (tipo === "Spiral") return /death/i.test(n) || /^DS/i.test(code || "") ? "Death spiral" : null;
    if (/twist/i.test(n) || /^\d?Tw/i.test(code || "")) return "Twist";
    if (/throw/i.test(n)) return "Throw jump";
    if (tipo === "Jump" || tipo === "ComboJump") return "Side by side jump";
    if (tipo === "Lift" || tipo === "ComboLift") return "Lift";
    if (tipo === "Spin" || tipo === "ComboSpin") return "Spin";
  }
  return null;
}

export function bestElements(results, opt = {}) {
  const topN = opt.top ?? 10;
  const circ = opt.circuits ? new Set(opt.circuits.map((c) => c.toLowerCase())) : null;
  const cats = opt.cats ? new Set(opt.cats.map((c) => c.toLowerCase())) : null;
  const groups = {};
  for (const r of results) {
    const e = r.entry, ev = e.event;
    if (TEAM.has(ev.discipline)) continue;
    if (circ && !circ.has((ev.competition.circuit || "otras").toLowerCase())) continue;
    if (cats && !cats.has((ev.category || "").toLowerCase())) continue;
    const els = r.detail && Array.isArray(r.detail.elements) ? r.detail.elements : [];
    const kind = ev.discipline + (ev.gender ? " " + ev.gender : "");
    for (const el of els) {
      const rows = (el.rows || []).filter((x) => x && typeof x.score === "number" && x.code !== "NJ"); // NJ = "No Jump" (hueco del combinado)
      if (!rows.length) continue;
      const score = r2(rows.reduce((a, x) => a + x.score, 0));
      const code = rows.map((x) => x.code).filter(Boolean).join("+");
      const base = r2(rows.reduce((a, x) => a + (x.base || 0), 0));
      const item = {
        nombre: e.partner ? `${e.person.name} / ${e.partner.name}` : e.person.name,
        personId: e.personId,
        pais: e.country || e.person.country || null,
        elemento: code || rows[0].name || "?",
        tipo: el.type || null,
        descripcion: rows.map((x) => x.name).filter(Boolean).join(" + "),
        grupo: grupoDe(ev.discipline, el.type, rows.map((x) => x.name).filter(Boolean).join(" + "), code),
        base, score, goe: r2(score - base),
        programa: r.segment.name,
        competicion: ev.competition.name,
        prueba: ev.name,
      };
      (groups[kind] || (groups[kind] = [])).push(item);
    }
  }
  const bestPer = (arr, n) => {
    const best = new Map();
    for (const it of arr) { const b = best.get(it.personId); if (!b || it.score > b.score) best.set(it.personId, it); }
    return [...best.values()].sort((a, b) => b.score - a.score).slice(0, n);
  };
  const out = {};
  for (const [kind, items] of Object.entries(groups)) {
    const porTipo = {};
    for (const t of new Set(items.map((x) => x.tipo).filter(Boolean))) porTipo[t] = bestPer(items.filter((x) => x.tipo === t), Math.min(topN, 5));
    out[kind] = {
      mejorPorPatinador: bestPer(items, topN),
      ejecucionesMasAltas: [...items].sort((a, b) => b.score - a.score).slice(0, topN),
      porTipo,
    };
    const gr = {};
    for (const g of new Set(items.map((x) => x.grupo).filter(Boolean))) {
      const arr = items.filter((x) => x.grupo === g);
      gr[g] = { mejorPorPatinador: bestPer(arr, topN), ejecucionesMasAltas: [...arr].sort((a, b) => b.score - a.score).slice(0, topN) };
    }
    if (Object.keys(gr).length) out[kind].grupos = gr;
  }
  return out;
}

async function main() {
  const arg = (n, d) => { const i = process.argv.indexOf("--" + n); return i > 0 ? process.argv[i + 1] : d; };
  const year = String(arg("year", "2026"));
  const topN = Number(arg("top", 10));
  const catsArg = arg("cats", "Seniores,Juniores");
  const circArg = arg("circuits", "World Skate");
  const circuits = /^todos?$/i.test(circArg) ? null : circArg.split(",").map((s) => s.trim()).filter(Boolean);
  const cats = /^todas?$/i.test(catsArg) ? null : catsArg.split(",").map((s) => s.trim()).filter(Boolean);
  const { PrismaClient } = await import("./generated/client/index.js");
  const db = new PrismaClient();
  try {
    const results = await db.segmentResult.findMany({
      where: { entry: { event: { competition: { season: year } } } },
      select: {
        detail: true,
        segment: { select: { name: true } },
        entry: {
          select: {
            personId: true, country: true,
            person: { select: { name: true, country: true } },
            partner: { select: { name: true } },
            event: { select: { name: true, discipline: true, gender: true, category: true, competition: { select: { name: true, circuit: true } } } },
          },
        },
      },
    });
    console.log(`${results.length} resultados leídos.`);
    const R = bestElements(results, { top: topN, cats, circuits });
    for (const [kind, v] of Object.entries(R)) {
      console.log(`\n=== ${kind} · mejor elemento de cada patinador ===`);
      v.mejorPorPatinador.forEach((x, i) => console.log(`  ${i + 1}. ${x.score} (base ${x.base}, GOE ${x.goe}) · ${x.elemento} · ${x.nombre} (${x.pais || "?"}) · ${x.competicion} · ${x.programa}`));
      for (const [t, arr] of Object.entries(v.porTipo)) {
        console.log(`  -- ${t}`);
        arr.forEach((x, i) => console.log(`     ${i + 1}. ${x.score} · ${x.elemento} · ${x.nombre} (${x.pais || "?"}) · ${x.competicion}`));
      }
    }
    for (const [kind, v] of Object.entries(R)) {
      if (!v.grupos) continue;
      for (const [g, w] of Object.entries(v.grupos)) {
        console.log(`\n### ${kind} · ${g}`);
        w.mejorPorPatinador.forEach((x, i) => console.log(`  ${i + 1}. ${x.score} · ${x.elemento} (${x.descripcion}) · ${x.nombre} (${x.pais || "?"}) · ${x.competicion}`));
      }
    }
    const out = fileURLToPath(new URL(`./recap-elementos-${year}.json`, import.meta.url));
    fs.writeFileSync(out, JSON.stringify(R, null, 2));
    console.log(`\nGuardado en ${out}`);
  } finally {
    await db.$disconnect();
  }
}

if (process.argv[1]?.endsWith("recap-elements.mjs")) await main();
