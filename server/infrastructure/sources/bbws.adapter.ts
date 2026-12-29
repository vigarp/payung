import { SOURCE_META } from '../../../shared/constants/jabodetabek'
import type { RiverStation, WaterUnit } from '../../../shared/types/river'
import { isInJabodetabek } from '../../domain/geoBounds'
import type { HttpClientPort, RiverSourcePort } from '../../domain/ports'

const BBWS_MARKERS_URL = 'https://hkabbwscc.higertech.com/Home/Markers'
const UPPERCASE_WORDS = new Set(['awlr', 'arr', 'das', 'bbws'])

export interface BbwsMarkerRow {
  id: string
  type: string
  name: string
  slug?: string
  watershedName?: string | null
  latitude?: number | null
  longitude?: number | null
  unit?: string | null
  lastReading?: string | null
  lastData?: string | number | null
  deviceStatus?: string | null
}

function titleCase(str: string): string {
  return str
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .map(w => (UPPERCASE_WORDS.has(w) ? w.toUpperCase() : w.charAt(0).toUpperCase() + w.slice(1)))
    .join(' ')
}

export function parseFirstPipeNumber(raw: string | number | null | undefined): number | null {
  if (raw === null || raw === undefined) return null
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : null
  const first = raw.split('|')[0]?.trim()
  if (!first) return null
  const parsed = Number(first)
  return Number.isFinite(parsed) ? parsed : null
}

export function normalizeBbwsMarkers(rows: readonly BbwsMarkerRow[]): RiverStation[] {
  const stations: RiverStation[] = []

  for (const row of rows) {
    if (row.type !== 'AWLR' && row.type !== 'AWLR_ARR') continue
    const lat = Number(row.latitude)
    const lng = Number(row.longitude)
    if (!isInJabodetabek(lat, lng)) continue

    const isMdpl = (row.unit || '').toLowerCase().includes('mdpl')
    const unit: WaterUnit = isMdpl ? 'mdpl' : 'cm'
    const factor = isMdpl ? 1 : 100

    const rawVal = parseFirstPipeNumber(row.lastData)
    const value = rawVal !== null ? Math.round(rawVal * factor * 10) / 10 : null
    const online = (row.deviceStatus || '').toLowerCase() === 'online' && value !== null

    stations.push({
      id: `bbws-${row.slug || row.id}`,
      name: titleCase(row.name.replace(/^POS\s+AWLR(\s+DAN\s+ARR)?\s+/i, '')),
      source: 'bbws',
      sourceLabel: SOURCE_META.bbws.label,
      mergedSources: ['bbws'],
      lat,
      lng,
      value,
      unit,
      status: online ? 'normal' : 'offline',
      statusLabel: online ? 'Normal' : 'Offline',
      online,
      thresholds: { siaga1: null, siaga2: null, siaga3: null },
      watershed: row.watershedName ? titleCase(row.watershedName) : null,
      region: 'WS Ciliwung-Cisadane',
      debit: null,
      trend: 'unknown',
      delta1h: null,
      affectedAreas: null,
      readingAt: row.lastReading || null,
      history: []
    })
  }

  return stations
}

export class BbwsSourceAdapter implements RiverSourcePort {
  readonly id = 'bbws' as const
  readonly label = SOURCE_META.bbws.label

  constructor(private readonly http: HttpClientPort) {}

  async fetchStations(): Promise<RiverStation[]> {
    const payload = await this.http.getJson<BbwsMarkerRow[]>(BBWS_MARKERS_URL)
    return normalizeBbwsMarkers(Array.isArray(payload) ? payload : [])
  }
}
