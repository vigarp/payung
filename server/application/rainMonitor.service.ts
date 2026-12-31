import type { RainResponse } from '../../shared/types/river'
import type { RainSourcePort } from '../domain/ports'

const MIN_REFRESH_INTERVAL_MS = 60_000

export class RainMonitorService {
  private snapshot: RainResponse | null = null
  private lastRefreshStartedAt = 0
  private inFlight: Promise<RainResponse> | null = null
  private readonly minRefreshIntervalMs: number
  private readonly now: () => number

  constructor(
    private readonly source: RainSourcePort,
    options: { minRefreshIntervalMs?: number; now?: () => number } = {}
  ) {
    this.minRefreshIntervalMs = options.minRefreshIntervalMs ?? MIN_REFRESH_INTERVAL_MS
    this.now = options.now ?? (() => Date.now())
  }

  async refresh(force = false): Promise<RainResponse> {
    if (this.inFlight) return this.inFlight

    const currentMs = this.now()
    if (!force && this.snapshot && currentMs - this.lastRefreshStartedAt < this.minRefreshIntervalMs) {
      return this.snapshot
    }

    this.lastRefreshStartedAt = currentMs

    this.inFlight = (async () => {
      try {
        const stations = await this.source.fetchRainStations()
        const online = stations.filter(s => s.online).length
        const raining = stations.filter(s => s.intensity !== 'dry').length
        const heavy = stations.filter(s => s.intensity === 'heavy' || s.intensity === 'extreme').length

        const next: RainResponse = {
          updatedAt: new Date(this.now()).toISOString(),
          summary: { total: stations.length, online, raining, heavy },
          stations
        }
        this.snapshot = next
        return next
      } catch {
        if (this.snapshot) return this.snapshot
        return {
          updatedAt: new Date(this.now()).toISOString(),
          summary: { total: 0, online: 0, raining: 0, heavy: 0 },
          stations: []
        }
      }
    })().finally(() => {
      this.inFlight = null
    })

    return this.inFlight
  }

  async getSnapshot(): Promise<RainResponse> {
    if (this.snapshot) return this.snapshot
    return this.refresh(true)
  }
}
