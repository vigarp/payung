import { describe, expect, it, vi } from 'vitest'
import { PumpMonitorService } from '../../server/application/pumpMonitor.service'
import type { HttpClientPort, PumpSourcePort } from '../../server/domain/ports'
import { JakartaPumpAdapter, normalizePumpGeoJson } from '../../server/infrastructure/sources/pumps.adapter'

describe('Jakarta flood pumps adapter & service', () => {
  it('normalizes GeoJSON pump features, filters out-of-bounds, and sorts active pumps first', async () => {
    expect(normalizePumpGeoJson(null)).toEqual([])

    const payload = {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          properties: {
            id: 100,
            jumlah_pompa_operasi: 0,
            jumlah_pompa_idle: 8,
            tanggal: '2026-12-29',
            jam: '08:00:00',
            cuaca: { nama: 'Terang' },
            pompa_air: {
              id: 1,
              nama: 'Waduk Tomang Barat',
              alamat: 'Jl Tanjung Duren Utara XI',
              kewenangan: 'SUDIN SDA JAKARTA BARAT',
              total_pompa: 8,
              total_genset: 1
            }
          },
          geometry: { type: 'Point', coordinates: ['106.78001000', '-6.16709900'] }
        },
        {
          type: 'Feature',
          properties: {
            id: 101,
            jumlah_pompa_operasi: 2,
            jumlah_pompa_idle: 3,
            tanggal: '2026-12-29',
            jam: '16:00:00',
            cuaca: { nama: 'Hujan' },
            pompa_air: {
              id: 23,
              nama: 'Kampung Apung',
              alamat: 'Jl. Kapuk Poglar',
              kewenangan: 'SUDIN SDA JAKARTA BARAT',
              total_pompa: 5,
              total_genset: 1
            }
          },
          geometry: { type: 'Point', coordinates: ['106.77372300', '-6.14680200'] }
        },
        {
          type: 'Feature',
          properties: {
            id: 103,
            jumlah_pompa_operasi: 4,
            jumlah_pompa_idle: 1,
            pompa_air: { nama: 'Pompa Pluit' }
          },
          geometry: { type: 'Point', coordinates: ['106.797', '-6.109'] }
        },
        {
          type: 'Feature',
          properties: {
            jumlah_pompa_operasi: null,
            jumlah_pompa_idle: -1
          },
          geometry: { type: 'Point', coordinates: ['106.81', '-6.15'] }
        },
        {
          type: 'Feature',
          properties: { id: 102, jumlah_pompa_operasi: 1 },
          geometry: { type: 'Point', coordinates: ['112.75', '-7.25'] } // Surabaya -> excluded
        },
        {
          type: 'Feature',
          properties: {},
          geometry: null
        }
      ]
    }

    const pumps = normalizePumpGeoJson(payload)
    expect(pumps).toHaveLength(4)
    expect(pumps[0]).toMatchObject({
      id: 'pump-103',
      name: 'Pompa Pluit',
      activePumps: 4,
      updatedAt: null
    })
    expect(pumps[1]).toMatchObject({
      id: 'pump-23',
      name: 'Kampung Apung',
      isActive: true,
      activePumps: 2,
      totalPumps: 5,
      updatedAt: '2026-12-29T16:00:00+07:00'
    })
    expect(pumps[2]).toMatchObject({
      name: 'Rumah Pompa',
      isActive: false,
      activePumps: 0
    })

    const http: HttpClientPort = {
      getText: vi.fn(),
      getJson: vi.fn().mockResolvedValue(payload)
    }
    const adapter = new JakartaPumpAdapter(http)
    expect(await adapter.fetchPumps()).toHaveLength(4)
  })

  it('caches, rate-limits, and gracefully falls back in PumpMonitorService', async () => {
    let clock = 10_000
    let fail = false

    const source: PumpSourcePort = {
      fetchPumps: vi.fn(async () => {
        if (fail) throw new Error('upstream down')
        return [
          {
            id: 'pump-23',
            name: 'Kampung Apung',
            address: null,
            authority: null,
            lat: -6.146,
            lng: 106.773,
            activePumps: 2,
            idlePumps: 3,
            totalPumps: 5,
            totalGenset: 1,
            weather: null,
            isActive: true,
            updatedAt: null
          }
        ]
      })
    }

    const svc = new PumpMonitorService(source, { minRefreshIntervalMs: 60_000, now: () => clock })
    const snap1 = await svc.getSnapshot()
    expect(snap1.summary).toEqual({
      total: 1,
      activeStations: 1,
      standbyStations: 0,
      activeUnits: 2,
      totalUnits: 5
    })

    // Rate-limited
    clock += 10_000
    expect(await svc.refresh(false)).toBe(snap1)
    expect(source.fetchPumps).toHaveBeenCalledTimes(1)

    // Failure preserves cached snapshot
    clock += 120_000
    fail = true
    expect(await svc.refresh(false)).toBe(snap1)

    // Cold-start failure returns empty summary
    const coldSvc = new PumpMonitorService(source, { now: () => clock })
    const emptySnap = await coldSvc.getSnapshot()
    expect(emptySnap.pumps).toEqual([])
  })
})
