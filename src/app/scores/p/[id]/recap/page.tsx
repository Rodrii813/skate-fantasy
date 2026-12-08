import Link from "next/link";
import { notFound } from "next/navigation";
import { scoresConfigured } from "@/lib/scoresDb";
import { getRecap } from "@/lib/scoresRecap";
import { getLocale } from "@/lib/i18n/getLocale";
import { isLocale, type Locale } from "@/lib/i18n/config";
import { Crumbs, NotConfigured } from "../../../_components/ui";
import RecapSlides, { type RecapLabels } from "./RecapSlides";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params, searchParams }: { params: { id: string }; searchParams: { y?: string; d?: string } }) {
  if (!scoresConfigured) return { title: "Recap" };
  const r = await getRecap(params.id, searchParams.y, searchParams.d);
  return { title: r ? `Recap ${r.year} · ${r.person.name}` : "Recap" };
}

const GROUPS: Record<Locale, Record<string, string>> = {
  es: {
    jump: "Mejor salto", comboJump: "Mejor combinación de saltos", spin: "Mejor pirueta", comboSpin: "Mejor combinación de piruetas",
    footwork: "Mejor footwork", choreo: "Mejor coreografía", Pattern: "Mejor pattern", Traveling: "Mejor traveling",
    "Hold seq": "Mejor hold sequence", "No hold seq": "Mejor no hold sequence",
    "Dance step seq": "Mejor secuencia de pasos", Footwork: "Mejor footwork", "Art seq": "Mejor secuencia artística",
    Cluster: "Mejor cluster", Choreo: "Mejor coreografía", Lift: "Mejor elevación", "Death spiral": "Mejor death spiral",
    Twist: "Mejor twist", "Throw jump": "Mejor throw", "Side by side jump": "Mejor salto sincronizado", Spin: "Mejor pirueta",
  },
  en: {
    jump: "Best jump", comboJump: "Best jump combination", spin: "Best spin", comboSpin: "Best combination spin",
    footwork: "Best footwork", choreo: "Best choreo sequence", Pattern: "Best pattern", Traveling: "Best traveling",
    "Hold seq": "Best hold sequence", "No hold seq": "Best no hold sequence",
    "Dance step seq": "Best dance step sequence", Footwork: "Best footwork", "Art seq": "Best artistic sequence",
    Cluster: "Best cluster", Choreo: "Best choreo sequence", Lift: "Best lift", "Death spiral": "Best death spiral",
    Twist: "Best twist", "Throw jump": "Best throw jump", "Side by side jump": "Best side-by-side jump", Spin: "Best spin",
  },
  it: {
    jump: "Miglior salto", comboJump: "Miglior combinazione di salti", spin: "Miglior trottola", comboSpin: "Miglior combinata di trottole",
    footwork: "Miglior footwork", choreo: "Miglior coreografia", Pattern: "Miglior pattern", Traveling: "Miglior traveling",
    "Hold seq": "Miglior hold sequence", "No hold seq": "Miglior no hold sequence",
    "Dance step seq": "Miglior sequenza di passi", Footwork: "Miglior footwork", "Art seq": "Miglior sequenza artistica",
    Cluster: "Miglior cluster", Choreo: "Miglior coreografia", Lift: "Miglior sollevamento", "Death spiral": "Miglior death spiral",
    Twist: "Miglior twist", "Throw jump": "Miglior throw", "Side by side jump": "Miglior salto sincronizzato", Spin: "Miglior trottola",
  },
};

const T: Record<Locale, Omit<RecapLabels, "groups">> = {
  es: {
    recap: "Recap", comps: "Competiciones", segments: "Programas", podiums: "Podios", bestTotal: "Mejor puntuación total",
    bestSegment: "Mejor programa", season: "Tu temporada", elements: "Mejores elementos", components: "Componentes (media)",
    summary: "Resumen", basedOn: "Basado en {n} competiciones de Rollart Scores", getYours: "Consigue el tuyo en",
    qoe: "QOE", share: "Compartir todas", shareSummary: "Solo el resumen", download: "Descargar todas", downloadOne: "Descargar",
    shareOne: "Compartir esta imagen", viewAll: "Ver todas juntas", backToOne: "Ver una a una", prev: "Anterior", next: "Siguiente",
    allTitle: "¿Las quieres todas?", allBody: "Míralas juntas y compártelas de una vez o por separado.", swipeHint: "Desliza o usa las flechas para ver cada imagen.",
    hint: "La última lámina es un resumen con todo, para subirla sola.", working: "Preparando…", shared: "Listo.", downloaded: "Imágenes descargadas.",
    error: "No se han podido generar las imágenes.", shareText: "Mi temporada en Rollart Scores {url}",
  },
  en: {
    recap: "Recap", comps: "Competitions", segments: "Programs", podiums: "Podiums", bestTotal: "Best total score",
    bestSegment: "Best program", season: "Your season", elements: "Best elements", components: "Components (average)",
    summary: "Summary", basedOn: "Based on {n} competitions in Rollart Scores", getYours: "Get yours at",
    qoe: "QOE", share: "Share all", shareSummary: "Summary only", download: "Download all", downloadOne: "Download",
    shareOne: "Share this image", viewAll: "See all together", backToOne: "One by one", prev: "Previous", next: "Next",
    allTitle: "Want them all?", allBody: "See them together and share them all at once or one by one.", swipeHint: "Swipe or use the arrows to see each image.",
    hint: "The last slide is a one-image summary, made to be posted on its own.", working: "Preparing…", shared: "Done.", downloaded: "Images downloaded.",
    error: "The images could not be generated.", shareText: "My season on Rollart Scores {url}",
  },
  it: {
    recap: "Recap", comps: "Competizioni", segments: "Programmi", podiums: "Podi", bestTotal: "Miglior punteggio totale",
    bestSegment: "Miglior programma", season: "La tua stagione", elements: "Migliori elementi", components: "Componenti (media)",
    summary: "Riepilogo", basedOn: "Basato su {n} competizioni di Rollart Scores", getYours: "Ottieni il tuo su",
    qoe: "QOE", share: "Condividi tutte", shareSummary: "Solo il riepilogo", download: "Scarica tutte", downloadOne: "Scarica",
    shareOne: "Condividi questa immagine", viewAll: "Vedi tutte insieme", backToOne: "Una alla volta", prev: "Precedente", next: "Successivo",
    allTitle: "Le vuoi tutte?", allBody: "Guardale insieme e condividile tutte insieme o una per una.", swipeHint: "Scorri o usa le frecce per vedere ogni immagine.",
    hint: "L'ultima immagine è un riepilogo completo, pensato per essere pubblicato da solo.", working: "Preparazione…", shared: "Fatto.", downloaded: "Immagini scaricate.",
    error: "Impossibile generare le immagini.", shareText: "La mia stagione su Rollart Scores {url}",
  },
};

export default async function RecapPage({ params, searchParams }: { params: { id: string }; searchParams: { y?: string; d?: string; l?: string } }) {
  if (!scoresConfigured) return <NotConfigured />;
  // El idioma de las láminas es el de la web, salvo que se elija otro aquí (?l=en).
  const locale: Locale = isLocale(searchParams.l) ? searchParams.l : getLocale();
  const data = await getRecap(params.id, searchParams.y, searchParams.d);
  if (!data) notFound();
  const labels: RecapLabels = { ...T[locale], groups: GROUPS[locale] };
  const href = (y: string, d: string, l: string = locale) => {
    const q = new URLSearchParams();
    if (data.modalities.length > 1) q.set("d", d);
    q.set("y", y);
    q.set("l", l);
    return `/scores/p/${data.person.id}/recap?${q.toString()}`;
  };
  const chip = (on: boolean) =>
    `rounded-lg border px-3 py-1.5 text-xs ${on ? "border-indigo-500 bg-indigo-600/20 text-indigo-200" : "border-white/15 text-accent hover:border-white/40"}`;

  return (
    <div className="space-y-5">
      <Crumbs items={[{ href: "/scores", label: "Scores" }, { href: `/scores/p/${data.person.id}`, label: data.person.name }, { label: `Recap ${data.year}` }]} />
      <div>
        <h1 className="font-display text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
          Recap {data.year} · {data.person.name}
        </h1>
        <p className="mt-1 text-sm text-ice-100/60">
          {[data.modality, `${new Set(data.competitions.map((c) => c.competition)).size} ${labels.comps.toLowerCase()}`].join(" · ")}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs text-ice-100/50">{{ es: "Idioma", en: "Language", it: "Lingua" }[locale]}</span>
        {(["es", "en", "it"] as Locale[]).map((l) => (
          <Link key={l} href={href(data.year, data.modality, l)} className={chip(l === locale)}>
            {l.toUpperCase()}
          </Link>
        ))}
      </div>
      {(data.years.length > 1 || data.modalities.length > 1) && (
        <div className="flex flex-wrap gap-2">
          {data.years.map((y) => (
            <Link key={y} href={href(y, data.modality)} className={chip(y === data.year)}>
              {y}
            </Link>
          ))}
          {data.modalities.length > 1 &&
            data.modalities.map((m) => (
              <Link key={m} href={href(data.year, m)} className={chip(m === data.modality)}>
                {m}
              </Link>
            ))}
        </div>
      )}
      <RecapSlides data={data} labels={labels} />
    </div>
  );
}
