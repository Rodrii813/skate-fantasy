// Novedades de Rollart Scores. Datos a mano: para añadir una novedad, pon una entrada NUEVA ARRIBA de ENTRIES
// (la más reciente primero). Texto en [es, en, it]. Función pura: sirve en servidor y en cliente.
import type { Locale } from "@/lib/i18n/config";

type Tri = [string, string, string];

export type NewsEntry =
  | { date: string; kind: "feature"; title: Tri; body: Tri; href?: string }
  | { date: string; kind: "competitions"; title: Tri; body: Tri; items: string[] };

export const ENTRIES: NewsEntry[] = [
  {
    date: "2026-12-11",
    kind: "competitions",
    title: ["Nuevas competiciones", "New competitions", "Nuove competizioni"],
    body: [
      "Añadidos el Americas Cup 2026 (Orlando) y el Campeonato Sudamericano 2026 (Amparo), con todas sus pruebas.",
      "Added the 2026 Americas Cup (Orlando) and the 2026 South American Championships (Amparo), with all their events.",
      "Aggiunti l'Americas Cup 2026 (Orlando) e i Campionati Sudamericani 2026 (Amparo), con tutte le loro gare.",
    ],
    items: ["Americas Cup 2026 - Orlando", "South American Championships 2026 - Amparo"],
  },
  {
    date: "2026-12-11",
    kind: "feature",
    title: ["Gráfica de jueces", "Judge charts", "Grafici dei giudici"],
    body: [
      "En la página de notas por juez ahora hay una gráfica con la dispersión de cada juez en el total y en los PCS. Cada punto lleva el número del juez, así se distingue sin depender del color.",
      "The judges page now has a chart showing how each judge's marks spread on the total and on PCS. Every dot carries the judge number, so it reads without relying on colour.",
      "Nella pagina dei punteggi per giudice c'è ora un grafico con la dispersione di ogni giudice su totale e PCS. Ogni punto riporta il numero del giudice, senza dipendere dal colore.",
    ],
  },
  {
    date: "2026-12-11",
    kind: "feature",
    title: ["Tabla resumen y puestos por PCS", "Summary table and PCS ranks", "Tabella riassuntiva e posizioni PCS"],
    body: [
      "Cada segmento tiene una tabla resumen con Total, TES, PCS y deducciones, y el puesto de cada patinador en cada componente. También se marcan las mejores marcas personales y de temporada.",
      "Every segment now has a summary table with Total, TES, PCS and deductions, plus each skater's rank in every component. Personal and season bests are marked too.",
      "Ogni segmento ha una tabella riassuntiva con Totale, TES, PCS e deduzioni, e la posizione di ogni pattinatore in ogni componente. Sono segnati anche i migliori personali e di stagione.",
    ],
  },
  {
    date: "2026-12-10",
    kind: "feature",
    title: ["Marcas personales y nivel", "Personal bests and level", "Migliori personali e livello"],
    body: [
      "El perfil de cada patinador muestra su mejor marca histórica y de temporada (primer y segundo segmento, total, TES y PCS), sus 5 mejores segmentos y etiquetas PB/SB en el historial. Se puede elegir Internacionales, Nacionales o Todas.",
      "Each skater profile shows all-time and season bests (first and second segment, total, TES and PCS), the top 5 segments and PB/SB tags in the history. You can pick International, National or All.",
      "Il profilo di ogni pattinatore mostra il migliore assoluto e di stagione (primo e secondo segmento, totale, TES e PCS), i 5 migliori segmenti e le etichette PB/SB nello storico. Si può scegliere Internazionali, Nazionali o Tutte.",
    ],
  },
  {
    date: "2026-12-10",
    kind: "feature",
    title: ["Filtros en el inicio", "Filters on the home page", "Filtri nella home"],
    body: [
      "Desde el inicio de Scores puedes filtrar las competiciones por modalidad (Free Skating, Solo Dance, Pairs, Show...), grupo de categoría y nivel. Se actualiza al instante.",
      "From the Scores home you can filter competitions by discipline (Free Skating, Solo Dance, Pairs, Show...), category group and level. It updates instantly.",
      "Dalla home di Scores puoi filtrare le competizioni per disciplina (Free Skating, Solo Dance, Pairs, Show...), gruppo di categoria e livello. Si aggiorna subito.",
    ],
  },
  {
    date: "2026-12-10",
    kind: "feature",
    title: ["Trayectoria en el comparador", "Trajectory in Compare", "Traiettoria nel confronto"],
    body: [
      "El comparador dibuja la evolución de los patinadores temporada a temporada. Por defecto muestra solo los eventos comparables, con el mismo número de segmentos, y puedes ver todos.",
      "Compare now draws how skaters evolve season by season. By default it shows only comparable events, with the same number of segments, and you can show them all.",
      "Il confronto disegna l'evoluzione dei pattinatori stagione per stagione. Di default mostra solo gli eventi confrontabili, con lo stesso numero di segmenti, e puoi vederli tutti.",
    ],
  },
  {
    date: "2026-12-09",
    kind: "competitions",
    title: ["Nuevas competiciones", "New competitions", "Nuove competizioni"],
    body: [
      "Añadidas 8 competiciones internacionales y los Campeonatos Nacionales de Portugal de 2021 a 2025.",
      "Added 8 international competitions and the Portuguese National Championships from 2021 to 2025.",
      "Aggiunte 8 competizioni internazionali e i Campionati Nazionali del Portogallo dal 2021 al 2025.",
    ],
    items: [
      "AWC Semifinal 2022 - Trieste",
      "AIS Final 2022 - Göttingen",
      "Cup of Europe 2022 - Roccaraso",
      "Cup of Europe Dance 2022 - Bergen op Zoom",
      "European Championships 2022 - Andorra",
      "Interland Cup 2023 - Mierlo",
      "Cup of Europe 2023 - Pula",
      "AIS 2024 - Brasilia",
      "Campeonato Nacional Portugal 2021 - 2025",
    ],
  },
];

const IDX: Record<Locale, 0 | 1 | 2> = { es: 0, en: 1, it: 2 };
export const pick = (tri: Tri, locale: Locale) => tri[IDX[locale]];

// Agrupa por fecha (de más reciente a más antigua), conservando el orden de ENTRIES dentro de cada día.
export function entriesByDate(): { date: string; entries: NewsEntry[] }[] {
  const out: { date: string; entries: NewsEntry[] }[] = [];
  for (const e of ENTRIES) {
    let g = out.find((x) => x.date === e.date);
    if (!g) out.push((g = { date: e.date, entries: [] }));
    g.entries.push(e);
  }
  return out.sort((a, b) => b.date.localeCompare(a.date));
}

export const latestNewsDate = () => ENTRIES.reduce((m, e) => (e.date > m ? e.date : m), "");
