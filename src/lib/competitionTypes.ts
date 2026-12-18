// Competición tal como la usan las listas públicas (/calendario, /competitions).
// Todo son tipos simples y fechas en ISO, para poder guardarlo en caché y pasarlo a componentes cliente.
export interface CompetitionListItem {
  id: string;
  name: string;
  season: string;
  location: string | null;
  website: string | null;
  startDate: string; // ISO (medianoche UTC del día de inicio)
  endDate: string; // ISO (medianoche UTC del día de fin)
  circuit: string | null;
  modalities: string[];
  dateStatus: string | null; // null = fechas confirmadas · "PROVISIONAL" · "TBD" (por determinar)
  eventCount: number; // pruebas reales (no de prueba)
  predictionEvents: number; // pruebas con patinadores inscritos: se pueden hacer predicciones
  fantasyEvents: number; // pruebas con slots de Fantasy generados: hay Fantasy/Draft
}
