import type { Metadata } from "next";
import { getLocale } from "@/lib/i18n/getLocale";
import { intlLocale } from "@/lib/i18n/config";
import { entriesByDate, pick } from "@/lib/scoresChangelog";

export const metadata: Metadata = { title: "What's new" };

const TXT = {
  es: { title: "Novedades", sub: "Mejoras de Rollart Scores y competiciones añadidas, de lo más reciente a lo más antiguo.", added: "Competiciones añadidas", improve: "Mejora" },
  en: { title: "What's new", sub: "Rollart Scores improvements and added competitions, newest first.", added: "Competitions added", improve: "Improvement" },
  it: { title: "Novità", sub: "Miglioramenti di Rollart Scores e competizioni aggiunte, dalla più recente.", added: "Competizioni aggiunte", improve: "Miglioria" },
} as const;

export default function NovedadesPage() {
  const locale = getLocale();
  const x = TXT[locale];
  const fmt = (d: string) =>
    new Date(d + "T12:00:00Z").toLocaleDateString(intlLocale(locale), { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-semibold text-white sm:text-3xl">{x.title}</h1>
        <p className="mt-1 text-sm text-ice-100/60">{x.sub}</p>
      </div>
      {entriesByDate().map((g) => (
        <section key={g.date} className="space-y-3">
          <h2 className="text-xs font-bold uppercase tracking-wider text-gold">{fmt(g.date)}</h2>
          {g.entries.map((e, i) => (
            <article key={i} className="rounded-2xl border border-white/10 bg-white/5 p-4">
              <span className="text-[10px] font-bold uppercase tracking-wider text-accent">
                {e.kind === "competitions" ? x.added : x.improve}
              </span>
              <h3 className="mt-1 text-base font-bold text-white">{pick(e.title, locale)}</h3>
              <p className="mt-1 text-sm leading-relaxed text-ice-100/70">{pick(e.body, locale)}</p>
              {e.kind === "competitions" && (
                <ul className="mt-3 grid gap-1 text-sm text-ice-100/80 sm:grid-cols-2">
                  {e.items.map((n) => (
                    <li key={n} className="break-words">• {n}</li>
                  ))}
                </ul>
              )}
            </article>
          ))}
        </section>
      ))}
    </div>
  );
}
