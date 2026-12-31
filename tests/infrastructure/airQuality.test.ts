import { describe, expect, it, vi } from 'vitest'
import { AirQualityMonitorService } from '../../server/application/airQualityMonitor.service'
import type { HttpClientPort } from '../../server/domain/ports'
import { WaqiAirQualityAdapter } from '../../server/infrastructure/sources/waqi.adapter'

describe('WaqiAirQualityAdapter & AirQualityMonitorService', () => {
  it('returns disabled response when WAQI token is empty', async () => {
    const http: HttpClientPort = { getText: vi.fn(), getJson: vi.fn() }
    const adapter = new WaqiAirQualityAdapter(http, '   ')
    expect(adapter.isEnabled()).toBe(false)
    expect(await adapter.fetchStations()).toEqual([])

    const service = new AirQualityMonitorService(adapter, { now: () => 1_700_000_000_000 })
    const snap = await service.getSnapshot()
    expect(snap.enabled).toBe(false)
    expect(snap.stations).toEqual([])
    expect(http.getJson).not.toHaveBeenCalled()
  })

  it('fetches WAQI stations, summarizes AQI, caches within TTL, deduplicates in-flight, and falls back on error', async () => {
    const getJson = vi.fn().mockResolvedValueOnce({
      status: 'ok',
      data: [
        {
          uid: 1,
          lat: -6.21,
          lon: 106.8,
          aqi: '40',
          station: { name: 'Jakarta GBK', time: '2026-12-31T13:00:00Z' }
        },
        {
          uid: 2,
          lat: -6.23,
          lon: 106.99,
          aqi: '120',
          station: { name: 'Bekasi Kayuringin', time: '2026-12-31T13:00:00Z' }
        },
        {
          uid: 3,
          lat: -6.24,
          lon: 106.87,
          aqi: '-',
          station: { name: 'Offline Station' }
        }
      ]
    })

    const http: HttpClientPort = { getText: vi.fn(), getJson }
    let clock = 1_000_000
    const adapter = new WaqiAirQualityAdapter(http, 'test-token')
    const service = new AirQualityMonitorService(adapter, {
      minRefreshIntervalMs: 300_000,
      now: () => clock
    })

    const [first, concurrent] = await Promise.all([service.getSnapshot(), service.refresh()])
    expect(first.enabled).toBe(true)
    expect(first.summary).toEqual({
      total: 3,
      averageAqi: 80,
      unhealthyCount: 1,
      worstAqi: 120
    })
    expect(concurrent).toBe(first)
    expect(getJson).toHaveBeenCalledTimes(1)

    // Within TTL -> cached for both getSnapshot() and refresh(false)
    clock += 60_000
    expect(await service.getSnapshot()).toBe(first)
    expect(await service.refresh(false)).toBe(first)
    expect(getJson).toHaveBeenCalledTimes(1)

    // After TTL with upstream error -> stale snapshot
    clock += 300_000
    getJson.mockRejectedValueOnce(new Error('WAQI 503'))
    expect(await service.getSnapshot()).toBe(first)
    expect(getJson).toHaveBeenCalledTimes(2)

    // After TTL with all-offline stations -> null average/worst
    clock += 300_000
    getJson.mockResolvedValueOnce({ status: 'ok', data: [] })
    const allOffline = await service.refresh(true)
    expect(allOffline.summary).toEqual({
      total: 0,
      averageAqi: null,
      unhealthyCount: 0,
      worstAqi: null
    })
  })

  it('returns empty enabled snapshot when initial fetch fails', async () => {
    const http: HttpClientPort = {
      getText: vi.fn(),
      getJson: vi.fn().mockRejectedValue(new Error('network error'))
    }
    const service = new AirQualityMonitorService(new WaqiAirQualityAdapter(http, 'test-token'), {
      now: () => 1_700_000_000_000
    })

    const empty = await service.refresh(true)
    expect(empty.enabled).toBe(true)
    expect(empty.summary).toEqual({
      total: 0,
      averageAqi: null,
      unhealthyCount: 0,
      worstAqi: null
    })
  })
})
