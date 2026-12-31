import type {
  AirQualityStation,
  FloodArea,
  NowcastAlert,
  Pjt2Reading,
  PumpStation,
  RadarFrame,
  RainStation,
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

export interface RainSourcePort {
  fetchRainStations(): Promise<RainStation[]>
}

export interface FloodSourcePort {
  fetchFloodAreas(): Promise<FloodArea[]>
}

export interface RadarSourcePort {
  fetchRadar(): Promise<{ host: string; frames: RadarFrame[] }>
}

export interface AirQualitySourcePort {
  isEnabled(): boolean
  fetchStations(): Promise<AirQualityStation[]>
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
