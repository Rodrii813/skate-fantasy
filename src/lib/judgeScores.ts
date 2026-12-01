// Puntuación de cada juez a partir del detalle de un acta.
//
// Con las tablas de valores (goeTables.ts) cada nota (−3..+3) se convierte EXACTAMENTE en puntos de GOE;
// solo se acepta si la media recortada resultante coincide con el QOE que publica el acta (así se detectan
// tablas que no aplican). Donde no hay tabla o no cuadra, se usa la estimación de abajo.
//
// El acta solo publica la NOTA de cada juez en cada elemento (−3..+3) y el QOE del
// panel (media recortada: se descartan la nota más alta y la más baja con 5+ jueces).
// Para pasar las notas a puntos se calcula, elemento a elemento, cuánto vale "un punto
// de nota" (QOE del panel / media recortada de las notas) y se aplica a la nota de
// cada juez. Si el elemento tiene QOE 0 y no se puede deducir, se usa el valor medio
// (% de la base) de los demás elementos con ese signo. Por eso TES y Total son
// ESTIMACIONES; el PCS por juez es exacto (nota × factor de cada componente).

import { GOE_TABLES } from "@/lib/goeTables";
import { codeCandidates } from "@/lib/elementCode";

export interface JudgeScore {
  tes: number; // exacto si exact, si no estimado
  pcs: number; // exacto
  total: number; // exacto si exact, si no estimado
  exact: boolean; // todos los elementos del segmento se han reconstruido con las tablas
}

const TABLE_ORDER = ["fs", "pairs", "precision", "quartets", "dance"];

// Puntos de GOE de cada juez para una fila, o null si ninguna tabla reproduce el QOE del acta.
function exactGoe(code: string, marksStr: string, marks: number[], qoe: number | null): number[] | null {
  if (qoe == null || !marks.length) return null;
  // Elementos sin nivel / sin salto: no puntúan, las notas no cuentan.
  if ((/NL|No ?Level/.test(code) || /^NJ/.test(code)) && Math.abs(qoe) <= 0.011) return marks.map(() => 0);
  for (let c of codeCandidates(code)) {
    // Salto con <<< (degradado): puntúa como el salto de una vuelta menos (2A<<< = 1A).
    if (marksStr.includes("<<<")) {
      const m = c.match(/^(\d)(.+)$/);
      if (m && Number(m[1]) > 1) c = `${Number(m[1]) - 1}${m[2]}`;
    }
    for (const name of TABLE_ORDER) {
      const t = GOE_TABLES[name]?.[c];
      if (!t) continue;
      const vals = marks.map((m) => (m > 0 ? t[0][3 - m] ?? 0 : m < 0 ? -(t[1][-m - 1] ?? 0) : 0));
      if (Math.abs(trimmedMean(vals) - qoe) <= 0.011) return vals;
    }
  }
  return null;
}

const median = (a: number[], dflt: number) => {
  if (!a.length) return dflt;
  const s = [...a].sort((x, y) => x - y);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

export function trimmedMean(marks: number[]): number {
  const v = marks.filter((x) => Number.isFinite(x));
  if (!v.length) return 0;
  if (v.length >= 5) {
    const s = [...v].sort((a, b) => a - b).slice(1, -1);
    return s.reduce((x, y) => x + y, 0) / s.length;
  }
  return v.reduce((x, y) => x + y, 0) / v.length;
}

export function judgeScores(result: { tes: number; pcs: number; total: number; detail: any }): JudgeScore[] {
  const d = result.detail;
  const jc: number = d?.judgeCount || 0;
  if (!jc) return [];

  // Filas con notas: saltos/pasos/elevaciones traen las notas en la fila; las piruetas en la cabecera.
  const items: { marks: number[]; q: number; base: number; s: number | null; vals: number[] | null; code: string; ms: string; hasQ: boolean }[] = [];
  for (const e of d.elements ?? []) {
    for (const r of e.rows ?? []) {
      const marks: number[] = (r.judges?.length ? r.judges : e.judges) ?? [];
      if (!marks.length) continue;
      const q = Number(r.qoe) || 0;
      const base = Number(r.base) || 0;
      const tm = trimmedMean(marks);
      const vals = exactGoe(String(r.code), String(r.marks || ""), marks.map(Number), r.qoe == null ? null : q);
      items.push({ marks, q, base, s: Math.abs(tm) > 1e-9 && q !== 0 ? q / tm : null, vals, code: String(r.code), ms: String(r.marks || ""), hasQ: r.qoe != null });
    }
  }
  const ratio = (pos: boolean) =>
    median(
      items
        .filter((i) => i.s != null && i.base > 0 && (pos ? trimmedMean(i.marks) > 0 : trimmedMean(i.marks) < 0))
        .map((i) => (i.s as number) / i.base),
      pos ? 0.1 : 0.08,
    );
  const posR = ratio(true);
  const negR = ratio(false);

  const baseTotal = Number(d.baseTotal) || items.reduce((a, i) => a + i.base, 0);
  const dedSigned = result.total - result.tes - result.pcs; // ya con su signo

  // Exacto si cada fila con notas se reconstruyó con tabla (o su nota media es 0 y no aporta nada).
  const exact = items.every((i) => i.vals != null || i.marks.every((m) => !Number(m)));
  const out: JudgeScore[] = [];
  for (let j = 0; j < jc; j++) {
    let goe = 0;
    for (const i of items) {
      if (i.vals) {
        goe += i.vals[j] ?? 0;
        continue;
      }
      const m = Number(i.marks[j]) || 0;
      if (!m) continue;
      goe += i.s != null ? m * i.s : m * i.base * (m > 0 ? posR : negR);
    }
    let pcs = 0;
    for (const c of d.components ?? []) pcs += (Number(c.judges?.[j]) || 0) * (Number(c.factor) || 1);
    const tes = baseTotal + goe;
    out.push({ tes, pcs, total: tes + pcs + dedSigned, exact });
  }
  return out;
}

// Puesto de cada fila según un valor (mayor = mejor); empates comparten puesto.
export function rankDesc(values: number[]): number[] {
  const order = values.map((v, i) => ({ v, i })).sort((a, b) => b.v - a.v);
  const rk: number[] = Array(values.length);
  order.forEach((o, pos) => {
    rk[o.i] = pos > 0 && Math.abs(o.v - order[pos - 1].v) < 1e-9 ? rk[order[pos - 1].i] : pos + 1;
  });
  return rk;
}

export const judgeKey = (name: string) =>
  name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

function lev(a: string, b: string): number {
  if (a === b) return 0;
  const m = a.length, n = b.length;
  if (!m || !n) return Math.max(m, n);
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[n];
}

const toks = (slug: string) => slug.split("-").filter(Boolean);

// Une las grafías de un mismo juez ("Bruno Aceña" / "Bruno Aseña", "Costa" / "Rodrigues Costa"):
// mismo país y nombre casi igual (≤2 letras de diferencia) o nombre contenido en el otro.
// Devuelve slug -> slug canónico (el más frecuente del grupo).
export function buildJudgeCanon(list: { name: string; country: string }[]): Map<string, string> {
  const info = new Map<string, { country: string; count: number }>();
  for (const j of list) {
    const k = judgeKey(j.name);
    const cur = info.get(k) ?? { country: j.country, count: 0 };
    cur.count++;
    info.set(k, cur);
  }
  const keys = [...info.keys()];
  const parent = new Map(keys.map((k) => [k, k]));
  const find = (k: string): string => (parent.get(k) === k ? k : find(parent.get(k) as string));
  for (let i = 0; i < keys.length; i++)
    for (let j = i + 1; j < keys.length; j++) {
      const a = keys[i], b = keys[j];
      if (info.get(a)!.country !== info.get(b)!.country) continue;
      const ta = toks(a), tb = toks(b);
      const [small, big] = ta.length <= tb.length ? [ta, tb] : [tb, ta];
      const subset = small.length >= 2 && small.every((t) => big.includes(t));
      const close = Math.min(a.length, b.length) >= 10 && lev(a, b) <= 2;
      if (subset || close) parent.set(find(a), find(b));
    }
  const groups = new Map<string, string[]>();
  for (const k of keys) groups.set(find(k), [...(groups.get(find(k)) ?? []), k]);
  const canon = new Map<string, string>();
  for (const members of groups.values()) {
    const best = [...members].sort((x, y) => info.get(y)!.count - info.get(x)!.count || y.length - x.length)[0];
    for (const m of members) canon.set(m, best);
  }
  return canon;
}

// Diagnóstico: filas con notas que no se pueden reconstruir con las tablas (para scores/check-exact.mjs).
export function inexactRows(result: { detail: any }): { code: string; marks: string; qoe: number | null; judges: number[] }[] {
  const out: { code: string; marks: string; qoe: number | null; judges: number[] }[] = [];
  for (const e of result.detail?.elements ?? []) {
    for (const r of e.rows ?? []) {
      const marks: number[] = ((r.judges?.length ? r.judges : e.judges) ?? []).map(Number);
      if (!marks.length || marks.every((m) => !m)) continue;
      const q = r.qoe == null ? null : Number(r.qoe);
      if (!exactGoe(String(r.code), String(r.marks || ""), marks, q)) out.push({ code: String(r.code), marks: String(r.marks || ""), qoe: q, judges: marks });
    }
  }
  return out;
}
