import { ImageResponse } from "next/og";
import { signPayload, type ImgPayload } from "@/lib/compareImage";

// Imagen resumen (1200x630) de una comparación, para compartir en redes y como vista previa del enlace.
// Corre en "edge": no toca la base de datos (los datos vienen en la URL, firmados por la página) y así funciona
// igual en Vercel que en Windows. Se cachea una semana en la CDN.
export const runtime = "edge";

const GOLD = "#f5c542";
const MUTED = "#9fb3c2";
const clip = (v: unknown, n: number) => (typeof v === "string" ? v.slice(0, n) : "");

export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  const p = sp.get("p") || "";
  const sig = sp.get("s") || "";
  const headers = { "Cache-Control": "public, s-maxage=604800, stale-while-revalidate=86400" };
  const size = { width: 1200, height: 630 };

  const frame = (children: React.ReactNode) => (
    <div style={{ display: "flex", flexDirection: "column", width: "100%", height: "100%", background: "linear-gradient(160deg,#0c1a26,#10283a)", color: "#fff", padding: 48, fontFamily: "sans-serif" }}>
      {children}
    </div>
  );
  const brand = (
    <div style={{ display: "flex", fontSize: 30, fontWeight: 700 }}>
      Rollart <span style={{ color: GOLD, marginLeft: 10 }}>Scores</span>
    </div>
  );
  const generic = () =>
    new ImageResponse(
      frame(
        <div style={{ display: "flex", flexDirection: "column", flex: 1, alignItems: "center", justifyContent: "center" }}>
          {brand}
        </div>
      ),
      { ...size, headers: { "Cache-Control": "public, s-maxage=3600" } }
    );

  // Solo se dibujan datos firmados por nuestra propia página.
  if (!p || p.length > 3000 || !sig || (await signPayload(p)) !== sig) return generic();
  let d: ImgPayload;
  try {
    d = JSON.parse(p);
  } catch {
    return generic();
  }
  const rows = (Array.isArray(d.r) ? d.r : []).slice(0, 5).map((r) => ({ l: clip(r?.l, 60), a: clip(r?.a, 12), b: clip(r?.b, 12), w: r?.w === "a" || r?.w === "b" ? r.w : "" }));
  const side = (s: ImgPayload["a"]) => ({ n: clip(s?.n, 60), c: clip(s?.c, 8), s: clip(s?.s, 60) });
  const A = side(d.a);
  const B = side(d.b);

  const name = (s: typeof A) => (
    <div style={{ display: "flex", flexDirection: "column", width: 420 }}>
      <div style={{ display: "flex", fontSize: s.n.length > 22 ? 32 : 40, fontWeight: 800, lineHeight: 1.1 }}>{s.n}</div>
      <div style={{ display: "flex", fontSize: 24, color: MUTED, marginTop: 8 }}>{[s.c, s.s].filter(Boolean).join(" · ") || " "}</div>
    </div>
  );

  return new ImageResponse(
    frame(
      <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          {brand}
          <div style={{ display: "flex", fontSize: 24, color: MUTED }}>{clip(d.m, 40)}</div>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", marginTop: 22 }}>
          {name(A)}
          {name(B)}
        </div>
        <div style={{ display: "flex", flexDirection: "column", marginTop: 28 }}>
          {rows.map((r, i) => (
            <div key={i} style={{ display: "flex", alignItems: "center", height: 56, borderTop: "1px solid rgba(255,255,255,0.12)" }}>
              <div style={{ display: "flex", width: 240, fontSize: 40, fontWeight: 800, color: r.w === "a" ? GOLD : "#fff" }}>{r.a}</div>
              <div style={{ display: "flex", flex: 1, justifyContent: "center", fontSize: 26, color: MUTED }}>{r.l}</div>
              <div style={{ display: "flex", width: 240, justifyContent: "flex-end", fontSize: 40, fontWeight: 800, color: r.w === "b" ? GOLD : "#fff" }}>{r.b}</div>
            </div>
          ))}
        </div>
        <div style={{ display: "flex", flex: 1 }} />
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 24 }}>
          <div style={{ display: "flex", color: "#fff", fontWeight: 700 }}>rollartfantasy.com/scores</div>
          <div style={{ display: "flex", color: "#2fb6a3", fontWeight: 700 }}>@rollartfantasy</div>
        </div>
      </div>
    ),
    { ...size, headers }
  );
}
