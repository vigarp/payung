import { describe, expect, it, vi } from 'vitest'
import { FloodMonitorService } from '../../server/application/floodMonitor.service'
import { RainMonitorService } from '../../server/application/rainMonitor.service'
import type { FloodSourcePort, HttpClientPort, RainSourcePort } from '../../server/domain/ports'
import { PetaBencanaFloodAdapter } from '../../server/infrastructure/sources/petabencana.adapter'
import { EwsRainAdapter } from '../../server/infrastructure/sources/rain.adapter'

describe('EwsRainAdapter & RainMonitorService', () => {
  it('fetches ARR stations and manages cache/rate-limit/fallback cleanly', async () => {
    const http: HttpClientPort = {
      getText: vi.fn(),
      getJson: vi.fn(async () => ({
        response: [
          {
            id: 'r1',
            name: 'PCH GADOG',
            latitude: -6.65,
            longitude: 106.87,
            rainfall: 15,
            rainfall_last_hour: 12,
            intensity_last_hour: 'Hujan Lebat',
            status: 'online'
          }
        ]
      }))
    }

    const adapter = new EwsRainAdapter(http)
    expect(await adapter.fetchRainStations()).toHaveLength(1)

    let clock = 10_000
    let fail = false
    const source: RainSourcePort = {
      fetchRainStations: vi.fn(async () => {
        if (fail) throw new Error('EWS ARR down')
        return adapter.fetchRainStations()
      })
    }

    const svc = new RainMonitorService(source, { minRefreshIntervalMs: 60_000, now: () => clock })
    const snap1 = await svc.getSnapshot()
    expect(snap1.summary).toEqual({ total: 1, online: 1, raining: 1, heavy: 1 })

    clock += 10_000
    expect(await svc.refresh(false)).toBe(snap1)

    clock += 120_000
    fail = true
    expect(await svc.refresh(false)).toBe(snap1)

    const cold = new RainMonitorService(source, { now: () => clock })
    expect((await cold.getSnapshot()).stations).toEqual([])
  })
})

describe('PetaBencanaFloodAdapter & FloodMonitorService', () => {
  it('merges ID-JK, ID-JB, ID-BT deduplicated and handles errors gracefully', async () => {
    const nowMs = Date.parse('2026-12-31T12:00:00Z')
    const validPayload = {
      result: {
        type: 'Topology',
        arcs: [[[106.85, -6.2], [106.86, -6.2], [106.86, -6.21], [106.85, -6.2]]],
        objects: {
          output: {
            geometries: [
              {
                type: 'Polygon',
                properties: {
                  geom_id: 'dup-1',
                  area_name: 'RT 001',
                  state: 2,
                  last_updated: '2026-12-31T11:00:00Z'
                },
                arcs: [[0]]
              }
            ]
          }
        }
      }
    }

    const http: HttpClientPort = {
      getText: vi.fn(),
      getJson: vi.fn(async (url: string) => {
        if (url.includes('ID-BT')) throw new Error('HTTP 503')
        return validPayload
      })
    }

    const adapter = new PetaBencanaFloodAdapter(http, () => nowMs)
    const areas = await adapter.fetchFloodAreas()
    expect(areas).toHaveLength(1) // deduplicated across ID-JK & ID-JB

    let clock = nowMs
    let fail = false
    const source: FloodSourcePort = {
      fetchFloodAreas: vi.fn(async () => {
        if (fail) throw new Error('PetaBencana down')
        return areas
      })
    }

    const svc = new FloodMonitorService(source, { minRefreshIntervalMs: 60_000, now: () => clock })
    const snap1 = await svc.getSnapshot()
    expect(snap1.activeCount).toBe(1)

    clock += 10_000
    expect(await svc.refresh(false)).toBe(snap1)

    clock += 120_000
    fail = true
    expect(await svc.refresh(false)).toBe(snap1)

    const cold = new FloodMonitorService(source, { now: () => clock })
    expect((await cold.getSnapshot()).areas).toEqual([])
  })
})
