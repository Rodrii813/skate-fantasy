import { NextResponse } from "next/server";
import { revalidatePath, revalidateTag } from "next/cache";

export const dynamic = "force-dynamic";

// Limpia la caché de datos de Rollart Scores (se llama al terminar de importar actas).
//   Invoke-RestMethod -Method Post -Uri https://rollartfantasy.com/api/scores/revalidate `
//     -Headers @{ Authorization = "Bearer <CRON_SECRET>" }
// Usa el mismo CRON_SECRET que /api/cron/notify.
async function handle(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  revalidateTag("scores");
  revalidatePath("/scores", "layout");
  return NextResponse.json({ ok: true, revalidated: ["scores"] });
}

export const POST = handle;
