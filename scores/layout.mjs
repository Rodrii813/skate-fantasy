// Texto "en columnas" de un PDF: reconstruye cada línea a partir de la posición de los trozos de texto.
// Las actas de RollArt v5.2.x (2025) salen desordenadas con extractText, pero con las coordenadas se
// pueden leer fila a fila, como en pdftotext -layout.
import { getDocumentProxy } from "unpdf";
export async function layoutLines(buf) {
  const pdf = await getDocumentProxy(new Uint8Array(buf)); // copia: pdf.js se queda con el buffer que recibe
  const pages = [];
  for (let n = 1; n <= pdf.numPages; n++) {
    const page = await pdf.getPage(n);
    const tc = await page.getTextContent();
    const items = tc.items.filter((i) => i.str && i.str.trim() !== "").map((i) => ({ s: i.str, x: i.transform[4], y: i.transform[5], w: i.width }));
    items.sort((a, b) => b.y - a.y || a.x - b.x);
    const rows = [];
    for (const it of items) {
      const r = rows.find((r) => Math.abs(r.y - it.y) <= 2.5);
      if (r) r.items.push(it); else rows.push({ y: it.y, items: [it] });
    }
    rows.sort((a, b) => b.y - a.y);
    pages.push(rows.map((r) => r.items.sort((a, b) => a.x - b.x).map((i) => ({ s: i.s.trim(), x: i.x, w: i.w }))));
  }
  return pages; // pages[p][row] = [{s,x,w}, ...]
}
