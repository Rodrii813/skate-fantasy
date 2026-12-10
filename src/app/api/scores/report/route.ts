import { NextResponse } from "next/server";
import { sendScoresReportEmail } from "@/lib/email";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rateLimit";

// Botón "Reportar un error" de Rollart Scores. Sin login a propósito (lo usa cualquier visitante), así que:
// honeypot ("website"), límite por IP y límites de longitud. Solo se aceptan páginas de /scores.
const LIMIT = 5;
const WINDOW_MS = 60 * 60 * 1000;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function POST(req: Request) {
  try {
    const limit = checkRateLimit(`scores-report:${getClientIp(req)}`, LIMIT, WINDOW_MS);
    if (!limit.allowed) return rateLimitResponse(limit, "Demasiados reportes desde aquí. Prueba de nuevo más tarde.");

    const body = await req.json();
    const { message, email, path, title, website } = body ?? {};

    // Honeypot: un bot rellena el campo oculto; respondemos "ok" sin enviar nada.
    if (typeof website === "string" && website.trim() !== "") return NextResponse.json({ ok: true });

    const msg = typeof message === "string" ? message.trim() : "";
    const contact = typeof email === "string" ? email.trim() : "";
    const p = typeof path === "string" ? path.trim() : "";
    const pageTitle = typeof title === "string" ? title.trim().slice(0, 200) : "";

    if (msg.length < 5) return NextResponse.json({ error: "Cuéntanos qué error has visto." }, { status: 400 });
    if (msg.length > 2000) return NextResponse.json({ error: "El mensaje es demasiado largo (máx. 2000 caracteres)." }, { status: 400 });
    if (contact && (contact.length > 200 || !EMAIL_RE.test(contact))) return NextResponse.json({ error: "Email no válido." }, { status: 400 });
    // Solo una ruta interna de Scores (nada de enlaces externos en el correo).
    if (!p.startsWith("/scores") || p.length > 500 || /[\s<>"']/.test(p)) return NextResponse.json({ error: "Página no válida." }, { status: 400 });

    const origin = req.headers.get("origin");
    const pageUrl = origin && /^https?:\/\/[^\s/]+$/.test(origin) ? origin + p : p;

    await sendScoresReportEmail({ message: msg, pageUrl, pageTitle, email: contact || undefined });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Error enviando reporte de Scores:", error);
    return NextResponse.json({ error: "Error interno del servidor" }, { status: 500 });
  }
}
