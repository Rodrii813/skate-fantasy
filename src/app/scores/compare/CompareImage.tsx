"use client";
// Imágenes de la comparación para Instagram, dibujadas en el navegador (<canvas>) con el mismo estilo que las
// láminas del Recap: formato historia 9:16 (1080x1920). Sin servidor ni librerías.
// En móvil abre el menú de compartir del sistema; en el ordenador descarga el PNG.
import { useState } from "react";
import logoMark from "@/app/_components/logo-mark.png";
import { FONT, GOLD, TEAL, fitPx, loadFlags, loadImage, roundRect } from "@/lib/canvasKit";
import type { ImgPayload } from "@/lib/compareImage";

type Fmt = "post" | "story";
const SIZE: Record<Fmt, { w: number; h: number }> = { post: { w: 1080, h: 1350 }, story: { w: 1080, h: 1920 } };
const SERIF = "Georgia, 'Times New Roman', serif";
const HANDLE = "@rollartfantasy";
const SITE = "rollartfantasy.com/scores";
const MUTED = "rgba(226,237,245,0.62)";
const CARD = "#1b2d47";
const PAD = 70;

// Parte un nombre en como mucho `maxLines` líneas (fuente serif de los títulos), reduciendo el tamaño si no cabe.
function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, start: number, min: number, maxLines: number) {
  for (let px = start; px >= min; px -= 2) {
    ctx.font = `900 ${px}px ${SERIF}`;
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

function draw(ctx: CanvasRenderingContext2D, p: ImgPayload, fmt: Fmt, logo: HTMLImageElement | null, flags: Map<string, HTMLImageElement>) {
  const { w: W, h: H } = SIZE[fmt];
  const story = fmt === "story";

  // Fondo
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

  // Cabecera (en historia baja un poco: zona segura de Instagram)
  const top = story ? 150 : 80;
  if (logo) ctx.drawImage(logo, PAD, top, 84, 84);
  ctx.textAlign = "left";
  ctx.fillStyle = "#fff";
  ctx.font = `800 34px ${FONT}`;
  ctx.fillText("ROLLART SCORES", PAD + 104, top + 54);
  ctx.textAlign = "right";
  ctx.fillStyle = GOLD;
  ctx.fillText(p.m.toUpperCase(), W - PAD, top + 54);

  // Nombres centrados en dos columnas, con el "VS" justo en el centro (horizontal y vertical) entre ambos.
  const colW = 400;
  const nameTop = top + (story ? 190 : 160);
  const cols = [
    { s: p.a, cx: PAD + colW / 2 },
    { s: p.b, cx: W - PAD - colW / 2 },
  ].map((c) => {
    const nm = wrap(ctx, c.s.n, colW, 64, 34, 3);
    const lineH = nm.px + 8;
    return { ...c, nm, lineH, h: nm.lines.length * lineH };
  });
  const nameH = Math.max(...cols.map((c) => c.h)); // alto de la zona de nombres
  const blockH = nameH + 56; // + línea de bandera y filtros, en la misma altura para los dos
  for (const c of cols) {
    // cada nombre centrado también en vertical dentro del bloque
    let y = nameTop + (nameH - c.h) / 2 + c.nm.px;
    ctx.textAlign = "center";
    ctx.fillStyle = "#fff";
    ctx.font = `900 ${c.nm.px}px ${SERIF}`;
    for (const line of c.nm.lines) {
      ctx.fillText(line, c.cx, y);
      y += c.lineH;
    }
    // bandera + país · filtros, centrados bajo el nombre
    const sub = [c.s.c, c.s.s].filter(Boolean).join(" · ");
    const flag = flags.get(c.s.c.trim().toUpperCase());
    ctx.font = `600 28px ${FONT}`;
    ctx.fillStyle = MUTED;
    const fy = nameTop + nameH + 36;
    const tw = ctx.measureText(sub).width;
    const total = (flag ? 46 + 12 : 0) + tw;
    let x = c.cx - total / 2;
    if (flag) {
      ctx.save();
      roundRect(ctx, x, fy - 26, 46, 34, 6);
      ctx.clip();
      ctx.drawImage(flag, x, fy - 26, 46, 34);
      ctx.restore();
      x += 58;
    }
    ctx.textAlign = "left";
    ctx.fillText(sub, x, fy);
  }
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = GOLD;
  ctx.font = `900 52px ${SERIF}`;
  ctx.fillText("VS", W / 2, nameTop + nameH / 2);
  ctx.textBaseline = "alphabetic";
  const bottom = nameTop + blockH;

  // Filas: valor A | etiqueta | valor B (el mejor, en dorado)
  const rows = p.r.slice(0, story ? 6 : 5);
  const rowsTop = bottom + 50;
  const footerH = story ? 330 : 190;
  const gap = 14;
  const avail = H - footerH - rowsTop;
  const rh = Math.max(80, Math.min(story ? 150 : 128, Math.floor((avail - gap * (rows.length - 1)) / Math.max(1, rows.length))));
  let y = rowsTop;
  for (const row of rows) {
    roundRect(ctx, PAD, y, W - PAD * 2, rh, 26);
    ctx.fillStyle = CARD;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = "rgba(255,255,255,0.10)";
    ctx.stroke();
    const cy = y + rh / 2;
    const vpx = story ? 64 : 58;
    ctx.font = `900 ${vpx}px ${FONT}`;
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    ctx.fillStyle = row.w === "a" ? GOLD : "#fff";
    ctx.fillText(row.a, PAD + 34, cy);
    ctx.textAlign = "right";
    ctx.fillStyle = row.w === "b" ? GOLD : "#fff";
    ctx.fillText(row.b, W - PAD - 34, cy);
    ctx.textAlign = "center";
    ctx.fillStyle = TEAL;
    const lpx = fitPx(ctx, row.l.toUpperCase(), 380, 800, 26, 16);
    ctx.font = `800 ${lpx}px ${FONT}`;
    ctx.fillText(row.l.toUpperCase(), W / 2, cy);
    ctx.textBaseline = "alphabetic";
    y += rh + gap;
  }

  // Pie: web y Instagram
  const fy = story ? H - 250 : H - 90;
  ctx.textAlign = "left";
  ctx.fillStyle = "#fff";
  ctx.font = `800 38px ${FONT}`;
  ctx.fillText(SITE, PAD, fy);
  ctx.textAlign = "right";
  ctx.fillStyle = TEAL;
  ctx.font = `800 36px ${FONT}`;
  ctx.fillText(HANDLE, W - PAD, fy);
  ctx.textAlign = "left";
}

export default function CompareImage({ payload, labels }: { payload: ImgPayload; labels: { story: string; working: string } }) {
  const [busy, setBusy] = useState<Fmt | null>(null);

  async function go(fmt: Fmt) {
    setBusy(fmt);
    try {
      const [logo, flags] = await Promise.all([loadImage(logoMark.src), loadFlags([{ country: payload.a.c }, { country: payload.b.c }])]);
      const canvas = document.createElement("canvas");
      canvas.width = SIZE[fmt].w;
      canvas.height = SIZE[fmt].h;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      draw(ctx, payload, fmt, logo, flags);
      const blob: Blob | null = await new Promise((res) => canvas.toBlob(res, "image/png"));
      if (!blob) return;
      const file = new File([blob], `rollart-scores-${fmt}.png`, { type: "image/png" });
      const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
      // En móvil: menú de compartir del sistema (Instagram, WhatsApp…); en ordenador: descarga.
      if (nav.canShare?.({ files: [file] }) && window.matchMedia("(pointer: coarse)").matches) {
        await navigator.share({ files: [file] }).catch(() => {});
      } else {
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = file.name;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 5000);
      }
    } finally {
      setBusy(null);
    }
  }

  const btn = "rounded-lg border border-white/15 px-3 py-1.5 text-xs text-accent hover:border-white/40 disabled:opacity-50";
  return (
    <button type="button" disabled={busy !== null} onClick={() => go("story")} className={btn}>
      {busy === "story" ? labels.working : labels.story}
    </button>
  );
}
