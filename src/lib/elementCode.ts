import { GOE_TABLES } from "@/lib/goeTables";

// Los códigos que salen de algunos PDFs (parejas, precision, cuartetos, danza) vienen "sucios": el nombre del
// elemento se pega al código ("ElementME4", "Lutz3Tw2", "Pancake LiftSpPan4"). Aquí se recupera el código real
// buscando, entre los códigos conocidos de las tablas de valores, el que acaba el texto.
const KEYS = new Set(Object.values(GOE_TABLES).flatMap((t) => Object.keys(t)));
const stripMarks = (c: string) => c.replace(/[<*!%+]+$/, "");

/** Posibles códigos reales de un texto (el más probable primero). */
export function codeCandidates(code: string): string[] {
  const c0 = stripMarks(code);
  const out: string[] = [c0];
  const add = (x: string) => out.includes(x) || out.push(x);
  for (let i = 1; i < c0.length - 1; i++) {
    const suf = c0.slice(i);
    if (KEYS.has(suf)) add(suf);
  }
  const tcw = c0.match(/TCW(\d)$/); // Precision: círculo/rueda viajero
  if (tcw) add("TC" + tcw[1]);
  const qcl = c0.match(/QCL(\d)$/); // Cuartetos: Cluster
  if (qcl) {
    const n = Number(qcl[1]);
    add("ClSq" + n);
    add(n - 1 > 0 ? "ClSq" + (n - 1) : "ClSqB");
  }
  return out;
}

/** Código limpio para mostrar. */
export function cleanCode(code: string): string {
  const c0 = stripMarks(code);
  if (KEYS.has(c0) || /^Q(C|Cr|CL)\d$/.test(c0)) return c0;
  for (let i = 1; i < c0.length - 1; i++) {
    const suf = c0.slice(i);
    if (KEYS.has(suf)) return suf;
  }
  return c0;
}
