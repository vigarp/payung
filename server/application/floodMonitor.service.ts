import type { FloodsResponse } from '../../shared/types/river'
import type { FloodSourcePort } from '../domain/ports'

const MIN_REFRESH_INTERVAL_MS = 60_000

export class FloodMonitorService {
  private snapshot: FloodsResponse | null = null
  private lastRefreshStartedAt = 0
  private inFlight: Promise<FloodsResponse> | null = null
  private readonly minRefreshIntervalMs: number
  private readonly now: () => number

  constructor(
    private readonly source: FloodSourcePort,
    options: { minRefreshIntervalMs?: number; now?: () => number } = {}
  ) {
    this.minRefreshIntervalMs = options.minRefreshIntervalMs ?? MIN_REFRESH_INTERVAL_MS
    this.now = options.now ?? (() => Date.now())
  }

  async refresh(force = false): Promise<FloodsResponse> {
    if (this.inFlight) return this.inFlight

    const currentMs = this.now()
    if (!force && this.snapshot && currentMs - this.lastRefreshStartedAt < this.minRefreshIntervalMs) {
      return this.snapshot
    }

    this.lastRefreshStartedAt = currentMs

    this.inFlight = (async () => {
      try {
        const areas = await this.source.fetchFloodAreas()
        const next: FloodsResponse = {
          updatedAt: new Date(this.now()).toISOString(),
          activeCount: areas.length,
          areas
        }
        this.snapshot = next
        return next
      } catch {
        if (this.snapshot) return this.snapshot
        return {
          updatedAt: new Date(this.now()).toISOString(),
          activeCount: 0,
          areas: []
        }
      }
    })().finally(() => {
      this.inFlight = null
    })

    return this.inFlight
  }

  async getSnapshot(): Promise<FloodsResponse> {
    if (this.snapshot) return this.snapshot
    return this.refresh(true)
  }
}
