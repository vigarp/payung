import { describe, expect, it } from 'vitest'
import type { RiverStation } from '../../shared/types/river'
import { filterStations } from '../../utils/riverFilter'
import {
  computeSparklineGeometry,
  formatDateTimeWib,
  formatNumberId,
  formatTimeWib,
  formatWaterValue,
  formatWaterValueFixed1,
  getFillRatio,
  getStatusHexColor
} from '../../utils/riverFormat'

function makeStation(overrides: Partial<RiverStation>): RiverStation {
  return {
    id: 's1',
    name: 'P.A. Manggarai',
    source: 'dsda',
    sourceLabel: 'DSDA DKI Jakarta',
    mergedSources: ['dsda'],
    lat: -6.2,
    lng: 106.8,
    value: 540,
    unit: 'cm',
    status: 'normal',
    statusLabel: 'Normal',
    online: true,
    thresholds: { siaga1: 950, siaga2: 850, siaga3: 750 },
    watershed: 'DAS Ciliwung',
    region: 'Jakarta Selatan',
    debit: null,
    trend: 'const',
    delta1h: 0,
    affectedAreas: null,
    readingAt: '2026-12-29T09:00:00Z',
    history: [],
    ...overrides
  }
}

describe('riverFormat utilities', () => {
  it('formats numbers, water values, and WIB times safely', () => {
    expect(formatNumberId(null)).toBe('—')
    expect(formatNumberId(Number.NaN)).toBe('—')
    expect(formatNumberId(203.7)).toBe('203,7')

    expect(formatWaterValue(null, 'cm')).toBe('—')
    expect(formatWaterValue(63.3, 'mdpl')).toBe('63,3 mdpl')
    expect(formatWaterValueFixed1(null, 'cm')).toBe('—')
    expect(formatWaterValueFixed1(69, 'cm')).toBe('69,0 cm')
    expect(formatWaterValueFixed1(203.74, 'cm')).toBe('203,7 cm')

    expect(formatTimeWib(null)).toBe('—')
    expect(formatTimeWib('invalid-date')).toBe('—')
    expect(formatTimeWib('2026-12-29T09:00:00Z')).toContain('WIB')

    expect(formatDateTimeWib(undefined)).toBe('—')
    expect(formatDateTimeWib('invalid')).toBe('—')
    expect(formatDateTimeWib('2026-12-29T09:00:00Z')).toContain('WIB')
  })

  it('maps status colors and fill ratios cleanly', () => {
    expect(getStatusHexColor('siaga1')).toBe('#ef4444')
    expect(getStatusHexColor('siaga2')).toBe('#f97316')
    expect(getStatusHexColor('siaga3')).toBe('#fbbf24')
    expect(getStatusHexColor('offline')).toBe('#64748b')
    expect(getStatusHexColor('normal')).toBe('#38bdf8')

    expect(getFillRatio({ online: false, value: null, thresholds: { siaga1: 100, siaga2: null, siaga3: null }, unit: 'cm' })).toBe(0.15)
    expect(getFillRatio({ online: true, value: 50, thresholds: { siaga1: 100, siaga2: null, siaga3: null }, unit: 'cm' })).toBe(0.5)
    expect(getFillRatio({ online: true, value: 63, thresholds: { siaga1: null, siaga2: null, siaga3: null }, unit: 'mdpl' })).toBe(0.45)
    expect(getFillRatio({ online: true, value: 63, thresholds: { siaga1: null, siaga2: null, siaga3: null }, unit: 'cm' })).toBe(0.35)
  })

  it('computes sparkline SVG geometry with Siaga zone bands and fallback ticks', () => {
    expect(computeSparklineGeometry([], { siaga1: null, siaga2: null, siaga3: null })).toBeNull()

    // Single point with thresholds still renders Siaga zone bands
    const single = computeSparklineGeometry(
      [['2026-12-29T08:00:00Z', 69]],
      { siaga1: 183, siaga2: 143, siaga3: 113 }
    )
    expect(single).not.toBeNull()
    expect(single?.zones.map(z => z.id)).toEqual(['siaga1', 'siaga2', 'siaga3', 'normal'])
    expect(single?.yTicks.length).toBeGreaterThanOrEqual(3)

    // Negative TMA (e.g. Pluit) with partial thresholds
    const pluit = computeSparklineGeometry(
      [
        ['2026-12-29T08:00:00Z', -160],
        ['2026-12-29T09:00:00Z', -150]
      ],
      { siaga1: 45, siaga2: null, siaga3: -50 }
    )
    expect(pluit?.zones.map(z => z.id)).toEqual(['siaga1', 'siaga3', 'normal'])

    // Multiple points without thresholds uses 4 evenly spaced ticks & no zones
    const noThresh = computeSparklineGeometry(
      [
        ['2026-12-29T08:00:00Z', 63.1],
        ['2026-12-29T09:00:00Z', 63.5]
      ],
      { siaga1: null, siaga2: null, siaga3: null }
    )
    expect(noThresh?.zones).toEqual([])
    expect(noThresh?.yTicks).toHaveLength(4)
  })
})

describe('riverFilter utility', () => {
  const stations = [
    makeStation({ id: '1', name: 'Kamal Muara', status: 'siaga2', mergedSources: ['dsda'] }),
    makeStation({ id: '2', name: 'Pasar Ikan', status: 'siaga3', mergedSources: ['dsda', 'ewscilicis'] }),
    makeStation({ id: '3', name: 'Cileungsi', status: 'normal', source: 'bbws', mergedSources: ['bbws'], watershed: 'DAS Bekasi' }),
    makeStation({ id: '4', name: 'Cibongas', status: 'offline', online: false, source: 'bbws', mergedSources: ['bbws'] })
  ]

  it('filters by source, status, and search query', () => {
    expect(filterStations(stations, { search: '', source: 'all', status: 'all' })).toHaveLength(4)
    expect(filterStations(stations, { search: '', source: 'ewscilicis', status: 'all' }).map(s => s.id)).toEqual(['2'])
    expect(filterStations(stations, { search: '', source: 'all', status: 'alert' }).map(s => s.id)).toEqual(['1', '2'])
    expect(filterStations(stations, { search: '', source: 'all', status: 'siaga12' }).map(s => s.id)).toEqual(['1'])
    expect(filterStations(stations, { search: '', source: 'all', status: 'siaga3' }).map(s => s.id)).toEqual(['2'])
    expect(filterStations(stations, { search: '', source: 'all', status: 'online' }).map(s => s.id)).toEqual(['1', '2', '3'])
    expect(filterStations(stations, { search: 'bekasi', source: 'all', status: 'all' }).map(s => s.id)).toEqual(['3'])
  })
})
