import { describe, expect, it, vi } from 'vitest'
import { RadarMonitorService } from '../../server/application/radarMonitor.service'
import type { HttpClientPort } from '../../server/domain/ports'
import { RainViewerRadarAdapter } from '../../server/infrastructure/sources/rainviewer.adapter'

describe('RainViewerRadarAdapter & RadarMonitorService', () => {
  it('fetches frames from RainViewer API, caches within TTL, deduplicates in-flight, and falls back on error', async () => {
    const getJson = vi.fn().mockResolvedValueOnce({
      host: 'https://tilecache.rainviewer.com',
      radar: {
        past: [
          { time: 1700000000, path: '/v2/radar/abcd1234' },
          { time: 1700000600, path: '/v2/radar/efgh5678' }
        ]
      }
    })

    const http: HttpClientPort = {
      getText: vi.fn(),
      getJson
    }

    let clock = 1_000_000
    const adapter = new RainViewerRadarAdapter(http)
    const service = new RadarMonitorService(adapter, {
      minRefreshIntervalMs: 300_000,
      now: () => clock
    })

    // Cold start + concurrent getSnapshot
    const [first, concurrent] = await Promise.all([service.getSnapshot(), service.refresh()])
    expect(first.frames).toHaveLength(2)
    expect(concurrent.frames).toHaveLength(2)
    expect(getJson).toHaveBeenCalledTimes(1)

    // Within TTL -> cached
    clock += 60_000
    const cached = await service.getSnapshot()
    expect(cached).toBe(first)
    expect(getJson).toHaveBeenCalledTimes(1)

    // After TTL with upstream failure -> falls back to last good snapshot
    clock += 300_000
    getJson.mockRejectedValueOnce(new Error('RainViewer 503'))
    const stale = await service.getSnapshot()
    expect(stale).toBe(first)
    expect(getJson).toHaveBeenCalledTimes(2)
  })

  it('returns empty snapshot when initial fetch fails', async () => {
    const http: HttpClientPort = {
      getText: vi.fn(),
      getJson: vi.fn().mockRejectedValue(new Error('network error'))
    }
    const service = new RadarMonitorService(new RainViewerRadarAdapter(http), {
      now: () => 1_700_000_000_000
    })

    const empty = await service.refresh(true)
    expect(empty.host).toBe('')
    expect(empty.frames).toEqual([])
  })
})
