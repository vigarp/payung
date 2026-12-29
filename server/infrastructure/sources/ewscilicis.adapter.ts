import { SOURCE_META } from '../../../shared/constants/jabodetabek'
import type { RiverStation, TrendDirection, WaterUnit } from '../../../shared/types/river'
import { classifyEwsStatus } from '../../domain/alertLevel'
import { isInJabodetabek } from '../../domain/geoBounds'
import type { HttpClientPort, RiverSourcePort } from '../../domain/ports'

const EWS_AWLR_URL = 'https://ewscilicis.id/Home/GetAwlrLastReading'

export interface EwsAwlrRow {
  id: string
  name: string
  watershed_name?: string | null
  latitude?: number | null
  longitude?: number | null
  regency_name?: string | null
  district_name?: string | null
  unit_display?: string | null
  siaga1?: number | null
  siaga2?: number | null
  siaga3?: number | null
  water_level?: number | null
  debit?: number | null
  change_value?: number | null
  change_status?: string | null
  warning_status?: string | number | null
  reading_at?: string | null
  status?: string | null
}

const UPPERCASE_WORDS = new Set(['pda', 'pa', 'ps', 'awlr', 'das', 'dki'])

function toWibIso(raw: string | null | undefined): string | null {
  if (!raw) return null
  if (raw.endsWith('Z') || /[+-]\d{2}:\d{2}$/.test(raw)) return raw
  return `${raw}+07:00`
}

function mapTrend(raw: string | null | undefined): TrendDirection {
  const lower = (raw || '').toLowerCase()
  if (lower === 'up' || lower === 'naik') return 'up'
  if (lower === 'down' || lower === 'turun') return 'down'
  if (lower === 'const' || lower === 'tetap') return 'const'
  return 'unknown'
}

function titleCase(str: string): string {
  return str
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .map(w => (UPPERCASE_WORDS.has(w) ? w.toUpperCase() : w.charAt(0).toUpperCase() + w.slice(1)))
    .join(' ')
}

function scaleAndRound(val: number | null | undefined, factor: number): number | null {
  if (val === null || val === undefined || !Number.isFinite(Number(val))) return null
  return Math.round(Number(val) * factor * 10) / 10
}

export function normalizeEwsAwlr(rows: readonly EwsAwlrRow[]): RiverStation[] {
  const stations: RiverStation[] = []

  for (const row of rows) {
    const lat = Number(row.latitude)
    const lng = Number(row.longitude)
    if (!isInJabodetabek(lat, lng)) continue

    const isMdpl = (row.unit_display || '').toLowerCase().includes('mdpl')
    const unit: WaterUnit = isMdpl ? 'mdpl' : 'cm'
    const factor = isMdpl ? 1 : 100

    const value = scaleAndRound(row.water_level, factor)
    const siaga1 = scaleAndRound(row.siaga1, factor)
    const siaga2 = scaleAndRound(row.siaga2, factor)
    const siaga3 = scaleAndRound(row.siaga3, factor)
    const online = (row.status || '').toLowerCase() === 'online' && value !== null

    const thresholds = {
      siaga1: siaga1 !== null && siaga1 > 0 ? siaga1 : null,
      siaga2: siaga2 !== null && siaga2 > 0 ? siaga2 : null,
      siaga3: siaga3 !== null && siaga3 > 0 ? siaga3 : null
    }

    const { status, label } = classifyEwsStatus(online, row.warning_status, value, thresholds)

    const regionParts = [row.district_name, row.regency_name]
      .filter((x): x is string => Boolean(x && x.trim()))
      .map(titleCase)

    stations.push({
      id: `ews-${row.id}`,
      name: titleCase(row.name || 'Pos AWLR'),
      source: 'ewscilicis',
      sourceLabel: SOURCE_META.ewscilicis.label,
      mergedSources: ['ewscilicis'],
      lat,
      lng,
      value,
      unit,
      status,
      statusLabel: label,
      online,
      thresholds,
      watershed: row.watershed_name ? titleCase(row.watershed_name) : null,
      region: regionParts.length ? regionParts.join(', ') : null,
      debit:
        typeof row.debit === 'number' && Number.isFinite(row.debit)
          ? Math.round(row.debit * 100) / 100
          : null,
      trend: mapTrend(row.change_status),
      delta1h: scaleAndRound(row.change_value, factor),
      affectedAreas: null,
      readingAt: toWibIso(row.reading_at),
      history: []
    })
  }

  return stations
}

export class EwsCilicisSourceAdapter implements RiverSourcePort {
  readonly id = 'ewscilicis' as const
  readonly label = SOURCE_META.ewscilicis.label

  constructor(private readonly http: HttpClientPort) {}

  async fetchStations(): Promise<RiverStation[]> {
    const payload = await this.http.getJson<{ response?: EwsAwlrRow[] }>(EWS_AWLR_URL)
    return normalizeEwsAwlr(Array.isArray(payload.response) ? payload.response : [])
  }
}
