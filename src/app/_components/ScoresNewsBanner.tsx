import Link from "next/link";
import { getLocale } from "@/lib/i18n/getLocale";
import { ENTRIES, pick } from "@/lib/scoresChangelog";

// Banner de la home: últimas novedades de Scores (las 3 más recientes) con enlace a la página completa.
const TXT = {
  es: { head: "Novedades en Rollart Scores", all: "Ver todas las novedades →" },
  en: { head: "What's new in Rollart Scores", all: "See everything new →" },
  it: { head: "Novità su Rollart Scores", all: "Vedi tutte le novità →" },
} as const;

export default function ScoresNewsBanner() {
  const locale = getLocale();
  const x = TXT[locale];
  const top = ENTRIES.slice(0, 3);
  return (
    <section className="rounded-2xl border border-white/10 bg-white/5 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-bold text-white">🆕 {x.head}</h2>
        <Link href="/scores/novedades" className="text-xs font-medium text-cyan-400 hover:underline">
          {x.all}
        </Link>
      </div>
      <ul className="mt-2 space-y-1 text-xs text-ice-100/70">
        {top.map((e, i) => (
          <li key={i}>• {pick(e.title, locale)}</li>
        ))}
      </ul>
    </section>
  );
}
