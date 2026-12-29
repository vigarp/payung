import type {
  RiverStation,
  SourceHealth,
  StationsResponse
} from '../../shared/types/river'
import { STATUS_SEVERITY } from '../domain/alertLevel'
import {
  detectAlertTransitions,
  formatTelegramAlertMessage
} from '../domain/alertTransition'
import { deduplicateStations } from '../domain/deduplicator'
import type { AlertNotifierPort, HistoryRepositoryPort, RiverSourcePort } from '../domain/ports'
import { buildTimeline, updateHistoryAndTrend, type HistoryMap } from '../domain/timeline'

const MIN_REFRESH_INTERVAL_MS = 60_000

export interface RiverMonitorOptions {
  minRefreshIntervalMs?: number
  alertCooldownMs?: number
  publicUrl?: string
  notifier?: AlertNotifierPort
  now?: () => number
}

export class RiverMonitorService {
  private snapshot: StationsResponse | null = null
  private history: HistoryMap = {}
  private historyLoaded = false
  private lastRefreshStartedAt = 0
  private inFlight: Promise<StationsResponse> | null = null
  private readonly alertCooldowns = new Map<string, number>()

  private readonly minRefreshIntervalMs: number
  private readonly alertCooldownMs: number | undefined
  private readonly publicUrl: string
  private readonly notifier: AlertNotifierPort | undefined
  private readonly now: () => number

  constructor(
    private readonly sources: readonly RiverSourcePort[],
    private readonly historyRepo: HistoryRepositoryPort,
    options: RiverMonitorOptions = {}
  ) {
    this.minRefreshIntervalMs = options.minRefreshIntervalMs ?? MIN_REFRESH_INTERVAL_MS
    this.alertCooldownMs = options.alertCooldownMs
    this.publicUrl = options.publicUrl ?? 'https://payung.vigarp.web.id'
    this.notifier = options.notifier
    this.now = options.now ?? (() => Date.now())
  }

  private async ensureHistoryLoaded(): Promise<void> {
    if (this.historyLoaded) return
    this.historyLoaded = true
    this.history = await this.historyRepo.load()
  }

  private async fetchSingleSource(
    source: RiverSourcePort
  ): Promise<{ stations: RiverStation[]; health: SourceHealth }> {
    try {
      const stations = await source.fetchStations()
      return {
        stations,
        health: {
          id: source.id,
          label: source.label,
          ok: true,
          stationCount: stations.length,
          onlineCount: stations.filter(s => s.online).length,
          fetchedAt: new Date(this.now()).toISOString(),
          error: null
        }
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      return {
        stations: [],
        health: {
          id: source.id,
          label: source.label,
          ok: false,
          stationCount: 0,
          onlineCount: 0,
          fetchedAt: null,
          error: message
        }
      }
    }
  }

  async refresh(force = false): Promise<StationsResponse> {
    await this.ensureHistoryLoaded()

    if (this.inFlight) return this.inFlight

    const currentMs = this.now()
    if (!force && this.snapshot && currentMs - this.lastRefreshStartedAt < this.minRefreshIntervalMs) {
      return this.snapshot
    }

    this.lastRefreshStartedAt = currentMs

    this.inFlight = (async () => {
      const nowMs = this.now()
      const nowIso = new Date(nowMs).toISOString()

      const results = await Promise.all(this.sources.map(src => this.fetchSingleSource(src)))
      const rawStations = results.flatMap(r => r.stations)
      const healthList = results.map(r => r.health)

      if (rawStations.length === 0 && this.snapshot) {
        return {
          ...this.snapshot,
          sources: healthList
        }
      }

      const deduped = deduplicateStations(rawStations)
      const previousStations = this.snapshot?.stations ?? []

      updateHistoryAndTrend(deduped, this.history, nowMs)
      await this.historyRepo.save(this.history)

      if (this.notifier?.isEnabled() && previousStations.length > 0) {
        const transitions = detectAlertTransitions(
          previousStations,
          deduped,
          this.alertCooldowns,
          nowMs,
          { cooldownMs: this.alertCooldownMs }
        )
        if (transitions.length > 0) {
          const message = formatTelegramAlertMessage(transitions, this.publicUrl)
          await this.notifier.sendMessage(message).catch(err => {
            console.warn('[payung] telegram notify failed:', err instanceof Error ? err.message : err)
          })
        }
      }

      deduped.sort((a, b) => {
        const sev = STATUS_SEVERITY[b.status] - STATUS_SEVERITY[a.status]
        if (sev !== 0) return sev
        if (a.online !== b.online) return a.online ? -1 : 1
        return a.name.localeCompare(b.name, 'id')
      })

      const siaga1 = deduped.filter(s => s.status === 'siaga1').length
      const siaga2 = deduped.filter(s => s.status === 'siaga2').length
      const siaga3 = deduped.filter(s => s.status === 'siaga3').length
      const normal = deduped.filter(s => s.status === 'normal').length
      const online = deduped.filter(s => s.online).length

      const nextSnapshot: StationsResponse = {
        updatedAt: nowIso,
        summary: {
          total: deduped.length,
          online,
          offline: deduped.length - online,
          siaga1,
          siaga2,
          siaga3,
          normal,
          alertTotal: siaga1 + siaga2 + siaga3
        },
        sources: healthList,
        timeline: buildTimeline(deduped, nowIso),
        stations: deduped
      }

      this.snapshot = nextSnapshot
      return nextSnapshot
    })().finally(() => {
      this.inFlight = null
    })

    return this.inFlight
  }

  async getSnapshot(): Promise<StationsResponse> {
    if (this.snapshot) return this.snapshot
    return this.refresh(true)
  }

  async getStationById(id: string): Promise<RiverStation | null> {
    const snap = await this.getSnapshot()
    const found = snap.stations.find(s => s.id === id)
    if (!found) return null
    return {
      ...found,
      history: this.history[found.id] || found.history
    }
  }
}
