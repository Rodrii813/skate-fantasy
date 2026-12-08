import { getLocale } from "@/lib/i18n/getLocale";
import { RECAP_YEARS } from "@/lib/recapConfig";

// Banner del Recap: buscador de patinador que lleva directo a su Recap.
// Sale en la portada de la web y en la de Scores. Si Scores no está configurado no se muestra.
const TEXT = {
  es: { title: (y: string) => `Tu temporada ${y} en imágenes`, sub: "Busca tu nombre y descarga tu Recap para compartirlo en Instagram.", ph: "Tu nombre o el de tu patinador…", go: "Buscar" },
  en: { title: (y: string) => `Your ${y} season in pictures`, sub: "Search your name and download your Recap to share on Instagram.", ph: "Your name or your skater's…", go: "Search" },
  it: { title: (y: string) => `La tua stagione ${y} in immagini`, sub: "Cerca il tuo nome e scarica il tuo Recap da condividere su Instagram.", ph: "Il tuo nome o quello del tuo pattinatore…", go: "Cerca" },
} as const;

export default function RecapBanner() {
  if (!process.env.SCORES_DATABASE_URL) return null;
  const year = RECAP_YEARS[0];
  const x = TEXT[getLocale()];
  return (
    <section className="rounded-2xl border border-gold/30 bg-gradient-to-br from-gold/10 via-white/[0.03] to-accent/10 p-5 sm:p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <span className="inline-block rounded-full border border-gold/40 bg-gold/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-gold">
            Recap {year}
          </span>
          <h2 className="mt-2 font-display text-xl font-extrabold tracking-tight text-white sm:text-2xl">{x.title(year)}</h2>
          <p className="mt-1 text-sm text-ice-100/70">{x.sub}</p>
        </div>
        <form action="/scores" method="get" className="flex w-full gap-2 sm:w-auto sm:min-w-[340px]">
          <input type="hidden" name="recap" value="1" />
          <input
            type="text"
            name="q"
            required
            minLength={2}
            placeholder={x.ph}
            className="min-w-0 flex-1 rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-sm text-ice-50 placeholder:text-ice-100/40 focus:outline-none focus:ring-1 focus:ring-gold"
          />
          <button type="submit" className="shrink-0 rounded-lg bg-gold px-4 py-2 text-sm font-bold text-black hover:brightness-110">
            {x.go}
          </button>
        </form>
      </div>
    </section>
  );
}
