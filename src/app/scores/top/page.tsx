import Link from "next/link";
import { scoresConfigured } from "@/lib/scoresDb";
import { LoginWall, isLoggedIn } from "../_components/gate";
import { getTop, getTopOptions } from "@/lib/scoresQueries";
import { NotConfigured, RankBadge, SkaterLink, f2, fmtDate } from "../_components/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Rankings" };

type SP = Record<string, string | string[] | undefined>;
const arr = (v: string | string[] | undefined): string[] => (v == null ? [] : Array.isArray(v) ? v : [v]).filter(Boolean);
const one = (v: string | string[] | undefined) => arr(v)[0];

const GENDER_LABEL: Record<string, string> = { MEN: "Hombres", LADIES: "Mujeres", NONE: "Parejas / mixto" };
const METRICS = [
  { id: "short", label: "Programa corto / 1.er segmento" },
  { id: "long", label: "Programa largo / 2.º segmento" },
  { id: "combined", label: "Nota combinada (total de la prueba)" },
];
const STATS = [
  { id: "total", label: "Total del segmento" },
  { id: "tes", label: "Nota técnica (TES)" },
  { id: "pcs", label: "Componentes (PCS)" },
];

export default async function TopPage({ searchParams }: { searchParams: SP }) {
  if (!scoresConfigured) return <NotConfigured />;
  if (!(await isLoggedIn())) return <LoginWall what="los rankings" path={"/scores/top"} />;
  const opt = await getTopOptions();
  const first = !Object.keys(searchParams).length;

  const discs = first ? (opt.disciplines.includes("Free Skating") ? ["Free Skating"] : opt.disciplines.slice(0, 1)) : arr(searchParams.d);
  const genders = arr(searchParams.g);
  const cats = arr(searchParams.c);
  const circuits = arr(searchParams.k);
  const countries = (one(searchParams.p) || "")
    .split(/[\s,;]+/)
    .map((x) => x.trim().toUpperCase())
    .filter(Boolean);
  const comp = (one(searchParams.q) || "").trim();
  const skater = (one(searchParams.b) || "").trim();
  const unique = one(searchParams.u) === "1";
  const seasons = opt.seasons;
  const lo = seasons[0] ?? "";
  const hi = seasons[seasons.length - 1] ?? "";
  let from = one(searchParams.from) && seasons.includes(one(searchParams.from)!) ? one(searchParams.from)! : lo;
  let to = one(searchParams.to) && seasons.includes(one(searchParams.to)!) ? one(searchParams.to)! : hi;
  if (from > to) [from, to] = [to, from];
  const metric = (METRICS.find((m) => m.id === one(searchParams.m))?.id ?? "long") as "short" | "long" | "combined";
  const stat = (STATS.find((s) => s.id === one(searchParams.s))?.id ?? "total") as "total" | "tes" | "pcs";
  const limit = [25, 50, 100, 200].includes(Number(one(searchParams.n))) ? Number(one(searchParams.n)) : 50;

  const rows = await getTop({ discs, genders, cats, circuits, countries, comp, skater, from, to, metric, stat, unique, limit });

  const summary = [
    discs.length ? discs.join(", ") : "Todas las modalidades",
    genders.length ? genders.map((g) => GENDER_LABEL[g]).join(" + ") : "todos los géneros",
    cats.length ? cats.map((c) => (c === "NONE" ? "sin categoría" : c)).join(" + ") : "todas las categorías",
    from === to ? from : `${from}–${to}`,
    METRICS.find((m) => m.id === metric)?.label,
    ...(circuits.length ? [circuits.join(" + ")] : []),
    ...(countries.length ? [countries.join(", ")] : []),
    ...(comp ? [`“${comp}”`] : []),
    ...(skater ? [`“${skater}”`] : []),
    ...(unique ? ["mejor marca por patinador"] : []),
  ].join(" · ");
  const genderOpts = ["MEN", "LADIES", ...(opt.hasNoGender ? ["NONE"] : [])];
  const catOpts = [...opt.categories, ...(opt.hasNoCategory ? ["NONE"] : [])];
  const chk = "accent-indigo-500";
  const box = "flex flex-wrap gap-x-4 gap-y-1.5";
  const label = "text-[11px] font-semibold uppercase tracking-wider text-ice-100/50 mb-1.5";
  const sel = "rounded-lg border border-white/15 bg-[#161b2e] px-2.5 py-1.5 text-sm text-white [color-scheme:dark]";
  const inp = "rounded-lg border border-white/15 bg-[#161b2e] px-2.5 py-1.5 text-sm text-white placeholder:text-ice-100/30 [color-scheme:dark]";

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-3xl font-extrabold tracking-tight text-white">Rankings</h1>
        <p className="text-sm text-ice-100/60 mt-1">
          Mejores notas del histórico. Marca varias opciones para mezclarlas; si no marcas ninguna en un grupo, entran todas.
        </p>
      </div>

      <details open={first} className="group rounded-2xl border border-white/10 bg-white/[0.03]">
        <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 text-sm">
          <span className="font-bold text-white">Filtros</span>
          <span className="text-xs text-ice-100/60">{summary}</span>
          <span className="ml-auto text-xs text-accent group-open:hidden">Mostrar ▾</span>
          <span className="ml-auto hidden text-xs text-accent group-open:inline">Ocultar ▴</span>
        </summary>
      <form method="get" className="space-y-4 border-t border-white/10 p-4">
        <div className="grid gap-4 md:grid-cols-3">
          <div>
            <div className={label}>Modalidad</div>
            <div className={box}>
              {opt.disciplines.map((d) => (
                <label key={d} className="flex items-center gap-1.5 text-sm">
                  <input type="checkbox" name="d" value={d} defaultChecked={discs.includes(d)} className={chk} /> {d}
                </label>
              ))}
            </div>
          </div>
          <div>
            <div className={label}>Género</div>
            <div className={box}>
              {genderOpts.map((g) => (
                <label key={g} className="flex items-center gap-1.5 text-sm">
                  <input type="checkbox" name="g" value={g} defaultChecked={genders.includes(g)} className={chk} /> {GENDER_LABEL[g]}
                </label>
              ))}
            </div>
          </div>
          <div>
            <div className={label}>Categoría</div>
            <div className={box}>
              {catOpts.map((c) => (
                <label key={c} className="flex items-center gap-1.5 text-sm">
                  <input type="checkbox" name="c" value={c} defaultChecked={cats.includes(c)} className={chk} /> {c === "NONE" ? "Sin categoría" : c}
                </label>
              ))}
            </div>
          </div>
        </div>

        {opt.circuits.length > 0 && (
          <div>
            <div className={label}>Circuito</div>
            <div className={box}>
              {opt.circuits.map((k) => (
                <label key={k} className="flex items-center gap-1.5 text-sm">
                  <input type="checkbox" name="k" value={k} defaultChecked={circuits.includes(k)} className={chk} /> {k}
                </label>
              ))}
            </div>
          </div>
        )}

        <div className="grid gap-4 md:grid-cols-3">
          <div>
            <div className={label}>País (códigos)</div>
            <input name="p" defaultValue={countries.join(", ")} placeholder="ESP, ITA, FRA" className={inp + " w-full"} />
          </div>
          <div>
            <div className={label}>Competición contiene</div>
            <input name="q" defaultValue={comp} placeholder="World Skate Games" className={inp + " w-full"} />
          </div>
          <div>
            <div className={label}>Patinador contiene</div>
            <input name="b" defaultValue={skater} placeholder="Nombre" className={inp + " w-full"} />
          </div>
        </div>

        <div className="flex flex-wrap items-end gap-4">
          <div>
            <div className={label}>Temporadas</div>
            <div className="flex items-center gap-2 text-sm">
              <select name="from" defaultValue={from} className={sel}>
                {seasons.map((s) => <option key={s} value={s} className="bg-[#161b2e] text-white">{s}</option>)}
              </select>
              <span className="text-ice-100/50">a</span>
              <select name="to" defaultValue={to} className={sel}>
                {seasons.map((s) => <option key={s} value={s} className="bg-[#161b2e] text-white">{s}</option>)}
              </select>
            </div>
          </div>
          <div>
            <div className={label}>Ranking de</div>
            <select name="m" defaultValue={metric} className={sel}>
              {METRICS.map((m) => <option key={m.id} value={m.id} className="bg-[#161b2e] text-white">{m.label}</option>)}
            </select>
          </div>
          <div>
            <div className={label}>Nota</div>
            <select name="s" defaultValue={stat} className={sel} disabled={metric === "combined"}>
              {STATS.map((s) => <option key={s.id} value={s.id} className="bg-[#161b2e] text-white">{s.label}</option>)}
            </select>
          </div>
          <div>
            <div className={label}>Mostrar</div>
            <select name="n" defaultValue={String(limit)} className={sel}>
              {[25, 50, 100, 200].map((n) => <option key={n} value={n} className="bg-[#161b2e] text-white">Top {n}</option>)}
            </select>
          </div>
          <label className="flex items-center gap-1.5 pb-2 text-sm">
            <input type="checkbox" name="u" value="1" defaultChecked={unique} className={chk} /> Solo la mejor marca de cada patinador
          </label>
          <button type="submit" className="rounded-lg bg-indigo-600 hover:bg-indigo-500 px-4 py-2 text-sm font-bold text-white transition">
            Aplicar
          </button>
          <Link href="/scores/top" className="text-xs text-ice-100/50 hover:underline pb-2">Restablecer</Link>
        </div>
        {metric === "combined" && (
          <p className="text-[11px] text-ice-100/40">La nota combinada es el total de la prueba (suma de segmentos); TES y PCS no aplican.</p>
        )}
      </form>
      </details>

      {rows.length === 0 ? (
        <p className="text-ice-100/60 text-sm">Sin resultados con estos filtros.</p>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-white/10">
          <table className="w-full text-sm">
            <thead className="bg-white/10 text-xs uppercase tracking-wider text-ice-100/70">
              <tr>
                <th className="px-3 py-2 text-left w-12">#</th>
                <th className="px-3 py-2 text-left">Patinador</th>
                <th className="px-3 py-2 text-left">Prueba</th>
                <th className="px-3 py-2 text-left hidden md:table-cell">Competición</th>
                <th className="px-3 py-2 text-right">{metric === "combined" ? "Total" : STATS.find((s) => s.id === stat)?.label.split(" ")[0]}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {rows.map((r, i) => {
                const href = r.segmentId ? `/scores/s/${r.segmentId}?entry=${r.entry.id}` : `/scores/e/${r.event.id}`;
                return (
                  <tr key={(r.segmentId ?? r.event.id) + r.entry.id} className="hover:bg-white/5">
                    <td className="px-3 py-2.5"><RankBadge rank={i + 1} /></td>
                    <td className="px-3 py-2.5">
                      <SkaterLink person={r.entry.person} partner={r.entry.partner} />
                      <div className="text-[11px] text-ice-100/40">{r.entry.country || r.entry.club || ""}</div>
                    </td>
                    <td className="px-3 py-2.5 text-xs text-ice-100/70">
                      {r.event.name}
                      {r.segment && <div className="text-ice-100/40">{r.segment}</div>}
                    </td>
                    <td className="px-3 py-2.5 text-xs text-ice-100/60 hidden md:table-cell">
                      <Link href={`/scores/c/${r.event.competition.id}`} className="hover:underline">{r.event.competition.name}</Link>
                      <div className="text-ice-100/40">{r.event.competition.season}{r.date ? ` · ${fmtDate(r.date)}` : ""}</div>
                    </td>
                    <td className="px-3 py-2.5 text-right font-bold tabular-nums">
                      <Link href={href} className="text-accent hover:underline">{f2(r.value)}</Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
