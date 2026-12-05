/**
 * Datos compartidos del mapeo: tipo de registro, categorías y registros iniciales.
 * El estado vive en App para que el Panel y el Mapa muestren los mismos datos.
 */

export type Urgency = 'Baja' | 'Media' | 'Alta'

export interface WasteMarker {
  id: string
  lat: number
  lng: number
  category: string
  confidence: number
  urgency: Urgency
  date: string
  isDrone?: boolean
  /** Registro de ejemplo precargado (no proviene de un monitoreo real). */
  isSample?: boolean
}

export const WASTE_CATEGORIES = [
  { name: 'Plástico', color: '#38bdf8' },
  { name: 'Vidrio',   color: '#a78bfa' },
  { name: 'Metal',    color: '#f472b6' },
  { name: 'Papel',    color: '#fbbf24' },
  { name: 'Otros',    color: '#94a3b8' },
] as const

export const URGENCY_LEVELS: Urgency[] = ['Alta', 'Media', 'Baja']

export const URGENCY_COLORS: Record<Urgency, string> = {
  Alta: '#ef4444',
  Media: '#f59e0b',
  Baja: '#22c55e',
}

export function categoryColor(name: string): string {
  return WASTE_CATEGORIES.find(c => c.name === name)?.color ?? '#94a3b8'
}

const today = () => new Date().toLocaleDateString('es-ES')

/** Registros de ejemplo que ya traía el prototipo (ver defecto D4 en CONTEXTO_CLAUDE.md). */
export const INITIAL_MARKERS: WasteMarker[] = [
  { id: '1', lat: 7.4565, lng: -80.9238, category: 'Plástico', confidence: 0.94, urgency: 'Alta',  date: today(), isSample: true },
  { id: '2', lat: 7.4540, lng: -80.9224, category: 'Vidrio',   confidence: 0.88, urgency: 'Media', date: today(), isSample: true },
  { id: '3', lat: 7.4518, lng: -80.9210, category: 'Plástico', confidence: 0.91, urgency: 'Alta',  date: today(), isSample: true },
  { id: '4', lat: 7.4495, lng: -80.9199, category: 'Metal',    confidence: 0.79, urgency: 'Baja',  date: today(), isSample: true },
  { id: '5', lat: 7.4472, lng: -80.9187, category: 'Plástico', confidence: 0.86, urgency: 'Media', date: today(), isSample: true },
]

export interface MarkerStats {
  total: number
  samples: number
  avgConfidence: number
  /** 0–100, misma fórmula que el panel del mapa: Alta=3, Media=2, Baja=1. */
  urgencyIndex: number
  byCategory: Record<string, number>
  byUrgency: Record<Urgency, number>
}

export function computeMarkerStats(markers: WasteMarker[]): MarkerStats {
  const total = markers.length
  const avgConfidence = total > 0 ? markers.reduce((a, m) => a + m.confidence, 0) / total : 0
  const urgencySum = markers.reduce((a, m) => a + (m.urgency === 'Alta' ? 3 : m.urgency === 'Media' ? 2 : 1), 0)
  const urgencyIndex = total > 0 ? (urgencySum / (total * 3)) * 100 : 0
  const byCategory = Object.fromEntries(WASTE_CATEGORIES.map(c => [c.name, markers.filter(m => m.category === c.name).length]))
  const byUrgency = { Alta: 0, Media: 0, Baja: 0 } as Record<Urgency, number>
  for (const m of markers) byUrgency[m.urgency]++
  return { total, samples: markers.filter(m => m.isSample).length, avgConfidence, urgencyIndex, byCategory, byUrgency }
}

export function urgencyLabel(index: number): { text: string; color: string } {
  if (index > 66) return { text: 'CRÍTICO', color: URGENCY_COLORS.Alta }
  if (index > 33) return { text: 'MEDIO', color: URGENCY_COLORS.Media }
  return { text: 'BAJO', color: URGENCY_COLORS.Baja }
}
