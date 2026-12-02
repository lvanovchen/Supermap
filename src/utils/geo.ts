import { area as turfArea, buffer as turfBuffer } from '@turf/turf'

export interface LonLat {
  lon: number
  lat: number
}

export function closeRing(coords: Array<[number, number]>): Array<[number, number]> {
  if (coords.length === 0) return coords
  const first = coords[0]
  const last = coords[coords.length - 1]
  if (first[0] === last[0] && first[1] === last[1]) return coords
  return [...coords, [first[0], first[1]]]
}

export function areaFromLonLat(coords: Array<[number, number]>): number {
  if (coords.length < 3) return 0
  const ring = closeRing(coords)
  try {
    return turfArea({
      type: 'Polygon',
      coordinates: [ring],
    } as any)
  } catch {
    return 0
  }
}

export function bufferGeometry(
  geometry:
    | { type: 'Point'; coordinates: [number, number] }
    | { type: 'LineString'; coordinates: Array<[number, number]> }
    | { type: 'Polygon'; coordinates: Array<Array<[number, number]>> },
  radiusMeters: number,
): any {
  try {
    return turfBuffer(geometry as any, radiusMeters, {
      units: 'meters',
      steps: 64,
    } as any)
  } catch {
    return null
  }
}

export function centroidLonLat(coords: LonLat[]): LonLat {
  if (coords.length === 0) return { lon: 0, lat: 0 }
  const total = coords.reduce(
    (acc, item) => ({ lon: acc.lon + item.lon, lat: acc.lat + item.lat }),
    { lon: 0, lat: 0 },
  )
  return { lon: total.lon / coords.length, lat: total.lat / coords.length }
}

export function formatArea(squareMeters: number): string {
  if (!Number.isFinite(squareMeters) || squareMeters <= 0) return '0 m²'
  if (squareMeters >= 1_000_000) {
    return `${(squareMeters / 1_000_000).toFixed(3)} km²`
  }
  return `${squareMeters.toFixed(2)} m²`
}

export function formatDistance(meters: number): string {
  if (!Number.isFinite(meters) || meters <= 0) return '0 m'
  if (meters >= 1000) return `${(meters / 1000).toFixed(3)} km`
  return `${meters.toFixed(2)} m`
}

export function formatValue(value: unknown): string {
  if (value === null || value === undefined) return '--'
  if (typeof value === 'number') {
    return Number.isInteger(value) ? String(value) : value.toFixed(3)
  }
  if (typeof value === 'boolean') return value ? '是' : '否'
  if (typeof value === 'object') {
    try {
      return JSON.stringify(value)
    } catch {
      return String(value)
    }
  }
  return String(value)
}
