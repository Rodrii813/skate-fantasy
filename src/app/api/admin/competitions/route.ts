import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/adminAuth";
import { parseCircuit, parseModalities, parseDateStatus } from "@/lib/competitionMeta";
import { invalidateCompetitions } from "@/lib/competitionsCache";

// Con fecha "por determinar" no hace falta escribir fechas: se guarda un marcador (31 de diciembre de la temporada).
function datesFor(startDate: unknown, endDate: unknown, season: unknown, dateStatus: unknown) {
  if (parseDateStatus(dateStatus) === "TBD" && (!startDate || !endDate)) {
    const placeholder = new Date(`${season || new Date().getFullYear()}-12-31T00:00:00.000Z`);
    return { startDate: placeholder, endDate: placeholder };
  }
  return { startDate: new Date(startDate as string), endDate: new Date(endDate as string) };
}

export async function GET() {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  try {
    const comps = await prisma.competition.findMany({
      orderBy: { startDate: "desc" },
      include: { _count: { select: { events: true } } },
    });
    return NextResponse.json(comps);
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  try {
    const body = await req.json();
    const { name, location, website, startDate, endDate, timezone, season, circuit, modalities, dateStatus } = body;

    const comp = await prisma.competition.create({
      data: {
        name,
        location: location || null,
        website: website || null,
        ...datesFor(startDate, endDate, season, dateStatus),
        dateStatus: parseDateStatus(dateStatus),
        circuit: parseCircuit(circuit),
        modalities: parseModalities(modalities),
        ...(timezone ? { timezone } : {}),
        ...(season ? { season: String(season) } : {}),
      },
    });
    invalidateCompetitions();
    return NextResponse.json({ ok: true, competition: comp });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function PUT(req: Request) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  try {
    const body = await req.json();
    const { id, name, location, website, startDate, endDate, timezone, season, circuit, modalities, dateStatus } = body;

    const comp = await prisma.competition.update({
      where: { id },
      data: {
        name,
        location: location || null,
        website: website || null,
        ...datesFor(startDate, endDate, season, dateStatus),
        dateStatus: parseDateStatus(dateStatus),
        circuit: parseCircuit(circuit),
        modalities: parseModalities(modalities),
        ...(timezone ? { timezone } : {}),
        ...(season ? { season: String(season) } : {}),
      },
    });
    invalidateCompetitions();
    return NextResponse.json({ ok: true, competition: comp });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    if (!id) return NextResponse.json({ error: "Falta el ID" }, { status: 400 });

    // Borrado en cascada
    await prisma.competition.delete({ where: { id } });
    invalidateCompetitions();
    return NextResponse.json({ ok: true });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
