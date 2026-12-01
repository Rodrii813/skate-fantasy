import Link from "next/link";

export const f2 = (n: number | null | undefined) => (n == null ? "–" : Number(n).toFixed(2));

export function RankBadge({ rank }: { rank: number | null | undefined }) {
  if (rank == null) return <span className="text-ice-100/40">–</span>;
  const cls =
    rank === 1
      ? "bg-gold text-black"
      : rank === 2
      ? "bg-silver text-black"
      : rank === 3
      ? "bg-bronze text-white"
      : "bg-white/10 text-ice-100";
  return (
    <span className={`inline-flex min-w-[1.6rem] justify-center rounded-md px-1.5 text-xs font-bold ${cls}`}>
      {rank}
    </span>
  );
}

type PersonLite = { id: string; name: string };

export function SkaterLink({ person, partner }: { person: PersonLite; partner?: PersonLite | null }) {
  return (
    <span>
      <Link href={`/scores/p/${person.id}`} className="text-accent hover:underline">
        {person.name}
      </Link>
      {partner && (
        <>
          {" / "}
          <Link href={`/scores/p/${partner.id}`} className="text-accent hover:underline">
            {partner.name}
          </Link>
        </>
      )}
    </span>
  );
}

export function Crumbs({ items }: { items: { href?: string; label: string }[] }) {
  return (
    <nav className="text-xs text-ice-100/50 flex flex-wrap gap-1.5">
      {items.map((it, i) => (
        <span key={i} className="flex gap-1.5">
          {it.href ? (
            <Link href={it.href} className="hover:text-ice-50 hover:underline">
              {it.label}
            </Link>
          ) : (
            <span className="text-ice-100/80">{it.label}</span>
          )}
          {i < items.length - 1 && <span>/</span>}
        </span>
      ))}
    </nav>
  );
}

export function NotConfigured() {
  return (
    <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-6 text-sm text-amber-100">
      Falta la variable <code>SCORES_DATABASE_URL</code> (la base de datos de Scores).
    </div>
  );
}

export function fmtDate(d: Date | string | null | undefined) {
  if (!d) return "";
  return new Date(d).toLocaleDateString("es-ES", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" });
}
