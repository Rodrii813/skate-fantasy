import Link from "next/link";
import { scoresConfigured } from "@/lib/scoresDb";
import { LoginWall, isLoggedIn } from "../_components/gate";
import { getRecords, getTopOptions } from "@/lib/scoresQueries";
import { NotConfigured, RankBadge, SkaterLink, f2, fmtDate } from "../_components/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Récords" };

type SP = Record<string, string | string[] | undefined>;
const arr = (v: string | string[] | undefined): string[] => (v == null ? [] : Array.isArray(v) ? v : [v]).filter(Boolean);
const one = (v: string | string[] | undefined) => arr(v)[0];

const GENDER_LABEL: Record<string, string> = { MEN: "Hombres", LADIES: "Mujeres", NONE: "Parejas / mixto" };
const GROUPS = [
  { id: "all", label: "Todos los elementos" },
  { id: "g:Saltos", label: "Todos los saltos" },
  { id: "g:Piruetas", label: "Todas las piruetas" },
  { id: "g:Pasos y secuencias", label: "Pasos y secuencias" },
  { id: "g:Elevaciones", label: "Elevaciones" },
];
// Nombres legibles de los tipos que trae el acta; el resto se muestra tal cual.
const TYPE_LABEL: Record<string, string> = {
  Jump: "Saltos individuales",
  ComboJump: "Combinaciones de saltos",
  Spin: "Piruetas individuales",
  ComboSpin: "Combinaciones de piruetas",
  "Step Sequence": "Secuencias de pasos",
};
const typeLabel = (t: string) => TYPE_LABEL[t] ?? t;

export default async function TopPage({ searchParams }: { searchParams: SP }) {
  if (!scoresConfigured) return <NotConfigured />;
  if (!(await isLoggedIn())) return <LoginWall what="los récords de elementos" path={"/scores/records"} />;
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
  const kind = one(searchParams.m) || "g:Saltos";
  const element = (one(searchParams.e) || "").trim();
  const limit = [25, 50, 100, 200].includes(Number(one(searchParams.n))) ? Number(one(searchParams.n)) : 50;

  const { rows, types } = await getRecords({ discs, genders, cats, circuits, countries, comp, skater, from, to, group: kind, element, unique, limit });
  const kindLabel = kind.startsWith("t:") ? typeLabel(kind.slice(2)) : GROUPS.find((g) => g.id === kind)?.label ?? "";

  const summary = [
    discs.length ? discs.join(", ") : "Todas las modalidades",
    genders.length ? genders.map((g) => GENDER_LABEL[g]).join(" + ") : "todos los géneros",
    cats.length ? cats.map((c) => (c === "NONE" ? "sin categoría" : c)).join(" + ") : "todas las categorías",
    from === to ? from : `${from}–${to}`,
    kindLabel,
    ...(element ? [`“${element}”`] : []),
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
        <h1 className="font-display text-3xl font-extrabold tracking-tight text-white">Récords de elementos</h1>
        <p className="text-sm text-ice-100/60 mt-1">
          Los elementos con más valor realizados (base + GOE). Marca varias opciones para mezclarlas; si no marcas ninguna en un grupo, entran todas.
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
            <div className={label}>Tipo de elemento</div>
            <select name="m" defaultValue={kind} className={sel}>
              <optgroup label="Agrupados" className="bg-[#161b2e] text-white">
                {GROUPS.map((g) => <option key={g.id} value={g.id} className="bg-[#161b2e] text-white">{g.label}</option>)}
              </optgroup>
              <optgroup label="Tipo exacto (según el acta)" className="bg-[#161b2e] text-white">
                {types.map((t) => <option key={t.type} value={"t:" + t.type} className="bg-[#161b2e] text-white">{typeLabel(t.type)}</option>)}
              </optgroup>
            </select>
          </div>
          <div>
            <div className={label}>Código contiene</div>
            <input name="e" defaultValue={element} placeholder="4Lz, 3A, ChSt…" className={inp + " w-32"} />
          </div>
          <div>
            <div className={label}>Mostrar</div>
            <select name="n" defaultValue={String(limit)} className={sel}>
              {[25, 50, 100, 200].map((n) => <option key={n} value={n} className="bg-[#161b2e] text-white">Top {n}</option>)}
            </select>
          </div>
          <label className="flex items-center gap-1.5 pb-2 text-sm">
            <input type="checkbox" name="u" value="1" defaultChecked={unique} className={chk} /> Solo el mejor de cada patinador
          </label>
          <button type="submit" className="rounded-lg bg-indigo-600 hover:bg-indigo-500 px-4 py-2 text-sm font-bold text-white transition">
            Aplicar
          </button>
          <Link href="/scores/records" className="text-xs text-ice-100/50 hover:underline pb-2">Restablecer</Link>
        </div>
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
                <th className="px-3 py-2 text-left">Elemento</th>
                <th className="px-3 py-2 text-left">Patinador</th>
                <th className="px-3 py-2 text-left hidden md:table-cell">Competición</th>
                <th className="px-3 py-2 text-right hidden sm:table-cell">Base</th>
                <th className="px-3 py-2 text-right">Valor</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {rows.map((r, i) => (
                <tr key={r.segmentId + r.entry.id + i} className="hover:bg-white/5">
                  <td className="px-3 py-2.5"><RankBadge rank={i + 1} /></td>
                  <td className="px-3 py-2.5 font-semibold text-white">
                    {r.code}
                    <div className="text-[11px] font-normal text-ice-100/40">{typeLabel(r.type)}</div>
                  </td>
                  <td className="px-3 py-2.5">
                    <SkaterLink person={r.entry.person} partner={r.entry.partner} />
                    <div className="text-[11px] text-ice-100/40">{r.entry.country || r.entry.club || ""}</div>
                  </td>
                  <td className="px-3 py-2.5 text-xs text-ice-100/60 hidden md:table-cell">
                    <Link href={`/scores/c/${r.event.competition.id}`} className="hover:underline">{r.event.competition.name}</Link>
                    <div className="text-ice-100/40">{r.event.name} · {r.segmentName} · {r.event.competition.season}{r.date ? ` · ${fmtDate(r.date)}` : ""}</div>
                  </td>
                  <td className="px-3 py-2.5 text-right text-xs text-ice-100/50 tabular-nums hidden sm:table-cell">{f2(r.base)}</td>
                  <td className="px-3 py-2.5 text-right font-bold tabular-nums">
                    <Link href={`/scores/s/${r.segmentId}?entry=${r.entry.id}`} className="text-accent hover:underline">{f2(r.value)}</Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
