import { describe, expect, it, vi } from 'vitest'
import { getAppContainer } from '../../server/application/container'
import { GeoLayerService } from '../../server/application/geoLayer.service'
import { RiverMonitorService } from '../../server/application/riverMonitor.service'
import type {
  GeoJsonCachePort,
  GeoJsonSourcePort,
  HistoryRepositoryPort,
  RiverSourcePort
} from '../../server/domain/ports'
import type { RiverStation } from '../../shared/types/river'

function makeStation(overrides: Partial<RiverStation>): RiverStation {
  return {
    id: 'dsda-1',
    name: 'Bendung Katulampa',
    source: 'dsda',
    sourceLabel: 'DSDA DKI Jakarta',
    mergedSources: ['dsda'],
    lat: -6.633,
    lng: 106.836,
    value: 50,
    unit: 'cm',
    status: 'normal',
    statusLabel: 'Normal',
    online: true,
    thresholds: { siaga1: 200, siaga2: 150, siaga3: 80 },
    watershed: 'DAS Ciliwung',
    region: 'Bogor',
    debit: null,
    trend: 'const',
    delta1h: 0,
    affectedAreas: null,
    readingAt: '2026-12-29T09:00:00Z',
    history: [],
    ...overrides
  }
}

describe('RiverMonitorService application use-case', () => {
  it('orchestrates sources, deduplicates, computes summary, rate-limits, and preserves snapshot on total failure', async () => {
    let clock = Date.parse('2026-12-29T09:00:00Z')
    let shouldFail = false

    const sourceA: RiverSourcePort = {
      id: 'dsda',
      label: 'DSDA DKI Jakarta',
      fetchStations: vi.fn(async () => {
        if (shouldFail) throw new Error('DSDA timeout')
        return [
          makeStation({ id: 'dsda-1', name: 'Katulampa', status: 'siaga2', statusLabel: 'Siaga 2', value: 160 }),
          makeStation({ id: 'dsda-2', name: 'Depok', status: 'normal', value: 70 })
        ]
      })
    }
    const sourceB: RiverSourcePort = {
      id: 'ewscilicis',
      label: 'EWS PU',
      fetchStations: vi.fn(async () => {
        if (shouldFail) throw new Error('EWS down')
        return [
          makeStation({
            id: 'ews-3',
            name: 'Manggarai',
            source: 'ewscilicis',
            mergedSources: ['ewscilicis'],
            lat: -6.207,
            lng: 106.848,
            status: 'siaga3',
            statusLabel: 'Siaga 3',
            value: 760
          })
        ]
      })
    }

    const historyRepo: HistoryRepositoryPort = {
      load: vi.fn(async () => ({})),
      save: vi.fn(async () => undefined)
    }

    const service = new RiverMonitorService([sourceA, sourceB], historyRepo, {
      minRefreshIntervalMs: 60_000,
      now: () => clock
    })

    const snap1 = await service.getSnapshot()
    expect(snap1.summary).toMatchObject({ total: 3, online: 3, siaga2: 1, siaga3: 1, normal: 1, alertTotal: 2 })
    expect(snap1.stations[0].id).toBe('dsda-1') // Siaga 2 first
    expect(historyRepo.save).toHaveBeenCalledTimes(1)

    // Rate-limited non-forced refresh returns cached snapshot without re-fetching
    clock += 10_000
    const snapCached = await service.refresh(false)
    expect(snapCached).toBe(snap1)
    expect(sourceA.fetchStations).toHaveBeenCalledTimes(1)

    // Lookup by ID
    const detail = await service.getStationById('dsda-1')
    expect(detail?.name).toBe('Katulampa')
    expect(await service.getStationById('nonexistent')).toBeNull()

    // Total upstream failure preserves last known good snapshot while updating source health
    clock += 120_000
    shouldFail = true
    const fallbackSnap = await service.refresh(false)
    expect(fallbackSnap.stations).toHaveLength(3)
    expect(fallbackSnap.sources.every(s => !s.ok)).toBe(true)
  })
})

describe('GeoLayerService application use-case', () => {
  it('uses memory cache, persists to disk, falls back to disk on error, or returns empty collection', async () => {
    let clock = 1000
    const sample = { type: 'FeatureCollection', features: [{ id: 1 }] }
    let failUpstream = false

    const source: GeoJsonSourcePort = {
      fetchLayer: vi.fn(async () => {
        if (failUpstream) throw new Error('network error')
        return sample
      })
    }
    let diskValue: unknown | null = null
    const cache: GeoJsonCachePort = {
      load: vi.fn(async () => diskValue),
      save: vi.fn(async (_k, data) => {
        diskValue = data
      })
    }

    const service = new GeoLayerService(source, cache, { ttlMs: 10_000, now: () => clock })

    // Fresh fetch -> saved to memory & disk
    expect(await service.getLayer('rivers')).toEqual(sample)
    expect(source.fetchLayer).toHaveBeenCalledTimes(1)

    // Within TTL -> served from memory
    clock += 5_000
    expect(await service.getLayer('rivers')).toEqual(sample)
    expect(source.fetchLayer).toHaveBeenCalledTimes(1)

    // After TTL + upstream failure -> falls back to disk
    clock += 20_000
    failUpstream = true
    expect(await service.getLayer('rivers')).toEqual(sample)

    // Missing disk + upstream failure -> empty FeatureCollection
    diskValue = null
    expect(await service.getLayer('watersheds')).toEqual({ type: 'FeatureCollection', features: [] })
  })

  it('wires singleton container cleanly', () => {
    const c1 = getAppContainer()
    const c2 = getAppContainer()
    expect(c1).toBe(c2)
    expect(c1.riverMonitor).toBeDefined()
    expect(c1.geoLayers).toBeDefined()
  })
})
