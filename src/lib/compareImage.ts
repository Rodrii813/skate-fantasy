// Imagen resumen de una comparación (para compartir). La ruta de la imagen corre en "edge" (no puede usar Prisma
// y así tampoco falla en Windows), por eso no consulta la base de datos: la página calcula los datos y los mete
// en la URL, firmados con HMAC para que nadie pueda fabricar imágenes con texto inventado en nuestro dominio.
import type { CompareData } from "@/lib/scoresCompare";

export interface ImgRow {
  l: string; // etiqueta
  a: string; // valor A (ya formateado)
  b: string; // valor B
  w: "a" | "b" | ""; // quién gana la fila
}
export interface ImgPayload {
  m: string; // modalidad
  a: { n: string; c: string; s: string }; // nombre, país, filtros
  b: { n: string; c: string; s: string };
  r: ImgRow[];
}

function secret() {
  return process.env.NEXTAUTH_SECRET || process.env.CRON_SECRET || "scores-dev-only";
}

export async function signPayload(json: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(secret()), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(json)));
  return Array.from(sig.slice(0, 12), (b) => b.toString(16).padStart(2, "0")).join("");
}

const r2 = (n: number) => Math.round(n * 100) / 100;
const avg = (xs: number[]) => (xs.length ? r2(xs.reduce((a, b) => a + b, 0) / xs.length) : null);

export interface ImgLabels {
  bestTotal: string;
  best: string;
  tes: string;
  pcs: string;
  qoeJumps: string;
  golds: string;
}

// Datos de la imagen (la misma información sirve para la vista previa del enlace y para la imagen de Instagram).
export function compareImagePayload(data: CompareData | null, L: ImgLabels): ImgPayload | null {
  if (!data || data.kind !== "ok") return null;
  const A = data.a;
  const B = data.b;
  const seg = (i: number) => A.segments[i]?.segment ?? B.segments[i]?.segment;
  const segBest = (s: typeof A, name?: string) => (name ? s.segments.find((x) => x.segment === name)?.best ?? null : null);
  // Media de TES ponderada por el nº de veces que ha patinado cada segmento.
  const tesAvg = (s: typeof A) => {
    const n = s.segments.reduce((a, x) => a + x.n, 0);
    return n ? r2(s.segments.reduce((a, x) => a + x.tes * x.n, 0) / n) : null;
  };
  // QOE medio en saltos (los saltos que han hecho los dos), ponderado por veces.
  const jumps = data.elements.filter((e) => e.group === "Saltos por tipo");
  const qoeAvg = (side: "a" | "b") => {
    const rows = jumps.filter((e) => e[side].qoe != null && e[side].n > 0);
    const n = rows.reduce((a, e) => a + e[side].n, 0);
    return n ? r2(rows.reduce((a, e) => a + (e[side].qoe as number) * e[side].n, 0) / n) : null;
  };
  const raw: { l: string; a: number | null; b: number | null; int?: boolean; signed?: boolean }[] = [
    { l: L.bestTotal, a: A.bestTotal, b: B.bestTotal },
    ...[seg(0), seg(1)].filter((n): n is string => !!n).map((n) => ({ l: `${n} · ${L.best}`, a: segBest(A, n), b: segBest(B, n) })),
    { l: L.tes, a: tesAvg(A), b: tesAvg(B) },
    { l: L.pcs, a: avg(A.components.map((c) => c.avg)), b: avg(B.components.map((c) => c.avg)) },
    { l: L.qoeJumps, a: qoeAvg("a"), b: qoeAvg("b"), signed: true },
    { l: L.golds.replace(/[^\p{L}\s]/gu, "").trim(), a: A.golds, b: B.golds, int: true }, // sin emoji: las imágenes no los dibujan
  ];
  const fmt = (v: number | null, x: { int?: boolean; signed?: boolean }) => (v == null ? "–" : x.int ? String(v) : (x.signed && v > 0 ? "+" : "") + v.toFixed(2));
  const rows: ImgRow[] = raw
    .filter((x) => x.a != null || x.b != null)
    .map((x) => ({ l: x.l, a: fmt(x.a, x), b: fmt(x.b, x), w: x.a != null && x.b != null && x.a !== x.b ? (x.a > x.b ? "a" : "b") : "" }));
  const sub = (f: { year?: string; cat?: string }) => [f.year, f.cat].filter(Boolean).join(" · ");
  return {
    m: data.modality,
    a: { n: A.name, c: A.country ?? "", s: sub(data.filter.a) },
    b: { n: B.name, c: B.country ?? "", s: sub(data.filter.b) },
    r: rows,
  };
}

// URL de la imagen de vista previa (1200x630) con los datos firmados.
export async function compareImageUrl(payload: ImgPayload | null): Promise<string | null> {
  if (!payload) return null;
  const p = JSON.stringify(payload);
  return `/scores/compare/image?p=${encodeURIComponent(p)}&s=${await signPayload(p)}`;
}
