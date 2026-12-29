import { describe, expect, it } from 'vitest'
import {
  deduplicateStations,
  normalizeNameTokens,
  sharesCoreName
} from '../../server/domain/deduplicator'
import type { RiverStation } from '../../shared/types/river'

function makeStation(overrides: Partial<RiverStation>): RiverStation {
  return {
    id: 'dsda-1',
    name: 'Bendung Katulampa 2',
    source: 'dsda',
    sourceLabel: 'DSDA DKI Jakarta',
    mergedSources: ['dsda'],
    lat: -6.633167,
    lng: 106.836806,
    value: 21,
    unit: 'cm',
    status: 'normal',
    statusLabel: 'Normal',
    online: true,
    thresholds: { siaga1: null, siaga2: null, siaga3: null },
    watershed: null,
    region: 'Bogor',
    debit: null,
    trend: 'unknown',
    delta1h: null,
    affectedAreas: null,
    readingAt: '2026-12-29T08:00:00Z',
    history: [],
    ...overrides
  }
}

describe('deduplicator domain logic', () => {
  it('tokenizes names and matches shared core tokens', () => {
    expect(normalizeNameTokens('P.A. Manggarai 2')).toEqual(new Set(['manggarai']))
    expect(sharesCoreName('Bendung Katulampa 2', 'PDA Bendung Katulampa')).toBe(true)
    expect(sharesCoreName('P.A. Manggarai', 'P.S. Pesanggrahan')).toBe(false)
    expect(sharesCoreName('1 2', 'P.A.')).toBe(false)
  })

  it('deduplicates close stations across sources and merges metadata', () => {
    const dsda = makeStation({ id: 'dsda-116', source: 'dsda', mergedSources: ['dsda'] })
    const ews = makeStation({
      id: 'ews-katulampa',
      name: 'PDA Bendung Katulampa',
      source: 'ewscilicis',
      mergedSources: ['ewscilicis'],
      lat: -6.6332,
      lng: 106.83685,
      watershed: 'DAS Ciliwung',
      debit: 12.5,
      trend: 'up',
      delta1h: 4.5,
      thresholds: { siaga1: 200, siaga2: 150, siaga3: 80 }
    })

    const result = deduplicateStations([ews, dsda])
    expect(result).toHaveLength(1)
    expect(result[0].id).toBe('dsda-116')
    expect(result[0].mergedSources).toEqual(['dsda', 'ewscilicis'])
    expect(result[0].watershed).toBe('DAS Ciliwung')
    expect(result[0].debit).toBe(12.5)
    expect(result[0].trend).toBe('up')
    expect(result[0].delta1h).toBe(4.5)
    expect(result[0].thresholds.siaga1).toBe(200)
  })

  it('merges stations within 250m when core name matches, keeps distinct sources/units', () => {
    const dsda = makeStation({ id: 'dsda-1', lat: -6.2, lng: 106.8, name: 'P.A. Karet 1' })
    const ewsMatch = makeStation({
      id: 'ews-1',
      source: 'ewscilicis',
      mergedSources: ['ewscilicis'],
      lat: -6.2015, // ~166m away
      lng: 106.8,
      name: 'PDA Karet'
    })
    const mdplDifferentUnit = makeStation({
      id: 'bbws-1',
      source: 'bbws',
      mergedSources: ['bbws'],
      lat: -6.2,
      lng: 106.8,
      unit: 'mdpl',
      name: 'Karet Elevasi'
    })
    const offlineLowPriority = makeStation({
      id: 'bbws-off',
      source: 'bbws',
      mergedSources: ['bbws'],
      lat: -6.4,
      lng: 106.9,
      online: false,
      name: 'Cibongas'
    })
    const sameSourceClose = makeStation({
      id: 'dsda-2',
      source: 'dsda',
      mergedSources: ['dsda'],
      lat: -6.20001,
      lng: 106.8,
      name: 'P.A. Karet 2'
    })

    const result = deduplicateStations([offlineLowPriority, ewsMatch, dsda, mdplDifferentUnit, sameSourceClose])
    expect(result).toHaveLength(4)
    expect(result[result.length - 1].online).toBe(false)
  })
})
