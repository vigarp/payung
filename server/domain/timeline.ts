import type { RiverStation, TimelineEvent } from '../../shared/types/river'
import { STATUS_SEVERITY } from './alertLevel'

export type HistoryMap = Record<string, Array<[string, number]>>

const HISTORY_WINDOW_MS = 24 * 60 * 60 * 1000
const MIN_APPEND_GAP_MS = 4 * 60 * 1000
const MAX_STORED_POINTS = 180
const MAX_RETURNED_POINTS = 48

export function updateHistoryAndTrend(
  stations: RiverStation[],
  historyMap: HistoryMap,
  nowMs: number
): void {
  const nowIso = new Date(nowMs).toISOString()
  const cutoff = nowMs - HISTORY_WINDOW_MS
  const oneHourAgo = nowMs - 60 * 60 * 1000

  for (const station of stations) {
    if (station.value === null || !station.online) continue

    const list = [...(historyMap[station.id] || [])]
    const last = list[list.length - 1]
    const ts = station.readingAt || nowIso

    const lastTime = last ? Date.parse(last[0]) : 0
    const curTime = Date.parse(ts) || nowMs

    if (!last || curTime - lastTime >= MIN_APPEND_GAP_MS || last[1] !== station.value) {
      list.push([ts, station.value])
    }

    const trimmed = list
      .filter(([pointTs]) => {
        const parsed = Date.parse(pointTs)
        return Number.isNaN(parsed) || parsed >= cutoff
      })
      .slice(-MAX_STORED_POINTS)

    historyMap[station.id] = trimmed

    if (station.delta1h === null && trimmed.length >= 2) {
      let ref = trimmed[0]
      for (const pt of trimmed) {
        const ptTime = Date.parse(pt[0])
        if (!Number.isNaN(ptTime) && ptTime <= oneHourAgo) {
          ref = pt
        }
      }
      if (ref && ref !== trimmed[trimmed.length - 1]) {
        const diff = Math.round((station.value - ref[1]) * 10) / 10
        station.delta1h = diff
        if (Math.abs(diff) >= 1) {
          station.trend = diff > 0 ? 'up' : 'down'
        } else {
          station.trend = 'const'
        }
      }
    }

    station.history = trimmed.slice(-MAX_RETURNED_POINTS)
  }
}

export function buildTimeline(stations: readonly RiverStation[], nowIso: string): TimelineEvent[] {
  const events: TimelineEvent[] = []

  for (const station of stations) {
    if (!station.online || station.value === null) continue
    const ts = station.readingAt || nowIso

    if (station.status === 'siaga1' || station.status === 'siaga2' || station.status === 'siaga3') {
      const trendSuffix =
        station.delta1h !== null && Math.abs(station.delta1h) >= 1
          ? ` · ${station.delta1h > 0 ? 'Naik' : 'Turun'} ${Math.abs(station.delta1h)} ${station.unit}`
          : ''

      events.push({
        id: `alert-${station.id}`,
        stationId: station.id,
        stationName: station.name,
        source: station.source,
        timestamp: ts,
        value: station.value,
        unit: station.unit,
        status: station.status,
        statusLabel: station.statusLabel,
        kind: 'alert',
        message: `${station.statusLabel}${trendSuffix}`
      })
    } else if (station.delta1h !== null && Math.abs(station.delta1h) >= 5) {
      events.push({
        id: `change-${station.id}`,
        stationId: station.id,
        stationName: station.name,
        source: station.source,
        timestamp: ts,
        value: station.value,
        unit: station.unit,
        status: station.status,
        statusLabel: station.statusLabel,
        kind: 'change',
        message: `${station.delta1h > 0 ? 'Naik' : 'Turun'} ${Math.abs(station.delta1h)} ${station.unit} dari pembacaan sebelumnya`
      })
    }
  }

  return events
    .sort((a, b) => {
      if (a.kind !== b.kind) return a.kind === 'alert' ? -1 : 1
      const sevDiff = STATUS_SEVERITY[b.status] - STATUS_SEVERITY[a.status]
      if (sevDiff !== 0) return sevDiff
      return Date.parse(b.timestamp) - Date.parse(a.timestamp)
    })
    .slice(0, 15)
}
