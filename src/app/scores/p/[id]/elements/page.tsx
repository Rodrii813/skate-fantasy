import Link from "next/link";
import { notFound } from "next/navigation";
import { scoresConfigured } from "@/lib/scoresDb";
import { LoginWall, isLoggedIn } from "../../../_components/gate";
import { getElementStats, TOTAL_SPINS, type ElementGroup, type ElementStat } from "@/lib/scoresQueries";
import { Crumbs, NotConfigured } from "../../../_components/ui";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: { id: string } }) {
  if (!scoresConfigured) return { title: "Element success rates" };
  const d = await getElementStats(params.id);
  return { title: d ? `Element success rates · ${d.person.name}` : "Element success rates" };
}

const rateCls = (r: number) => (r >= 0.75 ? "text-accent" : r >= 0.5 ? "text-amber-400" : "text-rose-400");
const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : "–");
const LEVEL_ORDER = ["NL", "B", "1", "2", "3", "4"];
const dash = <span className="text-ice-100/30">–</span>;

const meanQoe = (s: ElementStat) => (s.qoeN ? s.sumQoe / s.qoeN : null);
const meanMark = (s: ElementStat) => (s.markN ? s.markSum / s.markN : null);
const fmtMean = (m: number | null) => (m == null ? "–" : (m > 0 ? "+" : "") + m.toFixed(2));

function Rate({ a, b }: { a: number; b: number }) {
  if (!b) return dash;
  return <span className={`font-semibold ${rateCls(a / b)}`}>{pct(a, b)}</span>;
}

function Levels({ s }: { s: ElementStat }) {
  const keys = Object.keys(s.levels).sort((a, b) => LEVEL_ORDER.indexOf(a) - LEVEL_ORDER.indexOf(b));
  if (!keys.length) return dash;
  return (
    <span className="text-ice-100/70">
      {keys.map((k, i) => (
        <span key={k}>
          {i > 0 && " · "}
          <b className={k === "NL" ? "text-rose-400" : "text-ice-50"}>{k}</b>:{s.levels[k]}
        </span>
      ))}
    </span>
  );
}

const cnt = (n: number, cls = "text-ice-100/70") => (
  <span className={n ? cls : "text-ice-100/30"}>{n || "–"}</span>
);

type Col = { h: string; title?: string; cell: (s: ElementStat) => React.ReactNode };

const qoeCols: Col[] = [
  { h: "QOE medio", cell: (s) => fmtMean(meanQoe(s)) },
  { h: "Media jueces", cell: (s) => fmtMean(meanMark(s)) },
];
const fallCol: Col = { h: "Caídas", cell: (s) => cnt(s.falls, "text-rose-400") };
const jumpCols: Col[] = [
  { h: "Sin error", cell: (s) => <Rate a={s.positive + s.neutral} b={s.qoeN} /> },
  { h: "Positivo", cell: (s) => <span className="text-ice-100/70">{pct(s.positive, s.qoeN)}</span> },
  fallCol,
  { h: "<", title: "Under-rotated", cell: (s) => cnt(s.under) },
  { h: "<<", title: "Half-rotated", cell: (s) => cnt(s.half) },
  { h: "<<<", title: "Downgraded", cell: (s) => cnt(s.down) },
  ...qoeCols,
];

const COLUMNS: Record<ElementGroup, Col[]> = {
  Saltos: jumpCols,
  "Saltos por tipo": [{ h: "En combo", cell: (s) => cnt(s.combo) }, ...jumpCols],
  Piruetas: [
    { h: "Posiciones confirmadas", cell: (s) => (s.posN ? <><Rate a={s.posN - s.noLevel} b={s.posN} /> <span className="text-ice-100/50 text-xs">({s.posN - s.noLevel}/{s.posN})</span></> : dash) },
    { h: "Sin nivel (NL)", cell: (s) => cnt(s.noLevel) },
    fallCol,
    ...qoeCols,
  ],
  "Piruetas por posición": [
    { h: "Con nivel", cell: (s) => <Rate a={s.n - s.noLevel} b={s.n} /> },
    { h: "Sin nivel (NL)", cell: (s) => cnt(s.noLevel) },
    ...qoeCols,
  ],
  "Pasos y secuencias": [
    { h: "Sin error", cell: (s) => <Rate a={s.positive + s.neutral} b={s.qoeN} /> },
    { h: "Niveles", cell: (s) => <Levels s={s} /> },
    fallCol,
    ...qoeCols,
  ],
  Elevaciones: [
    { h: "Sin error", cell: (s) => <Rate a={s.positive + s.neutral} b={s.qoeN} /> },
    { h: "Niveles", cell: (s) => <Levels s={s} /> },
    fallCol,
    ...qoeCols,
  ],
  Otros: [
    { h: "Sin error", cell: (s) => <Rate a={s.positive + s.neutral} b={s.qoeN} /> },
    fallCol,
    ...qoeCols,
  ],
};

const TITLES: Partial<Record<ElementGroup, string>> = {
  Saltos: "Saltos (elemento completo, combinaciones incluidas)",
  "Saltos por tipo": "Saltos (cada salto por separado)",
  Piruetas: "Piruetas (combinación completa)",
  "Piruetas por posición": "Piruetas (por posición)",
};

export default async function ElementRatesPage({ params, searchParams }: { params: { id: string }; searchParams: { d?: string } }) {
  if (!scoresConfigured) return <NotConfigured />;
  if (!(await isLoggedIn())) return <LoginWall what="el detalle de elementos" path={`/scores/p/${params.id}/elements`} />;
  const disc = searchParams.d || undefined;
  const back = `/scores/p/${params.id}${disc ? `?d=${encodeURIComponent(disc)}` : ""}`;
  const data = await getElementStats(params.id, disc);
  if (!data) notFound();
  const { person, stats } = data;
  const groups: ElementGroup[] = ["Saltos", "Saltos por tipo", "Piruetas", "Piruetas por posición", "Pasos y secuencias", "Elevaciones", "Otros"];
  const th = "px-2 py-2 text-right";

  return (
    <div className="space-y-5">
      <Crumbs
        items={[
          { href: "/scores", label: "Resultados" },
          { href: back, label: person.name },
          { label: "Element success rates" },
        ]}
      />
      <div>
        <h1 className="font-display text-3xl font-extrabold tracking-tight text-white">Element success rates</h1>
        <p className="mt-1 text-sm text-ice-100/60">
          <Link href={back} className="text-accent hover:underline">
            {person.name}
          </Link>{" "}
          · {disc ? `modalidad ${disc}` : "sobre todos sus resultados importados"}.
        </p>
        <ul className="mt-2 max-w-3xl list-disc space-y-0.5 pl-4 text-xs text-ice-100/50">
          <li>“Sin error” = porcentaje de veces con QOE ≥ 0.</li>
          <li>“Caídas” = elementos con −3 de todos los jueces (en el acta coincide con la deducción Falls).</li>
          <li>
            &lt;, &lt;&lt;, &lt;&lt;&lt; = saltos under-rotated, half-rotated y downgraded. En “cada salto por separado” se
            cuenta cada salto de una combinación; en “elemento completo”, los saltos marcados de esa combinación.
          </li>
          <li>
            “Posiciones confirmadas” = posiciones de la pirueta que salen con nivel (las que no, salen como NL). “Media
            jueces” es la nota media de los jueces (−3 a +3); “QOE medio” es el QOE en puntos.
          </li>
        </ul>
      </div>

      {stats.length === 0 && <p className="text-sm text-ice-100/60">Sin elementos detallados.</p>}

      {groups.map((g) => {
        const rows = stats.filter((s) => s.group === g);
        if (!rows.length) return null;
        const cols = COLUMNS[g];
        return (
          <div key={g} className="overflow-hidden rounded-2xl border border-white/10">
            <div className="bg-white/10 px-4 py-2 text-xs font-bold uppercase tracking-wider text-ice-100/80">{TITLES[g] ?? g}</div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm tabular-nums">
                <thead>
                  <tr className="text-left text-[11px] uppercase tracking-wider text-ice-100/50">
                    <th className="px-4 py-2">Elemento</th>
                    <th className={th}>Veces</th>
                    {cols.map((c) => (
                      <th key={c.h} className={th} title={c.title}>
                        {c.h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="bg-white/[0.03]">
                  {rows.map((s) => (
                    <tr key={s.key} className="border-t border-white/5">
                      <td className={`px-4 py-1.5 font-semibold ${s.key === TOTAL_SPINS ? "text-gold" : "text-ice-50"}`}>{s.key}</td>
                      <td className="px-2 py-1.5 text-right text-ice-100/60">{s.n}</td>
                      {cols.map((c) => (
                        <td key={c.h} className="px-2 py-1.5 text-right text-ice-100">
                          {c.cell(s)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        );
      })}
    </div>
  );
}
