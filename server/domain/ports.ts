import type {
  NowcastAlert,
  Pjt2Reading,
  PumpStation,
  RiverSourceId,
  RiverStation
} from '../../shared/types/river'
import type { HistoryMap } from './timeline'

export type GeoLayerKind = 'rivers' | 'watersheds'

export interface HttpClientPort {
  getText(url: string, accept?: string): Promise<string>
  getJson<T>(url: string): Promise<T>
}

export interface RiverSourcePort {
  readonly id: RiverSourceId
  readonly label: string
  fetchStations(): Promise<RiverStation[]>
}

export interface PumpSourcePort {
  fetchPumps(): Promise<PumpStation[]>
}

export interface NowcastSourcePort {
  fetchAlerts(): Promise<NowcastAlert[]>
}

export interface Pjt2SourcePort {
  fetchReadings(): Promise<Pjt2Reading[]>
}

export interface HistoryRepositoryPort {
  load(): Promise<HistoryMap>
  save(history: HistoryMap): Promise<void>
}

export interface GeoJsonCachePort {
  load(kind: GeoLayerKind): Promise<unknown | null>
  save(kind: GeoLayerKind, data: unknown): Promise<void>
}

export interface GeoJsonSourcePort {
  fetchLayer(kind: GeoLayerKind): Promise<unknown>
}

export interface AlertNotifierPort {
  isEnabled(): boolean
  sendMessage(htmlText: string): Promise<void>
}
