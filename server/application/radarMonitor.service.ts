import type { RadarResponse } from '../../shared/types/river'
import type { RadarSourcePort } from '../domain/ports'

const MIN_REFRESH_INTERVAL_MS = 5 * 60_000

export class RadarMonitorService {
  private snapshot: RadarResponse | null = null
  private lastRefreshStartedAt = 0
  private inFlight: Promise<RadarResponse> | null = null
  private readonly minRefreshIntervalMs: number
  private readonly now: () => number

  constructor(
    private readonly source: RadarSourcePort,
    options: { minRefreshIntervalMs?: number; now?: () => number } = {}
  ) {
    this.minRefreshIntervalMs = options.minRefreshIntervalMs ?? MIN_REFRESH_INTERVAL_MS
    this.now = options.now ?? Date.now
  }

  async refresh(force = false): Promise<RadarResponse> {
    if (this.inFlight) return this.inFlight

    const currentMs = this.now()
    if (!force && this.snapshot && currentMs - this.lastRefreshStartedAt < this.minRefreshIntervalMs) {
      return this.snapshot
    }

    this.lastRefreshStartedAt = currentMs

    this.inFlight = (async () => {
      try {
        const { host, frames } = await this.source.fetchRadar()
        const next: RadarResponse = {
          updatedAt: new Date(this.now()).toISOString(),
          host,
          frames
        }
        this.snapshot = next
        return next
      } catch {
        if (this.snapshot) return this.snapshot
        return {
          updatedAt: new Date(this.now()).toISOString(),
          host: '',
          frames: []
        }
      } finally {
        this.inFlight = null
      }
    })()

    return this.inFlight
  }

  async getSnapshot(): Promise<RadarResponse> {
    if (this.snapshot && this.now() - this.lastRefreshStartedAt < this.minRefreshIntervalMs) {
      return this.snapshot
    }
    return this.refresh(false)
  }
}
