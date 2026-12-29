import { describe, expect, it } from 'vitest'
import { buildTimeline, updateHistoryAndTrend, type HistoryMap } from '../../server/domain/timeline'
import type { RiverStation } from '../../shared/types/river'

function makeStation(overrides: Partial<RiverStation>): RiverStation {
  return {
    id: 'st-1',
    name: 'Pos Uji',
    source: 'dsda',
    sourceLabel: 'DSDA DKI Jakarta',
    mergedSources: ['dsda'],
    lat: -6.2,
    lng: 106.8,
    value: 100,
    unit: 'cm',
    status: 'normal',
    statusLabel: 'Normal',
    online: true,
    thresholds: { siaga1: 300, siaga2: 200, siaga3: 150 },
    watershed: null,
    region: null,
    debit: null,
    trend: 'unknown',
    delta1h: null,
    affectedAreas: null,
    readingAt: '2026-12-29T09:00:00Z',
    history: [],
    ...overrides
  }
}

describe('timeline & history domain logic', () => {
  it('appends history, trims older than 24h, and computes 1h delta & trend', () => {
    const nowMs = Date.parse('2026-12-29T09:00:00Z')
    const history: HistoryMap = {
      'st-up': [
        ['2026-12-28T07:00:00Z', 50], // >24h old -> trimmed
        ['2026-12-29T07:55:00Z', 100],
        ['2026-12-29T08:40:00Z', 108]
      ],
      'st-down': [['2026-12-29T07:50:00Z', 120]],
      'st-const': [['2026-12-29T07:50:00Z', 100]]
    }

    const sUp = makeStation({ id: 'st-up', value: 115, readingAt: '2026-12-29T09:00:00Z' })
    const sDown = makeStation({ id: 'st-down', value: 110, readingAt: '2026-12-29T09:00:00Z' })
    const sConst = makeStation({ id: 'st-const', value: 100.3, readingAt: '2026-12-29T09:00:00Z' })
    const sOffline = makeStation({ id: 'st-off', value: null, online: false })

    updateHistoryAndTrend([sUp, sDown, sConst, sOffline], history, nowMs)

    expect(history['st-up']).toHaveLength(3) // old point dropped, new point added
    expect(sUp.delta1h).toBe(15)
    expect(sUp.trend).toBe('up')
    expect(sDown.delta1h).toBe(-10)
    expect(sDown.trend).toBe('down')
    expect(sConst.delta1h).toBe(0.3)
    expect(sConst.trend).toBe('const')
    expect(history['st-off']).toBeUndefined()
  })

  it('builds sorted timeline prioritizing alerts over rapid normal changes', () => {
    const nowIso = '2026-12-29T09:00:00Z'
    const stations: RiverStation[] = [
      makeStation({ id: 'a', name: 'Normal Turun', value: 90, delta1h: -12, readingAt: '2026-12-29T08:50:00Z' }),
      makeStation({ id: 'b', name: 'Normal Naik', value: 110, delta1h: 8, readingAt: '2026-12-29T08:55:00Z' }),
      makeStation({
        id: 'c',
        name: 'Pos Siaga 3',
        value: 180,
        status: 'siaga3',
        statusLabel: 'Siaga 3',
        delta1h: 5
      }),
      makeStation({
        id: 'd',
        name: 'Pos Siaga 1',
        value: 320,
        status: 'siaga1',
        statusLabel: 'Siaga 1',
        delta1h: -2
      }),
      makeStation({
        id: 'e',
        name: 'Pos Siaga 2 Stabil',
        value: 220,
        status: 'siaga2',
        statusLabel: 'Siaga 2',
        delta1h: 0
      }),
      makeStation({ id: 'f', name: 'Offline', value: null, online: false, status: 'offline' })
    ]

    const events = buildTimeline(stations, nowIso)
    expect(events.map(e => e.stationId)).toEqual(['d', 'e', 'c', 'b', 'a'])
    expect(events[0].message).toContain('Turun 2 cm')
    expect(events[1].message).toBe('Siaga 2')
    expect(events[2].message).toContain('Naik 5 cm')
    expect(events[3].kind).toBe('change')
    expect(events[4].message).toContain('Turun 12 cm')
  })
})
