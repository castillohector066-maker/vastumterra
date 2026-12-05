export interface Beach {
  id: string
  name: string
  lat: number
  lng: number
  radiusKm: number
  zoom: number
  available: boolean
}

// Coordenadas aproximadas — verificar en campo antes del demo
export const BEACHES: Beach[] = [
  { id: 'mata-oscura', name: 'Mata Oscura', lat: 7.9700, lng: -80.5533, radiusKm: 5, zoom: 14, available: true },
  { id: 'mariato',     name: 'Mariato',     lat: 7.6794, lng: -80.8740, radiusKm: 5, zoom: 14, available: false },
]

export function distanceKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371
  const dLat = (lat2 - lat1) * Math.PI / 180
  const dLng = (lng2 - lng1) * Math.PI / 180
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dLng / 2) ** 2
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

export function isNearBeach(beach: Beach, lat: number, lng: number): boolean {
  return distanceKm(lat, lng, beach.lat, beach.lng) <= beach.radiusKm
}
