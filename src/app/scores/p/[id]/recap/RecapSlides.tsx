"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import logoMark from "@/app/_components/logo-mark.png";
import { BG, FONT, GOLD, H, PAD, TEAL, W, fitPx, loadFlags, loadImage, roundRect, wrapFit } from "@/lib/canvasKit";
import type { RecapData } from "@/lib/scoresRecap";

// Láminas del Recap en formato historia (1080x1920), dibujadas en un <canvas> como las de Fantasy:
// sin librerías ni servidor. Las detalladas van primero y la última es un RESUMEN con todo, pensado
// para subirse sola. En móvil abre el menú de compartir del sistema con las imágenes.

export interface RecapLabels {
  recap: string;
  comps: string;
  segments: string;
  podiums: string;
  bestTotal: string;
  bestSegment: string;
  season: string;
  elements: string;
  components: string;
  summary: string;
  basedOn: string; // con {n}
  getYours: string;
  qoe: string;
  groups: Record<string, string>;
  share: string;
  shareSummary: string;
  download: string;
  downloadOne: string;
  hint: string;
  working: string;
  shared: string;
  downloaded: string;
  error: string;
  shareText: string; // con {url}
  shareOne: string;
  viewAll: string;
  backToOne: string;
  prev: string;
  next: string;
  allTitle: string;
  allBody: string;
  swipeHint: string;
}

const SERIF = "Georgia, 'Times New Roman', serif";
const HANDLE = "@rollartfantasy"; // sale en el pie de cada lámina
const MUTED = "rgba(226,237,245,0.62)";
const CARD = "#1b2d47";
const f2 = (n: number | null | undefined) => (n == null ? "–" : Number(n).toFixed(2));
const sign = (n: number) => (n > 0 ? "+" : "") + n.toFixed(2);

// Igual que fitPx / wrapFit de canvasKit, pero midiendo con la fuente serif de los títulos
// (si se mide con la sans, el texto dibujado en serif se sale por la derecha).
function fitS(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, weight: number, start: number, min: number): number {
  let px = start;
  ctx.font = `${weight} ${px}px ${SERIF}`;
  while (ctx.measureText(text).width > maxWidth && px > min) {
    px -= 2;
    ctx.font = `${weight} ${px}px ${SERIF}`;
  }
  return px;
}

function wrapS(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, weight: number, start: number, min: number, maxLines: number) {
  for (let px = start; px >= min; px -= 2) {
    ctx.font = `${weight} ${px}px ${SERIF}`;
    const lines: string[] = [];
    let cur = "";
    for (const w of text.split(/\s+/)) {
      const t = cur ? `${cur} ${w}` : w;
      if (ctx.measureText(t).width <= maxWidth || !cur) cur = t;
      else {
        lines.push(cur);
        cur = w;
      }
    }
    if (cur) lines.push(cur);
    if (lines.length <= maxLines && lines.every((l) => ctx.measureText(l).width <= maxWidth)) return { lines, px };
  }
  return { lines: [text], px: min };
}

function bg(ctx: CanvasRenderingContext2D) {
  const g = ctx.createLinearGradient(0, 0, W * 0.4, H);
  g.addColorStop(0, "#0a1628");
  g.addColorStop(1, "#0e2c40");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  const r = ctx.createRadialGradient(W * 0.85, 260, 20, W * 0.85, 260, 700);
  r.addColorStop(0, "rgba(45,212,191,0.16)");
  r.addColorStop(1, "rgba(45,212,191,0)");
  ctx.fillStyle = r;
  ctx.fillRect(0, 0, W, H);
}

const nameOf = (d: RecapData) => (d.partner ? `${d.person.name} / ${d.partner}` : d.person.name);

function frame(ctx: CanvasRenderingContext2D, d: RecapData, L: RecapLabels, logo: HTMLImageElement | null, withName = false) {
  bg(ctx);
  if (logo) ctx.drawImage(logo, PAD, 110, 84, 84);
  ctx.fillStyle = "#fff";
  ctx.font = `800 34px ${FONT}`;
  ctx.fillText("ROLLART SCORES", PAD + 104, 164);
  ctx.textAlign = "right";
  ctx.fillStyle = GOLD;
  ctx.font = `800 34px ${FONT}`;
  ctx.fillText(`${L.recap.toUpperCase()} ${d.year}`, W - PAD, 164);
  ctx.textAlign = "left";
  // Nombre en todas las slides (menos portada y resumen, que ya lo llevan en grande):
  // así cada imagen se entiende sola cuando se comparte suelta.
  if (withName) {
    const nm = nameOf(d);
    let px = 34;
    ctx.font = `800 ${px}px ${FONT}`;
    while (px > 22 && ctx.measureText(nm).width > W - PAD * 2) { px -= 2; ctx.font = `800 ${px}px ${FONT}`; }
    ctx.fillStyle = "#fff";
    ctx.fillText(nm, PAD, 246);
  }
  // pie
  ctx.fillStyle = "#fff";
  ctx.font = `800 44px ${FONT}`;
  ctx.fillText("rollartfantasy.com/scores", PAD, H - 250);
  ctx.fillStyle = MUTED;
  ctx.font = `600 28px ${FONT}`;
  const n = new Set(d.competitions.map((c) => c.competition)).size;
  ctx.fillText(L.basedOn.replace("{n}", String(n)), PAD, H - 205);
  if (HANDLE) {
    ctx.textAlign = "right";
    ctx.fillStyle = TEAL;
    ctx.font = `800 40px ${FONT}`;
    ctx.fillText(HANDLE, W - PAD, H - 250);
    ctx.textAlign = "left";
  }
  // Zona segura de las historias de Instagram: el contenido baja un poco para no quedar bajo la barra superior.
  ctx.translate(0, 50);
}

function card(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, accent = "rgba(255,255,255,0.10)") {
  roundRect(ctx, x, y, w, h, 28);
  ctx.fillStyle = CARD;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = accent;
  ctx.stroke();
}

function title(ctx: CanvasRenderingContext2D, text: string, y = 300) {
  ctx.fillStyle = "#fff";
  const px = fitS(ctx, text, W - PAD * 2, 900, 84, 46);
  ctx.font = `900 ${px}px ${SERIF}`;
  ctx.fillText(text, PAD, y);
}

function cap(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, color = TEAL, px = 28) {
  ctx.fillStyle = color;
  ctx.font = `800 ${px}px ${FONT}`;
  ctx.fillText(text.toUpperCase(), x, y);
}


type Slide = { key: string; draw: (ctx: CanvasRenderingContext2D) => void };

function buildSlides(d: RecapData, L: RecapLabels, logo: HTMLImageElement | null, flags: Map<string, HTMLImageElement>): Slide[] {
  const slides: Slide[] = [];
  const gl = (k: string) => L.groups[k] ?? k;
  const podiums = d.golds + d.silvers + d.bronzes;
  const nComps = new Set(d.competitions.map((c) => c.competition)).size;

  // 1 · Portada
  slides.push({
    key: "cover",
    draw: (ctx) => {
      frame(ctx, d, L, logo);
      cap(ctx, L.recap, PAD, 440, TEAL, 40);
      ctx.fillStyle = GOLD;
      ctx.font = `900 260px ${SERIF}`;
      ctx.fillText(d.year, PAD - 6, 680);
      // Prefiere 3 líneas con letra algo menor antes que 4 líneas enormes (parejas con nombres largos).
      let nm = wrapS(ctx, nameOf(d), W - PAD * 2 - 20, 900, 96, 56, 3);
      if (nm.lines.length === 1 && nm.px === 56 && ctx.measureText(nm.lines[0]).width > W - PAD * 2) nm = wrapS(ctx, nameOf(d), W - PAD * 2 - 20, 900, 96, 40, 4);
      ctx.fillStyle = "#fff";
      ctx.font = `900 ${nm.px}px ${SERIF}`;
      let y = 820;
      for (const line of nm.lines) {
        ctx.fillText(line, PAD, y);
        y += nm.px + 14;
      }
      const code = (d.person.country || "").trim().toUpperCase();
      let x = PAD;
      const flag = flags.get(code);
      if (flag) {
        ctx.save();
        roundRect(ctx, x, y + 6, 70, 52, 8);
        ctx.clip();
        ctx.drawImage(flag, x, y + 6, 70, 52);
        ctx.restore();
        x += 90;
      }
      ctx.fillStyle = MUTED;
      ctx.font = `700 40px ${FONT}`;
      ctx.fillText([code, d.modality].filter(Boolean).join(" · "), x, y + 48);
      // chips
      const chips: [string, string][] = [
        [String(nComps), L.comps],
        [String(d.nSegments), L.segments],
      ];
      // Las tarjetas van siempre por debajo del nombre (que puede ocupar hasta 3 líneas).
      const cy = Math.min(1380, Math.max(1290, y + 110));
      chips.forEach(([v, k], i) => {
        const cx = PAD + i * 470;
        card(ctx, cx, cy, 440, 200, "rgba(232,185,63,0.35)");
        ctx.fillStyle = GOLD;
        ctx.font = `900 96px ${SERIF}`;
        ctx.fillText(v, cx + 36, cy + 115);
        ctx.fillStyle = MUTED;
        ctx.font = `700 30px ${FONT}`;
        ctx.fillText(k.toUpperCase(), cx + 36, cy + 165);
      });
    },
  });

  // 2 · Números
  slides.push({
    key: "numbers",
    draw: (ctx) => {
      frame(ctx, d, L, logo, true);
      title(ctx, L.season);
      const cells: [string, string][] = [
        [String(nComps), L.comps],
        [String(d.nSegments), L.segments],
        [String(podiums), L.podiums],
        [d.bestTotal ? f2(d.bestTotal.total) : "–", L.bestTotal],
      ];
      cells.forEach(([v, k], i) => {
        const cx = PAD + (i % 2) * 450;
        const cy = 420 + Math.floor(i / 2) * 340;
        card(ctx, cx, cy, 420, 300, "rgba(255,255,255,0.10)");
        ctx.fillStyle = i === 3 ? GOLD : "#fff";
        ctx.font = `900 ${fitS(ctx, v, 360, 900, 120, 60)}px ${SERIF}`;
        ctx.fillText(v, cx + 36, cy + 150);
        const lab = wrapFit(ctx, k.toUpperCase(), 360, 700, 28, 20, 2);
        ctx.fillStyle = MUTED;
        ctx.font = `700 ${lab.px}px ${FONT}`;
        lab.lines.forEach((ln, j) => ctx.fillText(ln, cx + 36, cy + 205 + j * (lab.px + 6)));
      });
      // medallas
      const med: [number, string][] = [[d.golds, "#e8b93f"], [d.silvers, "#c0c8d0"], [d.bronzes, "#c58a52"]];
      med.forEach(([n, color], i) => {
        const cx = PAD + 70 + i * 300;
        ctx.beginPath();
        ctx.arc(cx, 1180, 46, 0, Math.PI * 2);
        ctx.fillStyle = color;
        ctx.fill();
        ctx.fillStyle = "#fff";
        ctx.font = `900 84px ${SERIF}`;
        ctx.fillText(String(n), cx + 74, 1210);
      });
    },
  });

  // 3 · Línea de la temporada
  const pts = d.competitions.filter((c) => c.total != null).slice(-10);
  if (pts.length >= 2) {
    slides.push({
      key: "line",
      draw: (ctx) => {
        frame(ctx, d, L, logo, true);
        title(ctx, L.season);
        const x0 = PAD + 20, x1 = W - PAD - 20, y0 = 480, y1 = 1050;
        const vals = pts.map((p) => p.total as number);
        const lo = Math.min(...vals), hi = Math.max(...vals);
        const pad = Math.max(1, (hi - lo) * 0.2);
        const ymin = lo - pad, ymax = hi + pad;
        const px = (i: number) => x0 + (i * (x1 - x0)) / (pts.length - 1);
        const py = (v: number) => y1 - ((v - ymin) / (ymax - ymin)) * (y1 - y0);
        card(ctx, PAD - 20, y0 - 80, W - PAD * 2 + 40, y1 - y0 + 150);
        ctx.strokeStyle = TEAL;
        ctx.lineWidth = 8;
        ctx.lineJoin = "round";
        ctx.beginPath();
        pts.forEach((p, i) => (i ? ctx.lineTo(px(i), py(p.total as number)) : ctx.moveTo(px(i), py(p.total as number))));
        ctx.stroke();
        pts.forEach((p, i) => {
          ctx.beginPath();
          ctx.arc(px(i), py(p.total as number), 16, 0, Math.PI * 2);
          ctx.fillStyle = p.rank && p.rank <= 3 ? GOLD : "#fff";
          ctx.fill();
          ctx.fillStyle = "#fff";
          ctx.font = `800 30px ${FONT}`;
          ctx.textAlign = "center";
          ctx.fillText(f2(p.total), px(i), py(p.total as number) - 30);
          ctx.fillStyle = MUTED;
          ctx.font = `700 28px ${FONT}`;
          ctx.fillText(String(i + 1), px(i), y1 + 56);
          ctx.textAlign = "left";
        });
        // leyenda
        let y = 1190;
        const rowH = Math.min(60, 380 / pts.length);
        pts.forEach((p, i) => {
          ctx.fillStyle = GOLD;
          ctx.font = `800 28px ${FONT}`;
          ctx.fillText(String(i + 1), PAD, y);
          ctx.fillStyle = "#fff";
          ctx.font = `600 ${fitPx(ctx, p.competition, W - PAD * 2 - 130, 600, 28, 18)}px ${FONT}`;
          ctx.fillText(p.competition, PAD + 50, y);
          if (p.rank) {
            ctx.textAlign = "right";
            ctx.fillStyle = p.rank <= 3 ? GOLD : MUTED;
            ctx.font = `800 28px ${FONT}`;
            ctx.fillText(`#${p.rank}`, W - PAD, y);
            ctx.textAlign = "left";
          }
          y += rowH;
        });
      },
    });
  }

  // 4 · Mejor puntuación
  if (d.bestTotal || d.bestSegments.length) {
    slides.push({
      key: "best",
      draw: (ctx) => {
        frame(ctx, d, L, logo, true);
        title(ctx, L.bestTotal);
        if (d.bestTotal) {
          ctx.fillStyle = GOLD;
          ctx.font = `900 ${fitS(ctx, f2(d.bestTotal.total), W - PAD * 2, 900, 300, 120)}px ${SERIF}`;
          ctx.fillText(f2(d.bestTotal.total), PAD, 640);
          const comp = wrapFit(ctx, d.bestTotal.competition, W - PAD * 2, 800, 46, 28, 2);
          ctx.fillStyle = "#fff";
          ctx.font = `800 ${comp.px}px ${FONT}`;
          let y = 745;
          comp.lines.forEach((ln) => { ctx.fillText(ln, PAD, y); y += comp.px + 10; });
          ctx.fillStyle = MUTED;
          ctx.font = `600 ${fitPx(ctx, d.bestTotal.event, W - PAD * 2, 600, 32, 22)}px ${FONT}`;
          ctx.fillText(d.bestTotal.event + (d.bestTotal.rank ? ` · #${d.bestTotal.rank}` : ""), PAD, y + 10);
        }
        d.bestSegments.forEach((sg, i) => {
          const cy = 960 + i * 300;
          card(ctx, PAD, cy, W - PAD * 2, 270, "rgba(45,212,191,0.35)");
          cap(ctx, `${L.bestSegment} · ${sg.segment}`, PAD + 40, cy + 58, TEAL, 28);
          ctx.fillStyle = "#fff";
          ctx.font = `900 120px ${SERIF}`;
          ctx.fillText(f2(sg.total), PAD + 40, cy + 170);
          if (sg.rank) {
            ctx.textAlign = "right";
            ctx.fillStyle = sg.rank <= 3 ? GOLD : MUTED;
            ctx.font = `900 64px ${SERIF}`;
            ctx.fillText(`#${sg.rank}`, W - PAD - 40, cy + 160);
            ctx.textAlign = "left";
          }
          ctx.fillStyle = MUTED;
          ctx.font = `600 ${fitPx(ctx, sg.competition, W - PAD * 2 - 80, 600, 30, 20)}px ${FONT}`;
          ctx.fillText(sg.competition, PAD + 40, cy + 230);
        });
      },
    });
  }

  // 5 · Mejores elementos: todos en una sola lámina, con filas compactas.
  if (d.groups.length) {
    slides.push({
      key: "elements",
      draw: (ctx) => {
        frame(ctx, d, L, logo, true);
        title(ctx, L.elements);
        const n = d.groups.length;
        const gap = 14;
        const h = Math.min(170, (1130 - (n - 1) * gap) / n);
        d.groups.forEach((g, i) => {
          const y = 380 + i * (h + gap);
          const col = i % 2 ? TEAL : GOLD;
          card(ctx, PAD, y, W - PAD * 2, h, i % 2 ? "rgba(45,212,191,0.30)" : "rgba(232,185,63,0.30)");
          const left = PAD + 36;
          const leftW = W - PAD * 2 - 72 - 250;
          cap(ctx, gl(g.key), left, y + h * 0.27, col, 24);
          ctx.fillStyle = "#fff";
          ctx.font = `900 ${fitS(ctx, g.item.code, leftW, 900, 46, 26)}px ${SERIF}`;
          ctx.fillText(g.item.code, left, y + h * 0.62);
          ctx.fillStyle = MUTED;
          ctx.font = `600 ${fitPx(ctx, g.item.competition, leftW, 600, 22, 16)}px ${FONT}`;
          ctx.fillText(g.item.competition, left, y + h * 0.89);
          ctx.textAlign = "right";
          ctx.fillStyle = col;
          ctx.font = `900 ${Math.min(76, Math.round(h * 0.5))}px ${SERIF}`;
          ctx.fillText(f2(g.item.score), W - PAD - 36, y + h * 0.56);
          ctx.fillStyle = MUTED;
          ctx.font = `700 24px ${FONT}`;
          ctx.fillText(`${L.qoe} ${sign(g.item.goe)}`, W - PAD - 36, y + h * 0.86);
          ctx.textAlign = "left";
        });
      },
    });
  }

  // Componentes
  if (d.components.length) {
    slides.push({
      key: "components",
      draw: (ctx) => {
        frame(ctx, d, L, logo, true);
        title(ctx, L.components);
        const top = d.components.slice(0, 6);
        top.forEach((c, i) => {
          const y = 440 + i * 190;
          ctx.fillStyle = "#fff";
          ctx.font = `700 ${fitPx(ctx, c.name, 700, 700, 38, 22)}px ${FONT}`;
          ctx.fillText(c.name, PAD, y);
          ctx.textAlign = "right";
          ctx.fillStyle = GOLD;
          ctx.font = `900 56px ${SERIF}`;
          ctx.fillText(f2(c.avg), W - PAD, y + 4);
          ctx.textAlign = "left";
          const bw = W - PAD * 2;
          roundRect(ctx, PAD, y + 30, bw, 30, 15);
          ctx.fillStyle = CARD;
          ctx.fill();
          roundRect(ctx, PAD, y + 30, Math.max(30, bw * Math.min(1, c.avg / 10)), 30, 15);
          ctx.fillStyle = i === 0 ? GOLD : TEAL;
          ctx.fill();
        });
      },
    });
  }

  // Última · Resumen (para subir sola)
  slides.push({
    key: "summary",
    draw: (ctx) => {
      frame(ctx, d, L, logo);
      cap(ctx, `${L.summary} ${d.year}`, PAD, 230, TEAL, 34);
      const nm = wrapS(ctx, nameOf(d), W - PAD * 2 - 20, 900, 88, 40, 3);
      ctx.fillStyle = "#fff";
      ctx.font = `900 ${nm.px}px ${SERIF}`;
      let y = 320;
      nm.lines.forEach((ln) => { ctx.fillText(ln, PAD, y); y += nm.px + 10; });
      const code = (d.person.country || "").trim().toUpperCase();
      ctx.fillStyle = MUTED;
      ctx.font = `700 34px ${FONT}`;
      ctx.fillText([code, d.modality].filter(Boolean).join(" · "), PAD, y + 10);
      const rows: [string, string][] = [];
      rows.push([L.comps, String(nComps)]);
      rows.push([L.podiums, podiums ? `${d.golds}-${d.silvers}-${d.bronzes}` : "0"]);
      if (d.bestTotal) rows.push([L.bestTotal, f2(d.bestTotal.total)]);
      d.bestSegments.forEach((sg) => rows.push([`${L.bestSegment} · ${sg.segment}`, f2(sg.total)]));
      d.groups.slice(0, 8).forEach((g) => rows.push([gl(g.key), `${g.item.code} · ${f2(g.item.score)}`]));
      if (d.components[0]) rows.push([d.components[0].name, f2(d.components[0].avg)]);
      const top = y + 80;
      const rowH = Math.min(110, (H - 440 - top) / rows.length);
      rows.forEach(([k, v], i) => {
        const ry = top + i * rowH;
        if (i % 2 === 0) {
          roundRect(ctx, PAD - 20, ry - rowH * 0.62, W - PAD * 2 + 40, rowH * 0.9, 18);
          ctx.fillStyle = "rgba(255,255,255,0.05)";
          ctx.fill();
        }
        ctx.fillStyle = MUTED;
        ctx.font = `700 ${fitPx(ctx, k, 430, 700, 30, 20)}px ${FONT}`;
        ctx.fillText(k, PAD, ry);
        ctx.textAlign = "right";
        ctx.fillStyle = i < 4 ? GOLD : "#fff";
        ctx.font = `800 ${fitPx(ctx, v, W - PAD * 2 - 460, 800, 40, 22)}px ${FONT}`;
        ctx.fillText(v, W - PAD, ry);
        ctx.textAlign = "left";
      });
      ctx.fillStyle = TEAL;
      ctx.font = `800 34px ${FONT}`;
      ctx.fillText(L.getYours, PAD, H - 350);
    },
  });
  return slides;
}

export default function RecapSlides({ data, labels }: { data: RecapData; labels: RecapLabels }) {
  const [files, setFiles] = useState<File[]>([]);
  const [urls, setUrls] = useState<string[]>([]);
  const [msg, setMsg] = useState<string>("");
  const [busy, setBusy] = useState(true);
  const slug = useMemo(() => data.person.name.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""), [data.person.name]);

  useEffect(() => {
    let cancelled = false;
    const created: string[] = [];
    (async () => {
      setBusy(true);
      const [logo, flags] = await Promise.all([
        loadImage((logoMark as { src: string }).src),
        loadFlags(data.person.country ? [{ country: data.person.country }] : []),
      ]);
      const slides = buildSlides(data, labels, logo, flags);
      const out: File[] = [];
      const us: string[] = [];
      for (let i = 0; i < slides.length; i++) {
        const canvas = document.createElement("canvas");
        canvas.width = W;
        canvas.height = H;
        const ctx = canvas.getContext("2d")!;
        ctx.textBaseline = "alphabetic";
        ctx.fillStyle = BG;
        ctx.fillRect(0, 0, W, H);
        slides[i].draw(ctx);
        const blob: Blob | null = await new Promise((res) => canvas.toBlob(res, "image/png"));
        if (!blob) continue;
        out.push(new File([blob], `recap-${data.year}-${slug}-${String(i + 1).padStart(2, "0")}-${slides[i].key}.png`, { type: "image/png" }));
        const u = URL.createObjectURL(blob);
        created.push(u);
        us.push(u);
      }
      if (!cancelled) {
        setFiles(out);
        setUrls(us);
        setBusy(false);
      }
    })();
    return () => {
      cancelled = true;
      created.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [data, labels, slug]);

  const save = (f: File) => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(f);
    a.download = f.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  };
  const downloadAll = async (list: File[]) => {
    for (const f of list) {
      save(f);
      await new Promise((r) => setTimeout(r, 350));
    }
    setMsg(labels.downloaded);
  };
  const share = async (list: File[]) => {
    const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
    const text = labels.shareText.replace("{url}", `${location.origin}/scores/p/${data.person.id}/recap`);
    try {
      if (nav.share && nav.canShare?.({ files: list })) {
        await nav.share({ files: list, text });
        setMsg(labels.shared);
        return;
      }
    } catch (e) {
      if ((e as Error).name === "AbortError") return;
    }
    await downloadAll(list);
  };

  const [idx, setIdx] = useState(0);
  const [all, setAll] = useState(false);
  const touch = useRef<number | null>(null);
  const n = urls.length;
  const go = useCallback((d: number) => setIdx((i) => Math.max(0, Math.min(n - 1, i + d))), [n]);
  useEffect(() => {
    if (all) return;
    const k = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") go(1);
      if (e.key === "ArrowLeft") go(-1);
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [all, go]);

  const summary = files.length ? [files[files.length - 1]] : [];
  const btn = "rounded-lg border px-3 py-2 text-sm font-semibold disabled:opacity-50";
  const arrow = "flex h-11 w-11 items-center justify-center rounded-full border border-white/20 text-xl text-ice-50 hover:border-white/50 disabled:opacity-30";

  if (busy || !n) {
    return <p className="text-sm text-ice-100/60">{labels.working}</p>;
  }

  if (all) {
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2">
          <button onClick={() => share(files)} className={`${btn} border-gold bg-gold text-black`}>{labels.share}</button>
          <button onClick={() => share(summary)} className={`${btn} border-white/20 text-ice-50 hover:border-white/50`}>{labels.shareSummary}</button>
          <button onClick={() => downloadAll(files)} className={`${btn} border-white/20 text-ice-50 hover:border-white/50`}>{labels.download}</button>
          <button onClick={() => setAll(false)} className={`${btn} border-white/20 text-accent hover:border-white/50`}>{labels.backToOne}</button>
        </div>
        <p className="text-xs text-ice-100/60">{msg || labels.hint}</p>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {urls.map((u, i) => (
            <div key={u}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={u} alt={`${i + 1}`} className="w-full rounded-xl border border-white/10" />
              <div className="mt-1.5 flex gap-1.5">
                <button onClick={() => share([files[i]])} className="flex-1 rounded-md bg-gold px-2 py-1.5 text-xs font-bold text-black">{labels.shareOne}</button>
                <button onClick={() => save(files[i])} className="rounded-md border border-white/20 px-2 py-1.5 text-xs text-ice-50">{labels.downloadOne}</button>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  const last = idx === n - 1;
  return (
    <div className="mx-auto w-full max-w-[380px] space-y-3">
      {/* barras de progreso estilo historia */}
      <div className="flex gap-1.5">
        {urls.map((u, i) => (
          <button key={u} onClick={() => setIdx(i)} aria-label={`${i + 1}`} className="h-1.5 flex-1 rounded-full bg-white/15">
            <span className={`block h-full rounded-full ${i <= idx ? "bg-gold" : ""}`} />
          </button>
        ))}
      </div>
      <div
        className="relative select-none"
        onTouchStart={(e) => { touch.current = e.touches[0].clientX; }}
        onTouchEnd={(e) => {
          if (touch.current == null) return;
          const dx = e.changedTouches[0].clientX - touch.current;
          touch.current = null;
          if (Math.abs(dx) > 40) go(dx < 0 ? 1 : -1);
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={urls[idx]} alt={`${idx + 1}`} draggable={false} className="w-full rounded-2xl border border-white/10 shadow-xl shadow-black/40" />
        <button aria-label={labels.prev} onClick={() => go(-1)} className="absolute inset-y-0 left-0 w-1/3" />
        <button aria-label={labels.next} onClick={() => go(1)} className="absolute inset-y-0 right-0 w-1/3" />
      </div>
      <div className="flex items-center justify-between">
        <button aria-label={labels.prev} onClick={() => go(-1)} disabled={idx === 0} className={arrow}>‹</button>
        <span className="text-sm font-semibold text-ice-100/70">{idx + 1} / {n}</span>
        <button aria-label={labels.next} onClick={() => go(1)} disabled={last} className={arrow}>›</button>
      </div>
      <div className="flex gap-2">
        <button onClick={() => share([files[idx]])} className={`${btn} flex-1 border-gold bg-gold text-black`}>{labels.shareOne}</button>
        <button onClick={() => save(files[idx])} className={`${btn} border-white/20 text-ice-50 hover:border-white/50`}>{labels.downloadOne}</button>
      </div>
      {msg ? <p className="text-center text-xs text-ice-100/60">{msg}</p> : !idx ? <p className="text-center text-xs text-ice-100/50">{labels.swipeHint}</p> : null}
      {last ? (
        <div className="rounded-xl border border-gold/30 bg-gold/10 p-4 text-center">
          <p className="text-sm font-bold text-white">{labels.allTitle}</p>
          <p className="mt-1 text-xs text-ice-100/70">{labels.allBody}</p>
          <button onClick={() => setAll(true)} className={`${btn} mt-3 border-gold bg-gold text-black`}>{labels.viewAll}</button>
        </div>
      ) : (
        <button onClick={() => setAll(true)} className="w-full text-center text-xs text-accent hover:underline">{labels.viewAll}</button>
      )}
    </div>
  );
}
