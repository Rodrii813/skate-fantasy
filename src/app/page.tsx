import { intlLocale } from "@/lib/i18n/config";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { getLocale } from "@/lib/i18n/getLocale";
import { getDictionary } from "@/lib/i18n/dictionary";
import { computeEventOpenStatus } from "@/lib/eventOpenStatus";
import { effectiveLocksAt } from "@/lib/segments";
import WorldSkateGamesCountdown from "@/app/_components/WorldSkateGamesCountdown";
import RecapBanner from "@/app/_components/RecapBanner";
import ScoresNewsBanner from "@/app/_components/ScoresNewsBanner";
import HomeEventCarousel, {
  type HomeEventCarouselLabels,
  type HomeEventSlide,
} from "@/app/_components/HomeEventCarousel";
import { formatInTimeZone, VENUE_TIMEZONE } from "@/lib/timezone";

export const dynamic = "force-dynamic";

// Sin generateMetadata propio a propósito: el título/descripción por
// defecto del layout raíz (src/app/layout.tsx) ya es exactamente el de la
// home, y la plantilla de título ("%s — Rollart Fantasy") duplicaría la
// marca si se repitiera aquí.

export default async function HomePage() {
  const session = await getServerSession(authOptions);
  const locale = getLocale();
  const t = getDictionary(locale).home;
  // Mismo criterio que /competitions y /competitions/[id]: sin locale
  // explícito, toLocaleDateString() usaba el locale del SERVIDOR (en-US),
  // así que una fecha como "30 de septiembre" se veía "9/30/2026"
  // (mes/día, al revés de como se lee en español) en vez de "30/9/2026".
  const dateLocale = intlLocale(locale);

  const now = new Date();

  // Se piden hasta 20 candidatos (antes solo 2, y solo se usaba el primero)
  // para poder recorrerlos buscando el primero que tenga REALMENTE algo
  // abierto (ver el "porqué" completo unas líneas más abajo) y para que la
  // lista de "en directo ahora" tenga margen de sobra para encontrar varias
  // competiciones DISTINTAS, no solo varios eventos de la misma.
  const upcomingEvents = await prisma.event.findMany({
    where: {
      // Un evento sigue "vivo" mientras el plazo del evento O el de alguno de
      // sus segmentos no haya pasado: el Largo puede cerrar bastante después
      // del rosterLocksAt general (que suele ser el del Corto). Filtrar solo
      // por rosterLocksAt dejaba fuera pruebas con el Largo aún abierto.
      OR: [{ rosterLocksAt: { gte: now } }, { segments: { some: { locksAt: { gte: now } } } }],
      // Al subir los resultados del Corto el evento pasa a RESULTS_IN
      // ("resultados parciales") aunque su Largo siga abierto para draftear;
      // filtrar solo UPCOMING sacaba esas pruebas del banner. El cierre real
      // (plazo de algún segmento aún futuro) ya lo controlan el OR de arriba
      // y el filtro de candidatos.
      status: { in: ["UPCOMING", "LOCKED", "RESULTS_IN"] },
      // No queremos que el evento "de prueba" (ver admin/events) pueda salir
      // en la portada como si fuera una prueba real en directo.
      isTest: false,
    },
    include: {
      competition: true,
      segments: true,
      slots: { select: { segmentId: true } },
      _count: { select: { registrations: true } },
    },
    orderBy: { rosterLocksAt: "asc" },
    take: 60,
  });

  // Tipado explícito: el cliente de Prisma en este entorno de verificación
  // está "stubeado" como `any` (ver notas del proyecto), lo que hace que
  // `upcomingEvents` sea `any[]` y arrastre ese "any" a cualquier callback
  // que se encadene después (find/filter/map, incluso desestructurando en
  // el JSX más abajo) sin que noImplicitAny pueda inferir nada. Anotar el
  // tipo de `candidates` aquí corta esa cadena de una vez.
  // Segmento "en foco" de cada evento: el que antes cierra de los que todavía
  // no han cerrado (sin segmentos, el propio evento). De él salen el orden de
  // los eventos en el banner y su día de pista.
  const focusOf = (ev: (typeof upcomingEvents)[number]) => {
    const open = (ev.segments as any[])
      .map((seg: any) => ({ seg, at: effectiveLocksAt(seg, ev.rosterLocksAt).getTime() }))
      .filter((x: { at: number }) => x.at >= now.getTime())
      .sort((x: { at: number }, y: { at: number }) => x.at - y.at)[0];
    if (open) return { closeAt: open.at, trackAt: (open.seg.scheduledAt ?? ev.scheduledAt ?? null) as Date | null };
    const evAt = new Date(ev.rosterLocksAt).getTime();
    return { closeAt: evAt, trackAt: (ev.scheduledAt ?? null) as Date | null };
  };
  const candidates: {
    event: (typeof upcomingEvents)[number];
    status: ReturnType<typeof computeEventOpenStatus>;
    closeAt: number;
    trackAt: Date | null;
  }[] = upcomingEvents
    .map((ev: (typeof upcomingEvents)[number]) => ({
      event: ev,
      status: computeEventOpenStatus(ev, now),
      ...focusOf(ev),
    }))
    .filter((c: { closeAt: number }) => c.closeAt >= now.getTime())
    .sort((x: { closeAt: number }, y: { closeAt: number }) => x.closeAt - y.closeAt);

  // Bug reportado: el banner se quedaba pegado al evento con el rosterLocksAt
  // más próximo aunque ESE evento ya no tuviera nada abierto (p.ej. su primer
  // segmento ya cerró para Predicciones y su Draft tampoco ha abierto
  // todavía), mientras que otro evento algo más lejano en el tiempo sí tenía
  // Predicciones o Draft abiertos ahora mismo. Se recorre la lista y se
  // escoge el primero que tenga algo REALMENTE abierto; si ninguno lo tiene,
  // se cae al más próximo de todos (mismo comportamiento "próximamente" de
  // siempre).
  // Día "de la sede" en la zona horaria de la competición de cada prueba
  // (cae a Paraguay si no tiene).
  const venueDayKey = (d: Date | null | undefined, tz: string = VENUE_TIMEZONE) =>
    d ? formatInTimeZone(d, tz, { year: "numeric", month: "2-digit", day: "2-digit" }) : null;
  const tzOf = (c: { event: { competition?: { timezone?: string | null } | null } }) =>
    c.event.competition?.timezone || VENUE_TIMEZONE;
  // El banner solo enseña pruebas de HOY o de MAÑANA (día de la sede), para
  // que el carrusel no acumule pruebas de días lejanos. Si no hay ninguna en
  // esa ventana, se cae al comportamiento de antes (la más próxima).
  const inWindow = (c: (typeof candidates)[number]) => {
    const tz = tzOf(c);
    const k = venueDayKey(c.trackAt, tz);
    return (
      k !== null &&
      (k === venueDayKey(now, tz) || k === venueDayKey(new Date(now.getTime() + 24 * 60 * 60 * 1000), tz))
    );
  };
  const isOpen = (c: (typeof candidates)[number]) => c.status.predictionsOpen || c.status.draftOpen;
  const windowed = candidates.filter(inWindow);
  const activeCandidate =
    windowed.find(isOpen) || windowed[0] || candidates.find(isOpen) || candidates[0];
  const nextActiveEvent = activeCandidate?.event;

  // Lista "en directo ahora": por COMPETICIÓN, no por evento — antes salía
  // una fila por cada prueba (Corto Senior, Largo Senior, Danza...), y una
  // sola competición con varias disciplinas/categorías abiertas a la vez
  // llenaba la lista entera repitiendo el mismo nombre de competición. Ahora
  // se agrupa por competitionId: una fila por competición, con las pastillas
  // combinadas (si CUALQUIERA de sus pruebas tiene Predicciones y/o Draft
  // abiertos). Se excluye la competición que ya protagoniza el banner grande
  // de arriba, para no mostrarla dos veces.
  const liveNowByCompetition = new Map<
    string,
    { competitionId: string; competitionName: string; predictionsOpen: boolean; draftOpen: boolean }
  >();
  for (const c of candidates) {
    if (!c.status.predictionsOpen && !c.status.draftOpen) continue;
    if (c.event.competitionId === nextActiveEvent?.competitionId) continue;
    const existing = liveNowByCompetition.get(c.event.competitionId);
    if (existing) {
      existing.predictionsOpen = existing.predictionsOpen || c.status.predictionsOpen;
      existing.draftOpen = existing.draftOpen || c.status.draftOpen;
    } else {
      liveNowByCompetition.set(c.event.competitionId, {
        competitionId: c.event.competitionId,
        competitionName: c.event.competition.name,
        predictionsOpen: c.status.predictionsOpen,
        draftOpen: c.status.draftOpen,
      });
    }
  }
  const liveNowCompetitions = Array.from(liveNowByCompetition.values()).slice(0, 5);

  // Carrusel del banner: pruebas del mismo día de sede que la destacada,
  // ordenadas por hora de pista. Sin scheduledAt (o sin ninguna otra ese día)
  // se queda solo la destacada.
  const featuredDay = activeCandidate ? venueDayKey(activeCandidate.trackAt, tzOf(activeCandidate)) : null;
  const carouselCandidates: typeof candidates = !nextActiveEvent
    ? []
    : featuredDay
    ? candidates
        .filter((c) => venueDayKey(c.trackAt, tzOf(c)) === featuredDay)
        .sort((x, y) => new Date(x.trackAt as Date).getTime() - new Date(y.trackAt as Date).getTime())
    : [activeCandidate!];
  const closeLinesFor = (st: ReturnType<typeof computeEventOpenStatus>) => {
    if (st.predictionsOpen && st.draftOpen && st.predictionsCloseAt.getTime() !== st.draftCloseAt.getTime()) {
      return [
        { label: t.picksClosePredictions, at: st.predictionsCloseAt.toISOString() },
        { label: t.picksCloseDraft, at: st.draftCloseAt.toISOString() },
      ];
    }
    const at = st.predictionsOpen
      ? st.predictionsCloseAt
      : st.draftOpen
      ? st.draftCloseAt
      : st.predictionsCloseAt.getTime() < st.draftCloseAt.getTime()
      ? st.predictionsCloseAt
      : st.draftCloseAt;
    return [{ label: t.picksClose, at: at.toISOString() }];
  };
  const bannerSlides: HomeEventSlide[] = carouselCandidates.map((c) => ({
    id: c.event.id,
    competitionName: c.event.competition.name,
    name: c.event.name,
    predictionsOpen: c.status.predictionsOpen,
    draftOpen: c.status.draftOpen,
    predictionsClosed: c.status.predictionsStatus === "CLOSED",
    draftClosed: c.status.draftStatus === "CLOSED",
    closeLines: closeLinesFor(c.status),
  }));
  const carouselLabels: HomeEventCarouselLabels = {
    liveBoth: t.liveBanner,
    livePredictionsOnly: t.liveBannerPredictionsOnly,
    liveDraftOnly: t.liveBannerDraftOnly,
    upcoming: t.upcomingBanner,
    predictOpen: t.predictPodium,
    predictClosed: t.predictPodiumClosed,
    predictDone: t.predictPodiumDone,
    draftDone: t.createRosterDone,
    draftOpen: t.createRoster,
    draftClosed: t.createRosterClosed,
    prev: t.carouselPrev,
    next: t.carouselNext,
    goTo: t.carouselGoTo,
  };

  // Cuenta atrás de la home: ajustable desde /admin/settings (activar o
  // desactivar, título, sede y fecha objetivo) en vez de detectarse sola
  // buscando una Competition llamada "World Skate Games" — así se puede
  // quitar sin más cuando no aplique, o reutilizar para cualquier otro
  // evento destacado.
  const siteSettings = await prisma.siteSettings.findUnique({ where: { id: "singleton" } });
  const countdownVisible =
    !!siteSettings?.countdownEnabled &&
    !!siteSettings.countdownTargetDate &&
    siteSettings.countdownTargetDate.getTime() > now.getTime();

  return (
    // La home tenía su PROPIA cabecera ("SKATEHUB", con su propio botón de
    // login/panel) por debajo del menú de verdad (NavBar, en el layout raíz)
    // — dos barras superiores distintas, con marca y colores distintos entre
    // sí y con el resto de la web. Se quita esa segunda cabecera entera (el
    // login/logout y el enlace de admin ya están en el menú de siempre) y se
    // deja de tapar el fondo degradado (rink + halos dorado/turquesa) que ya
    // pone globals.css, igual que se hizo en /competitions.
    <div className="min-h-screen text-ice-50 flex flex-col justify-between">
      <main className="w-full py-4 space-y-8 flex-1">
        {/* Anuncio de la home: aviso de texto libre, activable/desactivable
            desde /admin/settings sin tocar código ni esperar un despliegue
            (ver SiteSettings.announcementEnabled/announcementText) — para
            cosas puntuales como "todavía no hay órdenes de salida". */}
        {siteSettings?.announcementEnabled && siteSettings.announcementText && (
          <div className="flex items-start gap-2.5 bg-sky-500/10 border border-sky-500/25 text-sky-100 text-xs rounded-xl px-4 py-2.5 whitespace-pre-line">
            <span className="text-sm shrink-0">📢</span>
            <p>{siteSettings.announcementText}</p>
          </div>
        )}

        {countdownVisible && (
          <WorldSkateGamesCountdown
            targetDate={siteSettings!.countdownTargetDate!.toISOString()}
            title={siteSettings!.countdownTitle || t.heroTitle}
            location={siteSettings!.countdownLocation}
            prefix={t.countdownPrefix}
            labels={{
              days: t.countdownDays,
              hours: t.countdownHours,
              minutes: t.countdownMinutes,
              seconds: t.countdownSeconds,
            }}
          />
        )}

        {/* Banner de evento destacado: carrusel con TODAS las pruebas del
            mismo día (en la sede) que la prueba destacada — p.ej. Junior
            femenino + Senior masculino + Senior femenino —, de una en una. */}
        {nextActiveEvent ? (
          <HomeEventCarousel slides={bannerSlides} labels={carouselLabels} />
        ) : (
          <div className="text-center py-4 space-y-2">
            <h1 className="text-3xl sm:text-4xl font-display font-black tracking-tight text-white">
              {t.heroTitle}
            </h1>
            <p className="text-ice-100/60 text-sm max-w-xl mx-auto">
              {t.heroSubtitle}
            </p>
          </div>
        )}

        {/* Lista "en directo ahora": una fila por COMPETICIÓN (no por
            prueba/evento) con Predicciones o Draft abiertos en alguna de sus
            pruebas, aparte de la que ya protagoniza el banner de arriba.
            Antes salía una fila por cada evento, y una sola competición con
            varias disciplinas/categorías abiertas a la vez llenaba la lista
            repitiendo su propio nombre una y otra vez. Cada fila enlaza a la
            página general de esa competición (p.ej. World Skate Games), no a
            una prueba/Predicción/Draft concretos — desde ahí se ve todo lo
            suyo y se entra a lo que interese. Las pastillas son solo
            informativas (qué hay abierto en esa competición), no enlaces
            por separado. */}
        {liveNowCompetitions.length > 0 && (
          <div className="bg-white/[0.03] border border-white/10 rounded-2xl overflow-hidden">
            <div className="flex items-center gap-2 px-5 pt-4 pb-1">
              <span className="w-1.5 h-1.5 rounded-full bg-rose-400 animate-pulse" />
              <h2 className="text-xs font-bold uppercase tracking-wider text-ice-100/70">{t.liveNowTitle}</h2>
            </div>
            <div className="divide-y divide-white/5">
              {liveNowCompetitions.map((comp) => (
                <Link
                  key={comp.competitionId}
                  href={`/competitions/${comp.competitionId}`}
                  className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-white/5 transition"
                >
                  <p className="text-sm font-semibold text-ice-50 truncate min-w-0">{comp.competitionName}</p>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {comp.predictionsOpen && (
                      <span className="text-[10px] font-bold uppercase tracking-wide bg-accent/20 text-accent border border-accent/30 px-2.5 py-1 rounded-full">
                        {t.liveNowPredictionsPill}
                      </span>
                    )}
                    {comp.draftOpen && (
                      <span className="text-[10px] font-bold uppercase tracking-wide bg-gold/20 text-gold border border-gold/30 px-2.5 py-1 rounded-full">
                        {t.liveNowDraftPill}
                      </span>
                    )}
                  </div>
                </Link>
              ))}
            </div>
          </div>
        )}

        {/* Banner del Recap de Scores: buscador que lleva al Recap del patinador. */}
        <RecapBanner />
        <ScoresNewsBanner />

        {/* Rejilla de Tarjetas táctiles (Móvil: 1 columna | Tablet: 2 cols | PC: 3 cols).
            Cada tarjeta mantiene su propio color de acento (azul, esmeralda,
            índigo, ámbar, morado) para distinguirse de un vistazo — solo se
            unifica el fondo/borde de la tarjeta y el texto neutro al mismo
            rink/ice que el resto de la web. */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {/* Card 1: Competition Hub */}
          <Link
            href="/competitions"
            className="group relative bg-white/5 hover:bg-white/10 border border-white/10 hover:border-white/20 rounded-2xl p-6 transition duration-200 flex flex-col justify-between min-h-[160px] active:scale-[0.98] shadow-lg shadow-black/30"
          >
            <div className="space-y-3">
              <div className="w-10 h-10 rounded-xl bg-blue-500/10 border border-blue-500/20 text-blue-400 flex items-center justify-center text-xl">
                🏆
              </div>
              <div>
                <h3 className="text-lg font-bold text-ice-50 group-hover:text-blue-400 transition">
                  {t.cardHubTitle}
                </h3>
                <p className="text-xs text-ice-100/50 mt-1 leading-relaxed">
                  {t.cardHubBody}
                </p>
              </div>
            </div>
            <span className="text-xs font-medium text-blue-400 group-hover:translate-x-1 transition-transform inline-flex items-center gap-1 mt-4">
              {t.cardHubCta}
            </span>
          </Link>

          {/* Card 2: Prediction Central */}
          <Link
            href="/predictions"
            className="group relative bg-white/5 hover:bg-white/10 border border-white/10 hover:border-white/20 rounded-2xl p-6 transition duration-200 flex flex-col justify-between min-h-[160px] active:scale-[0.98] shadow-lg shadow-black/30"
          >
            <div className="space-y-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 flex items-center justify-center text-xl">
                🎯
              </div>
              <div>
                <div className="flex items-center justify-between">
                  <h3 className="text-lg font-bold text-ice-50 group-hover:text-emerald-400 transition">
                    {t.cardPredictionsTitle}
                  </h3>
                  <span className="text-[10px] font-semibold bg-emerald-500/20 text-emerald-400 px-2 py-0.5 rounded-full border border-emerald-500/30">
                    TOP 3/5
                  </span>
                </div>
                <p className="text-xs text-ice-100/50 mt-1 leading-relaxed">
                  {t.cardPredictionsBody}
                </p>
              </div>
            </div>
            <span className="text-xs font-medium text-emerald-400 group-hover:translate-x-1 transition-transform inline-flex items-center gap-1 mt-4">
              {t.cardPredictionsCta}
            </span>
          </Link>

          {/* Card 3: Fantasy Hub */}
          <Link
            href="/fantasy"
            className="group relative bg-white/5 hover:bg-white/10 border border-white/10 hover:border-white/20 rounded-2xl p-6 transition duration-200 flex flex-col justify-between min-h-[160px] active:scale-[0.98] shadow-lg shadow-black/30"
          >
            <div className="space-y-3">
              <div className="w-10 h-10 rounded-xl bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 flex items-center justify-center text-xl">
                ✨
              </div>
              <div>
                <h3 className="text-lg font-bold text-ice-50 group-hover:text-indigo-400 transition">
                  {t.cardFantasyTitle}
                </h3>
                <p className="text-xs text-ice-100/50 mt-1 leading-relaxed">
                  {t.cardFantasyBody}
                </p>
              </div>
            </div>
            <span className="text-xs font-medium text-indigo-400 group-hover:translate-x-1 transition-transform inline-flex items-center gap-1 mt-4">
              {t.cardFantasyCta}
            </span>
          </Link>

          {/* Card 4: Normas del Fantasy */}
          <Link
            href="/fantasy/normas"
            className="group relative bg-white/5 hover:bg-white/10 border border-white/10 hover:border-white/20 rounded-2xl p-6 transition duration-200 flex flex-col justify-between min-h-[160px] active:scale-[0.98] shadow-lg shadow-black/30"
          >
            <div className="space-y-3">
              <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-400 flex items-center justify-center text-xl">
                📊
              </div>
              <div>
                <h3 className="text-lg font-bold text-ice-50 group-hover:text-amber-400 transition">
                  {t.cardRulesTitle}
                </h3>
                <p className="text-xs text-ice-100/50 mt-1 leading-relaxed">
                  {t.cardRulesBody}
                </p>
              </div>
            </div>
            <span className="text-xs font-medium text-amber-400 group-hover:translate-x-1 transition-transform inline-flex items-center gap-1 mt-4">
              {t.cardRulesCta}
            </span>
          </Link>

          {/* Card 5: Rollart Scores (base de datos de resultados) */}
          <Link
            href="/scores"
            className="group relative bg-white/5 hover:bg-white/10 border border-white/10 hover:border-white/20 rounded-2xl p-6 transition duration-200 flex flex-col justify-between min-h-[160px] active:scale-[0.98] shadow-lg shadow-black/30"
          >
            <div className="space-y-3">
              <div className="w-10 h-10 rounded-xl bg-cyan-500/10 border border-cyan-500/20 text-cyan-400 flex items-center justify-center text-xl">
                📈
              </div>
              <div>
                <h3 className="text-lg font-bold text-ice-50 group-hover:text-cyan-400 transition">Rollart Scores</h3>
                <p className="text-xs text-ice-100/50 mt-1 leading-relaxed">
                  {locale === "en"
                    ? "Results database: protocols, judges, rankings and element records."
                    : locale === "it"
                    ? "Database dei risultati: protocolli, giudici, classifiche e record degli elementi."
                    : "Base de datos de resultados: protocolos, jueces, rankings y récords de elementos."}
                </p>
              </div>
            </div>
            <span className="text-xs font-medium text-cyan-400 group-hover:translate-x-1 transition-transform inline-flex items-center gap-1 mt-4">
              {locale === "en" ? "Explore results →" : locale === "it" ? "Esplora i risultati →" : "Explorar resultados →"}
            </span>
          </Link>

          {/* Card 6: Acceso Rápido Registro / Login */}
          {!session ? (
            <div className="bg-gradient-to-br from-gold/10 to-white/5 border border-gold/20 rounded-2xl p-6 flex flex-col justify-between min-h-[160px]">
              <div className="space-y-2">
                <span className="text-xl">🛼</span>
                <h3 className="text-lg font-bold text-ice-50">{t.cardSignupTitle}</h3>
                <p className="text-xs text-ice-100/50">
                  {t.cardSignupBody}
                </p>
              </div>
              <Link
                href="/register"
                className="w-full text-center bg-gold hover:bg-gold/90 text-rink text-xs font-semibold py-2.5 rounded-xl transition shadow-md shadow-black/30 mt-4"
              >
                {t.cardSignupCta}
              </Link>
            </div>
          ) : (
            <div className="bg-white/[0.03] border border-white/10 rounded-2xl p-6 flex flex-col justify-between min-h-[160px]">
              <div className="space-y-2">
                <span className="text-xl">✅</span>
                <h3 className="text-lg font-bold text-ice-50">{t.cardActiveTitle}</h3>
                <p className="text-xs text-ice-100/50">
                  {t.cardActiveBody(session.user?.name || session.user?.email || "")}
                </p>
              </div>
              <div className="flex gap-2 mt-4">
                <Link
                  href="/competitions"
                  className="flex-1 text-center bg-white/10 hover:bg-white/15 text-ice-100/90 text-xs font-semibold py-2.5 rounded-xl border border-white/15 transition"
                >
                  {t.cardActiveCta}
                </Link>
                <Link
                  href="/profile"
                  className="flex-1 text-center bg-white/5 hover:bg-white/10 text-ice-100/70 text-xs font-semibold py-2.5 rounded-xl border border-white/10 transition"
                >
                  {t.cardActiveProfileCta}
                </Link>
              </div>
            </div>
          )}
        </div>

      </main>

      {/* Footer minimalista */}
      <footer className="border-t border-white/10 text-ice-100/40 text-xs py-6 text-center px-4">
        <p>{t.footer}</p>
      </footer>
    </div>
  );
}
