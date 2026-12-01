import { PrismaClient } from "@prisma/client";
const prisma = new PrismaClient();
const leagues = await prisma.league.findMany({
  orderBy: { createdAt: "desc" },
  include: {
    owner: { select: { name: true, email: true } },
    _count: { select: { memberships: true, events: true } },
  },
});
console.log(`Ligas privadas: ${leagues.length}`);
for (const l of leagues) {
  console.log(
    `- ${l.name} | código ${l.code} | creada ${l.createdAt.toISOString().slice(0, 16)} | dueño ${l.owner.name ?? l.owner.email} | ${l._count.memberships} miembros | ${l._count.events} eventos`
  );
}
await prisma.$disconnect();
