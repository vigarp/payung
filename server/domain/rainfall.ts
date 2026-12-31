import type { RainIntensity, RainStation } from '../../shared/types/river'
import { isInJabodetabek } from './geoBounds'

export interface EwsArrRow {
  id: string
  name: string
  watershed_name?: string | null
  latitude?: number | null
  longitude?: number | null
  regency_name?: string | null
  district_name?: string | null
  rainfall?: number | null
  rainfall_last_hour?: number | null
  intensity_last_hour?: string | null
  reading_at?: string | null
  status?: string | null
}

const UPPERCASE_WORDS = new Set(['pch', 'arr', 'das', 'dki'])

function titleCase(str: string): string {
  return str
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .map(w => (UPPERCASE_WORDS.has(w) ? w.toUpperCase() : w.charAt(0).toUpperCase() + w.slice(1)))
    .join(' ')
}

function toWibIso(raw: string | null | undefined): string | null {
  if (!raw) return null
  if (raw.endsWith('Z') || /[+-]\d{2}:\d{2}$/.test(raw)) return raw
  return `${raw}+07:00`
}

export function classifyRainIntensity(
  mmPerHour: number,
  rawLabel: string | null | undefined
): { intensity: RainIntensity; label: string } {
  const lower = (rawLabel || '').toLowerCase()
  if (mmPerHour >= 20 || lower.includes('sangat lebat')) {
    return { intensity: 'extreme', label: 'Sangat Lebat' }
  }
  if (mmPerHour >= 10 || lower.includes('lebat')) {
    return { intensity: 'heavy', label: 'Hujan Lebat' }
  }
  if (mmPerHour >= 5 || lower.includes('sedang')) {
    return { intensity: 'moderate', label: 'Hujan Sedang' }
  }
  if (mmPerHour > 0 || lower.includes('ringan')) {
    return { intensity: 'light', label: 'Hujan Ringan' }
  }
  return { intensity: 'dry', label: 'Tidak Hujan' }
}

export function normalizeEwsArr(rows: readonly EwsArrRow[]): RainStation[] {
  const stations: RainStation[] = []

  for (const row of rows) {
    const lat = Number(row.latitude)
    const lng = Number(row.longitude)
    if (!isInJabodetabek(lat, lng)) continue

    const mm1h = Number.isFinite(Number(row.rainfall_last_hour))
      ? Math.max(0, Math.round(Number(row.rainfall_last_hour) * 10) / 10)
      : 0
    const mmDaily = Number.isFinite(Number(row.rainfall))
      ? Math.max(0, Math.round(Number(row.rainfall) * 10) / 10)
      : 0

    const online = (row.status || '').toLowerCase() === 'online'
    const { intensity, label } = classifyRainIntensity(mm1h, row.intensity_last_hour)

    const regionParts = [row.district_name, row.regency_name]
      .filter((x): x is string => Boolean(x && x.trim()))
      .map(titleCase)

    stations.push({
      id: `arr-${row.id}`,
      name: titleCase(row.name || 'Pos Hujan'),
      lat,
      lng,
      rainfall1h: mm1h,
      rainfallDaily: mmDaily,
      intensity,
      intensityLabel: label,
      watershed: row.watershed_name ? titleCase(row.watershed_name) : null,
      region: regionParts.length ? regionParts.join(', ') : null,
      online,
      readingAt: toWibIso(row.reading_at)
    })
  }

  // Sort: highest 1h rainfall first, then highest daily, then alphabetical
  stations.sort((a, b) => {
    if (b.rainfall1h !== a.rainfall1h) return b.rainfall1h - a.rainfall1h
    if (b.rainfallDaily !== a.rainfallDaily) return b.rainfallDaily - a.rainfallDaily
    return a.name.localeCompare(b.name, 'id')
  })

  return stations
}
