import type { NowcastResponse } from '../../shared/types/river'
import { formatNowcastTelegramMessage } from '../domain/nowcast'
import type { AlertNotifierPort, NowcastSourcePort } from '../domain/ports'

const MIN_REFRESH_INTERVAL_MS = 60_000

export interface NowcastMonitorOptions {
  minRefreshIntervalMs?: number
  publicUrl?: string
  notifier?: AlertNotifierPort
  now?: () => number
}

export class NowcastMonitorService {
  private snapshot: NowcastResponse | null = null
  private lastRefreshStartedAt = 0
  private inFlight: Promise<NowcastResponse> | null = null
  private readonly notifiedIds = new Set<string>()
  private baselineSeeded = false

  private readonly minRefreshIntervalMs: number
  private readonly publicUrl: string
  private readonly notifier: AlertNotifierPort | undefined
  private readonly now: () => number

  constructor(
    private readonly source: NowcastSourcePort,
    options: NowcastMonitorOptions = {}
  ) {
    this.minRefreshIntervalMs = options.minRefreshIntervalMs ?? MIN_REFRESH_INTERVAL_MS
    this.publicUrl = options.publicUrl ?? 'https://payung.vigarp.web.id'
    this.notifier = options.notifier
    this.now = options.now ?? (() => Date.now())
  }

  async refresh(force = false): Promise<NowcastResponse> {
    if (this.inFlight) return this.inFlight

    const currentMs = this.now()
    if (!force && this.snapshot && currentMs - this.lastRefreshStartedAt < this.minRefreshIntervalMs) {
      return this.snapshot
    }

    this.lastRefreshStartedAt = currentMs

    this.inFlight = (async () => {
      try {
        const alerts = await this.source.fetchAlerts()
        const next: NowcastResponse = {
          updatedAt: new Date(this.now()).toISOString(),
          activeCount: alerts.length,
          alerts
        }

        if (!this.baselineSeeded) {
          // Cold boot: record currently active alert IDs without spamming Telegram on restart
          this.baselineSeeded = true
          for (const alert of alerts) {
            this.notifiedIds.add(alert.id)
          }
        } else if (this.notifier?.isEnabled()) {
          const freshAlerts = alerts.filter(a => !this.notifiedIds.has(a.id))
          if (freshAlerts.length > 0) {
            for (const a of freshAlerts) {
              this.notifiedIds.add(a.id)
            }
            const message = formatNowcastTelegramMessage(freshAlerts, this.publicUrl)
            await this.notifier.sendMessage(message).catch(err => {
              console.warn(
                '[payung] telegram nowcast notify failed:',
                err instanceof Error ? err.message : err
              )
            })
          }
        }

        // Prevent unbounded Set growth over months of uptime
        if (this.notifiedIds.size > 200) {
          const activeSet = new Set(alerts.map(a => a.id))
          for (const id of this.notifiedIds) {
            if (!activeSet.has(id)) this.notifiedIds.delete(id)
          }
        }

        this.snapshot = next
        return next
      } catch {
        if (this.snapshot) return this.snapshot
        return {
          updatedAt: new Date(this.now()).toISOString(),
          activeCount: 0,
          alerts: []
        }
      }
    })().finally(() => {
      this.inFlight = null
    })

    return this.inFlight
  }

  async getSnapshot(): Promise<NowcastResponse> {
    if (this.snapshot) return this.snapshot
    return this.refresh(true)
  }
}
