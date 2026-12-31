import type { Pjt2Response } from '../../shared/types/river'
import { computeTotalPamDebit } from '../domain/pjt2'
import type { Pjt2SourcePort } from '../domain/ports'

const MIN_REFRESH_INTERVAL_MS = 60_000

export class Pjt2MonitorService {
  private snapshot: Pjt2Response | null = null
  private lastRefreshStartedAt = 0
  private inFlight: Promise<Pjt2Response> | null = null
  private readonly minRefreshIntervalMs: number
  private readonly now: () => number

  constructor(
    private readonly source: Pjt2SourcePort,
    options: { minRefreshIntervalMs?: number; now?: () => number } = {}
  ) {
    this.minRefreshIntervalMs = options.minRefreshIntervalMs ?? MIN_REFRESH_INTERVAL_MS
    this.now = options.now ?? (() => Date.now())
  }

  async refresh(force = false): Promise<Pjt2Response> {
    if (this.inFlight) return this.inFlight

    const currentMs = this.now()
    if (!force && this.snapshot && currentMs - this.lastRefreshStartedAt < this.minRefreshIntervalMs) {
      return this.snapshot
    }

    this.lastRefreshStartedAt = currentMs

    this.inFlight = (async () => {
      try {
        const readings = await this.source.fetchReadings()
        const next: Pjt2Response = {
          updatedAt: new Date(this.now()).toISOString(),
          totalPamDebit: computeTotalPamDebit(readings),
          readings
        }
        this.snapshot = next
        return next
      } catch {
        if (this.snapshot) return this.snapshot
        return {
          updatedAt: new Date(this.now()).toISOString(),
          totalPamDebit: 0,
          readings: []
        }
      }
    })().finally(() => {
      this.inFlight = null
    })

    return this.inFlight
  }

  async getSnapshot(): Promise<Pjt2Response> {
    if (this.snapshot) return this.snapshot
    return this.refresh(true)
  }
}
