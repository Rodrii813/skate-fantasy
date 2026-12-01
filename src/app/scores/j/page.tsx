import Link from "next/link";
import { scoresConfigured } from "@/lib/scoresDb";
import { LoginWall, isLoggedIn } from "../_components/gate";
import { getJudges } from "@/lib/scoresQueries";
import { Crumbs, NotConfigured } from "../_components/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Jueces" };

export default async function JudgesPage({ searchParams }: { searchParams: { q?: string } }) {
  if (!scoresConfigured) return <NotConfigured />;
  if (!(await isLoggedIn())) return <LoginWall what="los jueces" path={"/scores/j"} />;
  const all = await getJudges();
  const q = (searchParams.q ?? "").trim().toLowerCase();
  const judges = q ? all.filter((j) => j.name.toLowerCase().includes(q) || j.country.toLowerCase() === q) : all;
  return (
    <div className="space-y-5">
      <Crumbs items={[{ href: "/scores", label: "Resultados" }, { label: "Jueces" }]} />
      <h1 className="font-display text-3xl font-extrabold tracking-tight text-white">Jueces</h1>
      <form className="max-w-sm">
        <input
          name="q"
          defaultValue={searchParams.q ?? ""}
          placeholder="Buscar juez o país (ESP, ITA…)"
          className="w-full rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-sm text-ice-50 placeholder:text-ice-100/40 focus:outline-none focus:ring-1 focus:ring-accent"
        />
      </form>
      {!judges.length ? (
        <p className="text-sm text-ice-100/50">
          No hay jueces guardados todavía. Vuelve a importar las actas (con <code>--apply</code>) para guardar el panel de cada segmento.
        </p>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-white/10 bg-white/[0.03]">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-xs text-ice-100/50">
                <th className="px-3 py-2 text-left font-medium">Juez</th>
                <th className="px-3 py-2 text-left font-medium">País</th>
                <th className="px-3 py-2 text-right font-medium">Segmentos</th>
                <th className="px-3 py-2 text-right font-medium">Competiciones</th>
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
                  <td className="px-3 py-2 text-ice-100/70">{j.country}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{j.segments}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{j.comps}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
