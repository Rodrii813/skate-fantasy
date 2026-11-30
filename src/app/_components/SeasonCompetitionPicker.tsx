import Link from "next/link";
import { listSeasons, pickDefaultCompetition, type SeasonCompetition } from "@/lib/seasons";

// Selector en dos niveles: Temporada (pestañas, la más reciente primero) y,
// debajo, las competiciones de esa temporada. Las pruebas y segmentos se
// eligen dentro de cada competición, en la propia página.
// `hrefPrefix` es lo que va antes del id, p.ej. "/fantasy?competition=".
export default function SeasonCompetitionPicker({
  competitions,
  activeId,
  hrefPrefix,
  seasonLabel,
  accent = "indigo",
}: {
  competitions: SeasonCompetition[];
  activeId: string | null | undefined;
  hrefPrefix: string;
  seasonLabel: string;
  accent?: "indigo";
}) {
  if (competitions.length === 0) return null;

  const active = competitions.find((c) => c.id === activeId) ?? pickDefaultCompetition(competitions);
  const seasons = listSeasons(competitions);
  const inSeason = competitions
    .filter((c) => c.season === active.season)
    .sort((a, b) => a.startDate.getTime() - b.startDate.getTime());

  const activeCls = "bg-indigo-600 border-indigo-500 text-white shadow-md shadow-indigo-900/20";
  const idleCls = "bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700";

  return (
    <div className="space-y-2">
      {seasons.length > 1 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{seasonLabel}</span>
          {seasons.map((s) => {
            const target = pickDefaultCompetition(competitions.filter((c) => c.season === s));
            return (
              <Link
                key={s}
                href={`${hrefPrefix}${target.id}`}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
                  s === active.season ? activeCls : idleCls
                }`}
              >
                {s}
              </Link>
            );
          })}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        {inSeason.map((c) => (
          <Link
            key={c.id}
            href={`${hrefPrefix}${c.id}`}
            className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition ${
              c.id === active.id ? activeCls : idleCls
            }`}
          >
            {c.name}
          </Link>
        ))}
      </div>
    </div>
  );
}
