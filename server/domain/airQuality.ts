import type { AirQualityStation, AqiCategory } from '../../shared/types/river'
import { isInJabodetabek } from './geoBounds'

export interface WaqiBoundsItem {
  uid?: unknown
  lat?: unknown
  lon?: unknown
  aqi?: unknown
  station?: {
    name?: unknown
    time?: unknown
  } | null
}

export interface WaqiBoundsPayload {
  status?: unknown
  data?: unknown
}

export function classifyAqi(aqi: number | null): { category: AqiCategory; label: string } {
  if (aqi === null || !Number.isFinite(aqi) || aqi < 0) {
    return { category: 'unknown', label: 'Offline' }
  }
  if (aqi <= 50) return { category: 'good', label: 'Baik' }
  if (aqi <= 100) return { category: 'moderate', label: 'Sedang' }
  if (aqi <= 150) return { category: 'sensitive', label: 'Sensitif' }
  if (aqi <= 200) return { category: 'unhealthy', label: 'Tidak Sehat' }
  if (aqi <= 300) return { category: 'very_unhealthy', label: 'Sangat Tidak Sehat' }
  return { category: 'hazardous', label: 'Berbahaya' }
}

function parseAqiNumber(raw: unknown): number | null {
  if (raw === null || raw === undefined) return null
  if (typeof raw === 'number') {
    return Number.isFinite(raw) && raw >= 0 ? Math.round(raw) : null
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim()
    if (!trimmed || trimmed === '-') return null
    const parsed = Number(trimmed)
    return Number.isFinite(parsed) && parsed >= 0 ? Math.round(parsed) : null
  }
  return null
}

export function normalizeWaqiBounds(payload: unknown): AirQualityStation[] {
  if (!payload || typeof payload !== 'object') return []
  const raw = payload as WaqiBoundsPayload
  if (raw.status !== 'ok' || !Array.isArray(raw.data)) return []

  const seen = new Set<number>()
  const stations: AirQualityStation[] = []

  for (const item of raw.data as WaqiBoundsItem[]) {
    if (!item || typeof item !== 'object') continue
    const uid = Number(item.uid)
    const lat = Number(item.lat)
    const lng = Number(item.lon)
    if (!Number.isFinite(uid) || seen.has(uid)) continue
    if (!isInJabodetabek(lat, lng)) continue
    seen.add(uid)

    const rawName = typeof item.station?.name === 'string' ? item.station.name : `Stasiun ${uid}`
    const name = rawName.replace(/\s+/g, ' ').trim() || `Stasiun ${uid}`
    const readingAt =
      typeof item.station?.time === 'string' && item.station.time.trim()
        ? item.station.time.trim()
        : null

    const aqi = parseAqiNumber(item.aqi)
    const { category, label } = classifyAqi(aqi)

    stations.push({
      id: `waqi-${uid}`,
      uid,
      name,
      lat,
      lng,
      aqi,
      category,
      categoryLabel: label,
      readingAt
    })
  }

  stations.sort((a, b) => {
    if (a.aqi === null && b.aqi !== null) return 1
    if (a.aqi !== null && b.aqi === null) return -1
    if (a.aqi !== null && b.aqi !== null && b.aqi !== a.aqi) return b.aqi - a.aqi
    return a.name.localeCompare(b.name, 'id')
  })

  return stations
}
