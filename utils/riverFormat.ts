import type { AlertLevel, RiverStation, RiverThresholds, WaterUnit } from '../shared/types/river'

export function formatNumberId(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return '—'
  return new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 }).format(value)
}

export function formatNumberFixed1(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return '—'
  return new Intl.NumberFormat('id-ID', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1
  }).format(value)
}

export function formatWaterValue(value: number | null, unit: WaterUnit | string): string {
  if (value === null || !Number.isFinite(value)) return '—'
  return `${formatNumberId(value)} ${unit}`
}

export function formatWaterValueFixed1(value: number | null, unit: WaterUnit | string): string {
  if (value === null || !Number.isFinite(value)) return '—'
  return `${formatNumberFixed1(value)} ${unit}`
}

export function formatTimeWib(iso: string | null | undefined): string {
  if (!iso) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '—'
  return (
    new Intl.DateTimeFormat('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Asia/Jakarta'
    }).format(date) + ' WIB'
  )
}

export function formatDateTimeWib(iso: string | null | undefined): string {
  if (!iso) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '—'
  return (
    new Intl.DateTimeFormat('id-ID', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Asia/Jakarta'
    }).format(date) + ' WIB'
  )
}

export function getStatusHexColor(status: AlertLevel): string {
  switch (status) {
    case 'siaga1':
      return '#ef4444'
    case 'siaga2':
      return '#f97316'
    case 'siaga3':
      return '#fbbf24'
    case 'offline':
      return '#64748b'
    default:
      return '#38bdf8'
  }
}

export function getFillRatio(station: Pick<RiverStation, 'online' | 'value' | 'thresholds' | 'unit'>): number {
  if (!station.online || station.value === null) return 0.15
  const maxRef = station.thresholds.siaga1 || station.thresholds.siaga2 || station.thresholds.siaga3
  if (maxRef && maxRef > 0) {
    return Math.max(0.16, Math.min(1, station.value / maxRef))
  }
  return station.unit === 'mdpl' ? 0.45 : 0.35
}

export interface SparklineTick {
  y: number
  value: number
  label: string
  color?: string
}

export interface SparklineZone {
  id: 'siaga1' | 'siaga2' | 'siaga3' | 'normal'
  label: string
  y: number
  height: number
  color: string
  opacity: number
}

export interface SparklineGeometry {
  coords: Array<{ x: number; y: number; ts: string; val: number }>
  polyline: string
  area: string
  min: number
  max: number
  firstTs: string
  lastTs: string
  padLeft: number
  padRight: number
  yTicks: SparklineTick[]
  zones: SparklineZone[]
  yS3: number | null
  yS2: number | null
  yS1: number | null
}

function formatTickValue(val: number): string {
  return new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 }).format(Math.round(val * 10) / 10)
}

export function computeSparklineGeometry(
  history: readonly [string, number][],
  thresholds: RiverThresholds,
  width = 308,
  height = 124,
  padLeft = 38,
  padRight = 24,
  padY = 10
): SparklineGeometry | null {
  const valid = history.filter(([, v]) => Number.isFinite(v))
  if (valid.length === 0) return null

  const vals = valid.map(([, v]) => v)
  const rawMin = Math.min(...vals)
  const rawMax = Math.max(...vals)

  const thresholdVals = [thresholds.siaga1, thresholds.siaga2, thresholds.siaga3].filter(
    (v): v is number => v !== null && Number.isFinite(v)
  )
  const hasThresholds = thresholdVals.length > 0

  let minVal: number
  let maxVal: number

  if (hasThresholds) {
    const topThreshold = Math.max(...thresholdVals)
    const lowThreshold = Math.min(...thresholdVals)
    const refSpan = Math.max(topThreshold - lowThreshold, 20)
    // Include Siaga 1 at the top with ~18% headroom so the red Siaga 1 band is visible
    maxVal = Math.max(topThreshold + refSpan * 0.22, rawMax + refSpan * 0.1)
    const candidateMin = Math.min(rawMin - refSpan * 0.25, lowThreshold - refSpan * 0.7)
    minVal = rawMin >= 0 && lowThreshold >= 0 ? Math.max(0, candidateMin) : candidateMin
  } else {
    const span = Math.max(rawMax - rawMin, 5)
    minVal = rawMin - span * 0.12
    maxVal = rawMax + span * 0.12
  }

  if (maxVal <= minVal) {
    maxVal = minVal + 10
  }

  const plotWidth = width - padLeft - padRight
  const plotHeight = height - padY * 2
  const bottomY = height - padY

  const toY = (val: number | null): number | null => {
    if (val === null || !Number.isFinite(val)) return null
    const clamped = Math.max(minVal, Math.min(maxVal, val))
    return bottomY - ((clamped - minVal) / (maxVal - minVal)) * plotHeight
  }

  const coords = valid.map(([ts, val], idx) => {
    const x = valid.length === 1 ? padLeft + plotWidth : padLeft + (idx / (valid.length - 1)) * plotWidth
    const y = bottomY - ((val - minVal) / (maxVal - minVal)) * plotHeight
    return { x, y, ts, val }
  })

  const lineCoords =
    coords.length === 1 ? [{ ...coords[0], x: padLeft }, coords[0]] : coords

  const polyline = lineCoords.map(c => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ')
  const area = `${padLeft},${bottomY} ${polyline} ${(width - padRight).toFixed(1)},${bottomY}`

  const yS1 = thresholds.siaga1 !== null ? toY(thresholds.siaga1) : null
  const yS2 = thresholds.siaga2 !== null ? toY(thresholds.siaga2) : null
  const yS3 = thresholds.siaga3 !== null ? toY(thresholds.siaga3) : null

  // Build transparent Siaga zone bands from top (padY) to bottom (bottomY)
  const zones: SparklineZone[] = []
  if (hasThresholds) {
    const addBand = (
      id: SparklineZone['id'],
      label: string,
      topY: number,
      endY: number,
      color: string,
      opacity: number
    ) => {
      const h = endY - topY
      if (h > 1) {
        zones.push({ id, label, y: topY, height: h, color, opacity })
      }
    }

    const s1Boundary = yS1 ?? padY
    const s2Boundary = yS2 ?? s1Boundary
    const s3Boundary = yS3 ?? s2Boundary

    if (yS1 !== null) addBand('siaga1', 'S1', padY, yS1, '#ef4444', 0.16)
    if (yS2 !== null) addBand('siaga2', 'S2', s1Boundary, yS2, '#f97316', 0.13)
    if (yS3 !== null) addBand('siaga3', 'S3', s2Boundary, yS3, '#f59e0b', 0.11)
    addBand('normal', 'Normal', s3Boundary, bottomY, '#38bdf8', 0.04)
  }

  // Build Y-axis ticks: exact threshold values when present, else 4 evenly spaced ticks
  const yTicks: SparklineTick[] = []
  if (hasThresholds) {
    const candidates: Array<{ y: number; value: number; color: string }> = []
    if (thresholds.siaga1 !== null && yS1 !== null) {
      candidates.push({ y: yS1, value: thresholds.siaga1, color: '#fca5a5' })
    }
    if (thresholds.siaga2 !== null && yS2 !== null) {
      candidates.push({ y: yS2, value: thresholds.siaga2, color: '#fdba74' })
    }
    if (thresholds.siaga3 !== null && yS3 !== null) {
      candidates.push({ y: yS3, value: thresholds.siaga3, color: '#fcd34d' })
    }
    candidates.push({ y: bottomY, value: minVal, color: '#94a3b8' })

    candidates.sort((a, b) => a.y - b.y)
    for (const c of candidates) {
      const tooClose = yTicks.some(existing => Math.abs(existing.y - c.y) < 11)
      if (!tooClose) {
        yTicks.push({ y: c.y, value: c.value, label: formatTickValue(c.value), color: c.color })
      }
    }
  } else {
    const tickCount = 4
    for (let i = 0; i < tickCount; i++) {
      const ratio = i / (tickCount - 1)
      const value = maxVal - ratio * (maxVal - minVal)
      const y = padY + ratio * plotHeight
      yTicks.push({ y, value, label: formatTickValue(value), color: '#94a3b8' })
    }
  }

  return {
    coords,
    polyline,
    area,
    min: rawMin,
    max: rawMax,
    firstTs: valid[0][0],
    lastTs: valid[valid.length - 1][0],
    padLeft,
    padRight,
    yTicks,
    zones,
    yS3,
    yS2,
    yS1
  }
}
