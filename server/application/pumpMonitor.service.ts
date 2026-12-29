import type { PumpsResponse } from '../../shared/types/river'
import type { PumpSourcePort } from '../domain/ports'

const MIN_REFRESH_INTERVAL_MS = 60_000

export class PumpMonitorService {
  private snapshot: PumpsResponse | null = null
  private lastRefreshStartedAt = 0
  private inFlight: Promise<PumpsResponse> | null = null
  private readonly minRefreshIntervalMs: number
  private readonly now: () => number

  constructor(
    private readonly source: PumpSourcePort,
    options: { minRefreshIntervalMs?: number; now?: () => number } = {}
  ) {
    this.minRefreshIntervalMs = options.minRefreshIntervalMs ?? MIN_REFRESH_INTERVAL_MS
    this.now = options.now ?? (() => Date.now())
  }

  async refresh(force = false): Promise<PumpsResponse> {
    if (this.inFlight) return this.inFlight

    const currentMs = this.now()
    if (!force && this.snapshot && currentMs - this.lastRefreshStartedAt < this.minRefreshIntervalMs) {
      return this.snapshot
    }

    this.lastRefreshStartedAt = currentMs

    this.inFlight = (async () => {
      try {
        const pumps = await this.source.fetchPumps()
        const activeStations = pumps.filter(p => p.isActive).length
        const activeUnits = pumps.reduce((sum, p) => sum + p.activePumps, 0)
        const totalUnits = pumps.reduce((sum, p) => sum + p.totalPumps, 0)

        const next: PumpsResponse = {
          updatedAt: new Date(this.now()).toISOString(),
          summary: {
            total: pumps.length,
            activeStations,
            standbyStations: pumps.length - activeStations,
            activeUnits,
            totalUnits
          },
          pumps
        }
        this.snapshot = next
        return next
      } catch {
        if (this.snapshot) return this.snapshot
        return {
          updatedAt: new Date(this.now()).toISOString(),
          summary: {
            total: 0,
            activeStations: 0,
            standbyStations: 0,
            activeUnits: 0,
            totalUnits: 0
          },
          pumps: []
        }
      }
    })().finally(() => {
      this.inFlight = null
    })

    return this.inFlight
  }

  async getSnapshot(): Promise<PumpsResponse> {
    if (this.snapshot) return this.snapshot
    return this.refresh(true)
  }
}
