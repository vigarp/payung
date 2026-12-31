import type { AirQualityResponse } from '../../shared/types/river'
import type { AirQualitySourcePort } from '../domain/ports'

const MIN_REFRESH_INTERVAL_MS = 5 * 60_000

export class AirQualityMonitorService {
  private snapshot: AirQualityResponse | null = null
  private lastRefreshStartedAt = 0
  private inFlight: Promise<AirQualityResponse> | null = null
  private readonly minRefreshIntervalMs: number
  private readonly now: () => number

  constructor(
    private readonly source: AirQualitySourcePort,
    options: { minRefreshIntervalMs?: number; now?: () => number } = {}
  ) {
    this.minRefreshIntervalMs = options.minRefreshIntervalMs ?? MIN_REFRESH_INTERVAL_MS
    this.now = options.now ?? Date.now
  }

  async refresh(force = false): Promise<AirQualityResponse> {
    if (!this.source.isEnabled()) {
      return {
        updatedAt: new Date(this.now()).toISOString(),
        enabled: false,
        summary: { total: 0, averageAqi: null, unhealthyCount: 0, worstAqi: null },
        stations: []
      }
    }

    if (this.inFlight) return this.inFlight

    const currentMs = this.now()
    if (!force && this.snapshot && currentMs - this.lastRefreshStartedAt < this.minRefreshIntervalMs) {
      return this.snapshot
    }

    this.lastRefreshStartedAt = currentMs

    this.inFlight = (async () => {
      try {
        const stations = await this.source.fetchStations()
        const valid = stations.filter((s): s is typeof s & { aqi: number } => s.aqi !== null)
        const averageAqi =
          valid.length > 0
            ? Math.round(valid.reduce((sum, s) => sum + s.aqi, 0) / valid.length)
            : null
        const worstAqi = valid.length > 0 ? Math.max(...valid.map(s => s.aqi)) : null
        const unhealthyCount = valid.filter(s => s.aqi > 100).length

        const next: AirQualityResponse = {
          updatedAt: new Date(this.now()).toISOString(),
          enabled: true,
          summary: {
            total: stations.length,
            averageAqi,
            unhealthyCount,
            worstAqi
          },
          stations
        }
        this.snapshot = next
        return next
      } catch {
        if (this.snapshot) return this.snapshot
        return {
          updatedAt: new Date(this.now()).toISOString(),
          enabled: true,
          summary: { total: 0, averageAqi: null, unhealthyCount: 0, worstAqi: null },
          stations: []
        }
      } finally {
        this.inFlight = null
      }
    })()

    return this.inFlight
  }

  async getSnapshot(): Promise<AirQualityResponse> {
    if (this.snapshot && this.now() - this.lastRefreshStartedAt < this.minRefreshIntervalMs) {
      return this.snapshot
    }
    return this.refresh(false)
  }
}
