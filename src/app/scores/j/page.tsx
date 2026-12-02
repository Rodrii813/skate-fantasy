import Link from "next/link";
import { scoresConfigured } from "@/lib/scoresDb";
import { LoginWall, isLoggedIn } from "../_components/gate";
import { getJudges } from "@/lib/scoresQueries";
import { getT } from "@/lib/scoresT";
import { Crumbs, Flag, NotConfigured } from "../_components/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Jueces" };

export default async function JudgesPage({ searchParams }: { searchParams: { q?: string } }) {
  if (!scoresConfigured) return <NotConfigured />;
  const t = getT();
  if (!(await isLoggedIn())) return <LoginWall what={t("what_judges")} path={"/scores/j"} />;
  const all = await getJudges();
  const q = (searchParams.q ?? "").trim().toLowerCase();
  const judges = q ? all.filter((j) => j.name.toLowerCase().includes(q) || j.country.toLowerCase() === q) : all;
  return (
    <div className="space-y-5">
      <Crumbs items={[{ href: "/scores", label: t("results") }, { label: t("judges") }]} />
      <h1 className="font-display text-2xl font-extrabold sm:text-3xl tracking-tight text-white">{t("judges")}</h1>
      <form className="w-full sm:max-w-sm">
        <input
          name="q"
          defaultValue={searchParams.q ?? ""}
          placeholder={t("judge_search_ph")}
          className="w-full rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-sm text-ice-50 placeholder:text-ice-100/40 focus:outline-none focus:ring-1 focus:ring-accent"
        />
      </form>
      {!judges.length ? (
        <p className="text-sm text-ice-100/50">
          {t("no_judges")}
        </p>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-white/10 bg-white/[0.03]">
          <table className="w-full text-[13px] sm:text-sm">
            <thead>
              <tr className="text-xs text-ice-100/50">
                <th className="px-3 py-2 text-left font-medium">{t("judge")}</th>
                <th className="px-2 py-2 text-left font-medium">{t("country")}</th>
                <th className="px-2 py-2 text-right font-medium">{t("seg_short")}</th>
                <th className="px-2 py-2 text-right font-medium sm:px-3"><span className="sm:hidden">{t("comp_short")}</span><span className="hidden sm:inline">{t("comp_long")}</span></th>
              </tr>
            </thead>
            <tbody>
              {judges.map((j) => (
                <tr key={j.key} className="border-t border-white/5">
                  <td className="px-3 py-2">
                    <Link href={`/scores/j/${j.key}`} className="text-accent hover:underline">
                      {j.name}
                    </Link>
                  </td>
                  <td className="px-2 py-2 text-ice-100/70"><Flag code={j.country} /></td>
                  <td className="px-2 py-2 text-right tabular-nums">{j.segments}</td>
                  <td className="px-2 py-2 text-right tabular-nums sm:px-3">{j.comps}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
