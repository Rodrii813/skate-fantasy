// Textos de Rollart Scores en español, inglés e italiano. Función pura (sirve en servidor y en cliente).
// Uso: const t = makeT(locale); t("key"), t("key", { n: 3 }), tn("key", 3) (usa key_one / key_other).
// Lo que sale de las actas (nombres de competición, patinador, segmento, prueba) no se traduce;
// las etiquetas conocidas (circuito, categoría, género, tipo de elemento) sí, con tablas de abajo.
import type { Locale } from "@/lib/i18n/config";

type Tri = [string, string, string]; // [es, en, it]

const M = {
  // ---- cabecera
  nav_judges: ["Jueces", "Judges", "Giudici"],
  nav_rankings: ["Rankings", "Rankings", "Classifiche"],
  nav_records: ["Récords", "Records", "Record"],
  search_ph: ["Buscar patinador…", "Search skater…", "Cerca pattinatore…"],
  nav_compare: ["Comparar", "Compare", "Confronta"],
  // ---- reportar un error
  report_link: ["¿Ves un error? Repórtalo", "Spotted a mistake? Report it", "Hai trovato un errore? Segnalalo"],
  report_title: ["Reportar un error", "Report a mistake", "Segnala un errore"],
  report_hint: [
    "Se enviará junto con la página en la que estás, para encontrarlo rápido.",
    "It is sent together with the page you are on, so we can find it quickly.",
    "Viene inviato insieme alla pagina in cui ti trovi, per trovarlo subito.",
  ],
  report_message: ["¿Qué está mal? (puesto, nombre, puntuación, categoría…)", "What is wrong? (rank, name, score, category…)", "Cosa non va? (posizione, nome, punteggio, categoria…)"],
  report_email: ["Tu email (opcional, por si hay dudas)", "Your email (optional, in case we have questions)", "La tua email (facoltativa, in caso di dubbi)"],
  report_send: ["Enviar", "Send", "Invia"],
  report_sending: ["Enviando…", "Sending…", "Invio…"],
  report_cancel: ["Cerrar", "Close", "Chiudi"],
  report_sent: ["¡Gracias! Lo revisaremos.", "Thank you! We will look into it.", "Grazie! Lo controlleremo."],
  report_error: ["No se ha podido enviar. Inténtalo de nuevo.", "Could not send. Please try again.", "Invio non riuscito. Riprova."],
  // ---- comparador
  cmp_title: ["Comparar patinadores", "Compare skaters", "Confronta pattinatori"],
  cmp_intro: [
    "Elige dos patinadores (o parejas) de la misma modalidad y compara sus resultados, componentes y elementos.",
    "Pick two skaters (or pairs) from the same discipline and compare their results, components and elements.",
    "Scegli due pattinatori (o coppie) della stessa disciplina e confronta risultati, componenti ed elementi.",
  ],
  cmp_skater_a: ["Patinador A", "Skater A", "Pattinatore A"],
  cmp_skater_b: ["Patinador B", "Skater B", "Pattinatore B"],
  cmp_search: ["Buscar", "Search", "Cerca"],
  cmp_change: ["Cambiar", "Change", "Cambia"],
  cmp_compare_btn: ["Comparar con…", "Compare with…", "Confronta con…"],
  cmp_same: [
    "Es la misma persona en los dos lados: elige un año, categoría o competición distintos en cada lado (en Filtros) para comparar dos momentos.",
    "It is the same person on both sides: pick a different year, category or competition on each side (in Filters) to compare two moments.",
    "È la stessa persona da entrambi i lati: scegli un anno, una categoria o una competizione diversi per lato (in Filtri) per confrontare due momenti.",
  ],
  cmp_qoe_jumps: ["QOE medio en saltos", "Avg QOE on jumps", "QOE medio nei salti"],
  cmp_img_story: ["Descargar imagen", "Download image", "Scarica immagine"],
  cmp_img_working: ["Generando…", "Creating…", "Creazione…"],
  cmp_share: ["Compartir", "Share", "Condividi"],
  cmp_copy_link: ["Copiar enlace", "Copy link", "Copia link"],
  cmp_copied: ["¡Enlace copiado!", "Link copied!", "Link copiato!"],
  cmp_missing: ["No se ha encontrado alguno de los patinadores.", "One of the skaters was not found.", "Uno dei pattinatori non è stato trovato."],
  cmp_no_shared: [
    "No tienen ninguna modalidad en común, así que no se pueden comparar.",
    "They have no discipline in common, so they can't be compared.",
    "Non hanno nessuna disciplina in comune, quindi non si possono confrontare.",
  ],
  cmp_filters: ["Filtros", "Filters", "Filtri"],
  cmp_year: ["Año", "Year", "Anno"],
  cmp_category: ["Categoría", "Category", "Categoria"],
  cmp_competition: ["Competición", "Competition", "Competizione"],
  cmp_any: ["Todos", "All", "Tutti"],
  cmp_apply: ["Aplicar", "Apply", "Applica"],
  cmp_clear: ["Quitar filtros", "Clear filters", "Rimuovi filtri"],
  cmp_no_data: ["Sin resultados con estos filtros.", "No results with these filters.", "Nessun risultato con questi filtri."],
  cmp_no_data_one: ["{n} sin datos con estos filtros", "{n} has no data with these filters", "{n} senza dati con questi filtri"],
  cmp_summary: ["Resumen", "Summary", "Riepilogo"],
  cmp_participations: ["Participaciones", "Entries", "Partecipazioni"],
  cmp_best_total: ["Mejor total de prueba", "Best event total", "Miglior totale gara"],
  cmp_segments: ["Segmentos", "Segments", "Segmenti"],
  cmp_best: ["Mejor", "Best", "Migliore"],
  cmp_avg: ["Media", "Average", "Media"],
  cmp_avg_tes: ["TES medio", "Avg TES", "TES medio"],
  cmp_avg_pcs: ["PCS medio", "Avg PCS", "PCS medio"],
  cmp_components: ["Componentes (media)", "Components (average)", "Componenti (media)"],
  cmp_elements: ["Elementos (QOE)", "Elements (QOE)", "Elementi (QOE)"],
  cmp_elements_note: [
    "Solo elementos que han hecho los dos. QOE en puntos; \"Sin error\" = veces con QOE igual o mayor que 0.",
    "Only elements both have performed. QOE in points; \"No error\" = times with QOE of 0 or higher.",
    "Solo elementi eseguiti da entrambi. QOE in punti; \"Senza errori\" = volte con QOE pari o superiore a 0.",
  ],
  cmp_no_elements: ["No hay elementos en común con detalle.", "No common elements with detail.", "Nessun elemento in comune con dettaglio."],
  cmp_times: ["Veces", "Times", "Volte"],
  cmp_h2h: ["Cara a cara", "Head to head", "Testa a testa"],
  cmp_h2h_none: ["No han coincidido en ninguna prueba.", "They have not met in any event.", "Non si sono mai incontrati in una gara."],
  cmp_h2h_score: ["{an} por delante {a} veces · {bn} {b}", "{an} ahead {a}× · {bn} ahead {b}×", "{an} avanti {a} volte · {bn} {b}"],
  // ---- comunes
  results: ["Resultados", "Results", "Risultati"],
  show_more: ["Ver más", "Show more", "Mostra altro"],
  palmares: ["Palmarés", "Podiums", "Palmarès"],
  all_years: ["Global", "All time", "Totale"],
  no_podiums: ["Sin podios en este periodo.", "No podiums in this period.", "Nessun podio in questo periodo."],
  skater: ["Patinador", "Skater", "Pattinatore"],
  skaters: ["Patinadores", "Skaters", "Pattinatori"],
  origin: ["Origen", "Origin", "Origine"],
  total: ["Total", "Total", "Totale"],
  final: ["Final", "Final", "Finale"],
  all_m: ["Todos", "All", "Tutti"],
  all_f: ["Todas", "All", "Tutte"],
  no_results: ["Sin resultados.", "No results.", "Nessun risultato."],
  no_results_filters: ["Sin resultados con estos filtros.", "No results with these filters.", "Nessun risultato con questi filtri."],
  final_results: ["Resultados finales", "Final results", "Risultati finali"],
  judge_scores: ["Puntuaciones por juez", "Scores by judge", "Punteggi per giudice"],
  protocols: ["Resultados detallados", "Protocols", "Risultati dettagliati"],
  modality: ["Modalidad", "Discipline", "Specialità"],
  category: ["Categoría", "Category", "Categoria"],
  gender: ["Género", "Gender", "Genere"],
  circuit: ["Ámbito", "Circuit", "Ambito"],
  filters: ["Filtros", "Filters", "Filtri"],
  show: ["Mostrar ▾", "Show ▾", "Mostra ▾"],
  hide: ["Ocultar ▴", "Hide ▴", "Nascondi ▴"],
  apply: ["Aplicar", "Apply", "Applica"],
  reset: ["Restablecer", "Reset", "Reimposta"],
  to: ["a", "to", "a"],
  seasons: ["Temporadas", "Seasons", "Stagioni"],
  season_n: ["Temporada {s}", "Season {s}", "Stagione {s}"],
  with_partner: [" · con ", " · with ", " · con "],
  // ---- home
  home_sub: [
    "Histórico de competiciones de patinaje artístico con resultados detallados y puntuaciones de cada juez.",
    "History of artistic skating competitions with detailed judges' protocols.",
    "Storico delle competizioni di pattinaggio artistico con risultati dettagliati e punteggi di ogni giudice.",
  ],
  no_comps: ["Todavía no hay competiciones importadas.", "No competitions imported yet.", "Non ci sono ancora competizioni importate."],
  skaters_q: ["Patinadores · “{q}”", "Skaters · “{q}”", "Pattinatori · “{q}”"],
  participation_one: ["participación", "entry", "partecipazione"],
  participation_other: ["participaciones", "entries", "partecipazioni"],
  event_one: ["prueba", "event", "gara"],
  event_other: ["pruebas", "events", "gare"],
  // ---- competición
  n_of_events: ["{a} de {b} pruebas", "{a} of {b} events", "{a} gare su {b}"],
  active: ["activos", "active", "attivi"],
  participants: ["{n} participantes", "{n} participants", "{n} partecipanti"],
  no_final: ["Sin clasificación final.", "No final standings.", "Nessuna classifica finale."],
  no_events_filters: ["Ninguna prueba con esos filtros.", "No events with those filters.", "Nessuna gara con questi filtri."],
  results_comp: ["Resultados finales · {c}", "Final results · {c}", "Risultati finali · {c}"],
  // ---- segmento / protocolo
  protocol_one: ["Resultados detallados de un patinador · ", "One skater's protocol · ", "Risultati dettagliati di un pattinatore · "],
  see_all_skaters: ["Ver los {n} patinadores del segmento", "See all {n} skaters in the segment", "Vedi tutti i {n} pattinatori del segmento"],
  no_detail: ["Sin detalle.", "No detail.", "Nessun dettaglio."],
  element: ["Elemento", "Element", "Elemento"],
  base: ["Base", "Base", "Base"],
  components: ["Componentes", "Components", "Componenti"],
  factor: ["Factor", "Factor", "Fattore"],
  pts: ["Pts", "Pts", "Pt"],
  deductions: ["Deducciones", "Deductions", "Deduzioni"],
  // ---- perfil
  competitions: ["Competiciones", "Competitions", "Competizioni"],
  golds: ["🥇 Oros", "🥇 Golds", "🥇 Ori"],
  silvers: ["🥈 Platas", "🥈 Silvers", "🥈 Argenti"],
  bronzes: ["🥉 Bronces", "🥉 Bronzes", "🥉 Bronzi"],
  best_seg: ["Mejor {s}", "Best {s}", "Miglior {s}"],
  best_total: ["Mejor total", "Best total", "Miglior totale"],
  no_data_results: ["Sin resultados.", "No results.", "Nessun risultato."],
  // ---- gráfica
  chart_title: ["Resultados por competición", "Results by competition", "Risultati per competizione"],
  chart_swipe: ["Desliza para ver todas las competiciones. ", "Swipe to see all competitions. ", "Scorri per vedere tutte le competizioni. "],
  chart_note: [
    "El círculo sobre cada punto es el puesto (oro, plata, bronce) en ese segmento y, en el total, el puesto final. El eje no empieza en 0 para que se vean los altibajos. ",
    "The circle above each point is the rank (gold, silver, bronze) in that segment and, for the total, the final rank. The axis does not start at 0 so that ups and downs are visible. ",
    "Il cerchio sopra ogni punto è la posizione (oro, argento, bronzo) in quel segmento e, nel totale, la posizione finale. L'asse non parte da 0 per far vedere gli alti e bassi. ",
  ],
  chart_seasons: ["El fondo alterna con cada temporada. ", "The background alternates with each season. ", "Lo sfondo si alterna a ogni stagione. "],
  chart_cats: [
    "La línea vertical separa categorías distintas, cuyas puntuaciones no son directamente comparables.",
    "The vertical line separates different categories, whose scores are not directly comparable.",
    "La linea verticale separa categorie diverse, i cui punteggi non sono direttamente confrontabili.",
  ],
  chart_aria: ["Evolución de las puntuaciones del patinador", "Evolution of the skater's scores", "Andamento dei punteggi del pattinatore"],
  chart_rank: ["puesto", "rank", "posizione"],
  // ---- acceso
  wall_title: ["Solo para usuarios registrados", "Registered users only", "Solo per utenti registrati"],
  wall_text: [
    "Inicia sesión o crea una cuenta gratis para ver {what}.",
    "Sign in or create a free account to see {what}.",
    "Accedi o crea un account gratuito per vedere {what}.",
  ],
  wall_chart: [
    "La gráfica de evolución es solo para usuarios registrados.",
    "The progress chart is for registered users only.",
    "Il grafico di andamento è solo per utenti registrati.",
  ],
  login: ["Iniciar sesión", "Sign in", "Accedi"],
  register: ["Crear cuenta gratis", "Create free account", "Crea un account gratuito"],
  what_tallies: ["las puntuaciones por juez", "scores by judge", "i punteggi per giudice"],
  what_judges: ["los jueces", "the judges", "i giudici"],
  what_judge: ["el perfil del juez", "the judge profile", "il profilo del giudice"],
  what_rankings: ["los rankings", "the rankings", "le classifiche"],
  what_records: ["los récords de elementos", "the element records", "i record degli elementi"],
  what_elements: ["el detalle de elementos", "the element details", "il dettaglio degli elementi"],
  // ---- jueces
  judges: ["Jueces", "Judges", "Giudici"],
  judge_search_ph: ["Buscar juez o país (ESP, ITA…)", "Search judge or country (ESP, ITA…)", "Cerca giudice o paese (ESP, ITA…)"],
  judge: ["Juez", "Judge", "Giudice"],
  country: ["País", "Country", "Paese"],
  seg_short: ["Segm.", "Seg.", "Segm."],
  comp_short: ["Comp.", "Comp.", "Comp."],
  comp_long: ["Competiciones", "Competitions", "Competizioni"],
  no_judges: [
    "Todavía no tenemos el panel de jueces de esta competición.",
    "We don't have this competition's judges panel yet.",
    "Non abbiamo ancora la giuria di questa competizione.",
  ],
  segment_one: ["segmento", "segment", "segmento"],
  segment_other: ["segmentos", "segments", "segmenti"],
  pcs_vs_panel: ["PCS vs. panel", "PCS vs. panel", "PCS vs. giuria"],
  total_vs_panel: ["Total (est.) vs. panel", "Total (est.) vs. panel", "Totale (stim.) vs. giuria"],
  judge_note: [
    "Diferencia media de este juez con el resto del panel en cada patinador (negativo = más estricto). El PCS es exacto; la técnica y el total, también, salvo que se indique que son estimados.",
    "This judge's average difference from the rest of the panel for each skater (negative = stricter). PCS is exact; technical score and total are too, unless marked as estimated.",
    "Differenza media di questo giudice rispetto al resto della giuria per ogni pattinatore (negativo = più severo). Il PCS è esatto; anche punteggio tecnico e totale, salvo indicazione di stima.",
  ],
  referee: ["Árbitro", "Referee", "Arbitro"],
  no_individual: ["Sin puntuaciones individuales para este segmento.", "No individual scores for this segment.", "Nessun punteggio individuale per questo segmento."],
  jh_rank: ["Juez", "Judge", "Giud."],
  jh_official: ["Oficial", "Official", "Ufficiale"],
  jh_total_est: ["Total (est.)", "Total (est.)", "Tot. (stim.)"],
  jh_tes_est: ["TES (est.)", "TES (est.)", "TES (stim.)"],
  jh_panel: ["Panel", "Panel", "Giuria"],
  see_all_judges: ["Ver todos los jueces del segmento", "See all judges in the segment", "Vedi tutti i giudici del segmento"],
  // ---- puntuaciones por juez
  panel_title: ["Panel de jueces", "Judges panel", "Giuria"],
  no_panel: [
    "No tenemos los datos de los jueces de este segmento.",
    "We don't have the judges' data for this segment.",
    "Non abbiamo i dati dei giudici di questo segmento.",
  ],
  tallies_exact: [
    "Técnica y total exactos: las puntuaciones de cada juez se convierten en puntos con la tabla oficial y coinciden con el acta.",
    "Technical score and total are exact: each judge's marks are converted into points with the official table and match the score sheet.",
    "Punteggio tecnico e totale esatti: i punteggi di ogni giudice sono convertiti in punti con la tabella ufficiale e coincidono con il verbale.",
  ],
  tallies_est: [
    "Técnica y total estimados en este segmento: no hay tabla oficial para todos sus elementos, así que las puntuaciones se convierten en puntos con el valor que dio el panel a cada elemento.",
    "Technical score and total are estimated in this segment: there is no official table for all its elements, so marks are converted into points using the value the panel gave each element.",
    "Punteggio tecnico e totale stimati in questo segmento: non c'è una tabella ufficiale per tutti gli elementi, quindi i punteggi sono convertiti in punti con il valore dato dalla giuria a ciascun elemento.",
  ],
  tallies_intro1: [
    "El acta solo publica la puntuación de cada juez (−3 a +3). El PCS por juez es exacto (puntuación × factor). ",
    "The score sheet only publishes each judge's mark (−3 to +3). PCS per judge is exact (mark × factor). ",
    "Il verbale pubblica solo il punteggio di ogni giudice (da −3 a +3). Il PCS per giudice è esatto (punteggio × fattore). ",
  ],
  tallies_intro2: [
    " El puesto (#) es el que ocuparía el patinador si solo contara ese juez.",
    " The rank (#) is the one the skater would get if only that judge counted.",
    " La posizione (#) è quella che avrebbe il pattinatore se contasse solo quel giudice.",
  ],
  t_total: ["Total por juez", "Total by judge", "Totale per giudice"],
  t_total_est: ["Total por juez (estimado)", "Total by judge (estimated)", "Totale per giudice (stimato)"],
  t_tes: ["Técnica por juez", "Technical by judge", "Tecnica per giudice"],
  t_tes_est: ["Técnica por juez (estimada)", "Technical by judge (estimated)", "Tecnica per giudice (stimata)"],
  t_pcs: ["Componentes por juez", "Components by judge", "Componenti per giudice"],
  t_pcs_note: [
    "Tendencia: diferencia media de cada juez frente a la media del panel en cada patinador. Negativo = más estricto.",
    "Trend: each judge's average difference from the panel average for each skater. Negative = stricter.",
    "Tendenza: differenza media di ogni giudice rispetto alla media della giuria per ogni pattinatore. Negativo = più severo.",
  ],
  trend: ["Tendencia", "Trend", "Tendenza"],
  no_tallies: ["Este segmento no tiene el detalle por juez.", "This segment has no per-judge detail.", "Questo segmento non ha il dettaglio per giudice."],
  // ---- rankings / récords
  rankings_title: ["Rankings", "Rankings", "Classifiche"],
  rankings_sub: [
    "Mejores puntuaciones del histórico. Marca varias opciones para mezclarlas; si no marcas ninguna en un grupo, entran todas.",
    "Best scores of all time. Tick several options to combine them; if you tick none in a group, all are included.",
    "I migliori punteggi di sempre. Seleziona più opzioni per combinarle; se non ne selezioni nessuna in un gruppo, entrano tutte.",
  ],
  records_title: ["Récords de elementos", "Element records", "Record degli elementi"],
  records_sub: [
    "Los elementos con más valor realizados (base + QOE). Marca varias opciones para mezclarlas; si no marcas ninguna en un grupo, entran todas.",
    "The highest-valued elements performed (base + QOE). Tick several options to combine them; if you tick none in a group, all are included.",
    "Gli elementi di maggior valore eseguiti (base + QOE). Seleziona più opzioni per combinarle; se non ne selezioni nessuna in un gruppo, entrano tutte.",
  ],
  all_modalities: ["Todas las modalidades", "All disciplines", "Tutte le specialità"],
  all_genders: ["todos los géneros", "all genders", "tutti i generi"],
  all_categories: ["todas las categorías", "all categories", "tutte le categorie"],
  no_category: ["Sin categoría", "No category", "Nessuna categoria"],
  no_category_l: ["sin categoría", "no category", "nessuna categoria"],
  best_per_skater_s: ["mejor marca por patinador", "best mark per skater", "miglior punteggio per pattinatore"],
  country_codes: ["País (códigos)", "Country (codes)", "Paese (codici)"],
  comp_contains: ["Competición contiene", "Competition contains", "Competizione contiene"],
  skater_contains: ["Patinador contiene", "Skater contains", "Pattinatore contiene"],
  name_ph: ["Nombre", "Name", "Nome"],
  rank_of: ["Ranking de", "Ranking of", "Classifica di"],
  mark: ["Puntuación", "Score", "Punteggio"],
  show_n: ["Mostrar", "Show", "Mostra"],
  only_best_skater: ["Solo la mejor marca de cada patinador", "Only each skater's best mark", "Solo il miglior punteggio di ogni pattinatore"],
  only_best_el: ["Solo el mejor de cada patinador", "Only each skater's best", "Solo il migliore di ogni pattinatore"],
  combined_note: [
    "La puntuación combinada es el total de la prueba (suma de segmentos); TES y PCS no aplican.",
    "The combined score is the event total (sum of segments); TES and PCS do not apply.",
    "Il punteggio combinato è il totale della gara (somma dei segmenti); TES e PCS non si applicano.",
  ],
  m_short: ["Programa corto / 1.er segmento", "Short program / 1st segment", "Programma corto / 1° segmento"],
  m_long: ["Programa largo / 2.º segmento", "Long program / 2nd segment", "Programma lungo / 2° segmento"],
  m_combined: ["Puntuación combinada (total de la prueba)", "Combined score (event total)", "Punteggio combinato (totale della gara)"],
  s_total: ["Total del segmento", "Segment total", "Totale del segmento"],
  s_tes: ["Puntuación técnica (TES)", "Technical score (TES)", "Punteggio tecnico (TES)"],
  s_pcs: ["Componentes (PCS)", "Components (PCS)", "Componenti (PCS)"],
  col_total: ["Total", "Total", "Totale"],
  col_tes: ["Puntuación", "Score", "Punteggio"],
  g_men: ["Hombres", "Men", "Uomini"],
  g_ladies: ["Mujeres", "Ladies", "Donne"],
  g_none: ["Parejas / mixto", "Pairs / mixed", "Coppie / misto"],
  g_men_s: ["Masculino", "Men", "Maschile"],
  g_ladies_s: ["Femenino", "Ladies", "Femminile"],
  event_col: ["Prueba", "Event", "Gara"],
  competition_col: ["Competición", "Competition", "Competizione"],
  value: ["Valor", "Value", "Valore"],
  el_kind: ["Tipo de elemento", "Element type", "Tipo di elemento"],
  el_grouped: ["Agrupados", "Grouped", "Raggruppati"],
  el_exact: ["Tipo exacto (según el acta)", "Exact type (as in the score sheet)", "Tipo esatto (come nel verbale)"],
  el_code: ["Código contiene", "Code contains", "Il codice contiene"],
  grp_all: ["Todos los elementos", "All elements", "Tutti gli elementi"],
  grp_jumps: ["Jumps", "Jumps", "Jumps"],
  grp_spins: ["Spins", "Spins", "Spins"],
  grp_steps: ["Steps & Sequences", "Steps & Sequences", "Steps & Sequences"],
  grp_lifts: ["Elevaciones", "Lifts", "Sollevamenti"],
  ty_Jump: ["Solo Jump", "Solo Jump", "Solo Jump"],
  ty_ComboJump: ["Combo Jump", "Combo Jump", "Combo Jump"],
  ty_Spin: ["Solo Spin", "Solo Spin", "Solo Spin"],
  ty_ComboSpin: ["Combo Spin", "Combo Spin", "Combo Spin"],
  "ty_Step Sequence": ["Step Sequence", "Step Sequence", "Step Sequence"],
  // ---- element success rates
  esr_title: ["Element success rates", "Element success rates", "Element success rates"],
  esr_scope_disc: ["modalidad {d}", "discipline {d}", "specialità {d}"],
  esr_scope_all: ["sobre todos sus resultados importados", "over all imported results", "su tutti i risultati importati"],
  esr_b1: ["“Sin error” = porcentaje de veces con QOE ≥ 0.", "“No error” = percentage of times with QOE ≥ 0.", "“Senza errori” = percentuale di volte con QOE ≥ 0."],
  esr_b2: [
    "“Caídas” = elementos con −3 de todos los jueces (en el acta coincide con la deducción Falls).",
    "“Falls” = elements with −3 from all judges (in the score sheet it matches the Falls deduction).",
    "“Cadute” = elementi con −3 da tutti i giudici (nel verbale coincide con la deduzione Falls).",
  ],
  esr_b3: [
    "<, <<, <<< = jumps under-rotated, half-rotated y downgraded. En “cada jump por separado” se cuenta cada jump de un combo; en “elemento completo”, los jumps marcados de ese combo.",
    "<, <<, <<< = under-rotated, half-rotated and downgraded jumps. In “each jump separately” every jump in a combination counts; in “full element”, the marked jumps of that combination.",
    "<, <<, <<< = jumps under-rotated, half-rotated e downgraded. In “ogni jump separatamente” si conta ogni jump di un combo; in “elemento completo”, i jumps segnati di quel combo.",
  ],
  esr_b4: [
    "“Posiciones confirmadas” = posiciones del spin que salen con nivel (las que no, salen como NL). “Media jueces” es la puntuación media de los jueces (−3 a +3); “QOE medio” es el QOE en puntos.",
    "“Confirmed positions” = spin positions that get a level (those that don't show as NL). “Judges' mean” is the judges' average mark (−3 to +3); “Mean QOE” is the QOE in points.",
    "“Posizioni confermate” = posizioni dello spin che ottengono un livello (le altre risultano NL). “Media giudici” è il punteggio medio dei giudici (da −3 a +3); “QOE medio” è il QOE in punti.",
  ],
  esr_none: ["Sin elementos detallados.", "No detailed elements.", "Nessun elemento dettagliato."],
  esr_times: ["Veces", "Times", "Volte"],
  c_qoe_mean: ["QOE medio", "Mean QOE", "QOE medio"],
  c_judges_mean: ["Media jueces", "Judges' mean", "Media giudici"],
  c_falls: ["Caídas", "Falls", "Cadute"],
  c_noerr: ["Sin error", "No error", "Senza errori"],
  c_positive: ["Positivo", "Positive", "Positivo"],
  c_combo: ["En combo", "In combo", "In combinazione"],
  c_pos_conf: ["Posiciones confirmadas", "Confirmed positions", "Posizioni confermate"],
  c_nl: ["Sin nivel (NL)", "No level (NL)", "Senza livello (NL)"],
  c_with_level: ["Con nivel", "With level", "Con livello"],
  c_levels: ["Niveles", "Levels", "Livelli"],
  gt_Saltos: ["Jumps (elemento completo, combos incluidos)", "Jumps (full element, combos included)", "Jumps (elemento completo, combo inclusi)"],
  "gt_Saltos por tipo": ["Jumps (cada jump por separado)", "Jumps (each jump separately)", "Jumps (ogni jump separatamente)"],
  gt_Piruetas: ["Spins (combo completo)", "Spins (full combo)", "Spins (combo completo)"],
  "gt_Piruetas por posición": ["Spins (por posición)", "Spins (by position)", "Spins (per posizione)"],
  "gt_Pasos y secuencias": ["Steps & Sequences", "Steps & Sequences", "Steps & Sequences"],
  gt_Elevaciones: ["Elevaciones", "Lifts", "Sollevamenti"],
  gt_Otros: ["Otros", "Other", "Altri"],
  not_configured: [
    "Falta la variable SCORES_DATABASE_URL (la base de datos de Scores).",
    "The SCORES_DATABASE_URL variable is missing (the Scores database).",
    "Manca la variabile SCORES_DATABASE_URL (il database di Scores).",
  ],
} as const satisfies Record<string, Tri>;

export type MsgKey = keyof typeof M;
const IDX: Record<Locale, 0 | 1 | 2> = { es: 0, en: 1, it: 2 };

export type T = ((key: MsgKey, vars?: Record<string, string | number>) => string) & {
  n: (key: string, count: number) => string; // elige key_one / key_other
  locale: Locale;
};

export function makeT(locale: Locale): T {
  const raw = (key: string, vars?: Record<string, string | number>) => {
    const row = (M as Record<string, Tri>)[key];
    let s = row ? row[IDX[locale]] : key;
    if (vars) for (const k of Object.keys(vars)) s = s.split(`{${k}}`).join(String(vars[k]));
    return s;
  };
  const t = ((key: MsgKey, vars?: Record<string, string | number>) => raw(key, vars)) as T;
  t.n = (key, count) => raw(count === 1 ? `${key}_one` : `${key}_other`);
  t.locale = locale;
  return t;
}

// ---------- etiquetas de datos (valores guardados -> texto en el idioma) ----------
const norm = (v: string) => v.normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toLowerCase();

const CIRCUIT: Record<string, [string, string, string]> = {
  "world skate": ["World Skate", "World Skate", "World Skate"],
  europa: ["Europa", "Europe", "Europa"],
  europe: ["Europa", "Europe", "Europa"],
  america: ["América", "America", "America"],
  panamericano: ["Panamericano", "Pan-American", "Panamericano"],
  espana: ["España", "Spain", "Spagna"],
  italia: ["Italia", "Italy", "Italia"],
  internacional: ["Internacional", "International", "Internazionale"],
  international: ["Internacional", "International", "Internazionale"],
  francia: ["Francia", "France", "Francia"],
  alemania: ["Alemania", "Germany", "Germania"],
  portugal: ["Portugal", "Portugal", "Portogallo"],
  argentina: ["Argentina", "Argentina", "Argentina"],
  chile: ["Chile", "Chile", "Cile"],
  colombia: ["Colombia", "Colombia", "Colombia"],
  brasil: ["Brasil", "Brazil", "Brasile"],
  mexico: ["México", "Mexico", "Messico"],
  "reino unido": ["Reino Unido", "United Kingdom", "Regno Unito"],
  otras: ["Otras", "Other", "Altre"],
};
export function circuitLabel(v: string, locale: Locale): string {
  const r = CIRCUIT[norm(v)];
  return r ? r[IDX[locale]] : v;
}

const CATEGORY: Record<string, [string, string, string]> = {
  cadets: ["Cadets", "Cadets", "Cadetti"],
  cadete: ["Cadete", "Cadet", "Cadetti"],
  youth: ["Youth", "Youth", "Youth"],
  junior: ["Junior", "Junior", "Junior"],
  juniores: ["Juniores", "Junior", "Juniores"],
  senior: ["Senior", "Senior", "Senior"],
  seniores: ["Seniores", "Senior", "Seniores"],
  large: ["Large", "Large", "Large"],
  small: ["Small", "Small", "Small"],
};
export function categoryLabel(v: string, locale: Locale): string {
  const r = CATEGORY[norm(v)];
  return r ? r[IDX[locale]] : v;
}
