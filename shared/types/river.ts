export type RiverSourceId = 'dsda' | 'ewscilicis' | 'bbws'

export type AlertLevel = 'normal' | 'siaga3' | 'siaga2' | 'siaga1' | 'offline'

export type WaterUnit = 'cm' | 'mdpl'

export type TrendDirection = 'up' | 'down' | 'const' | 'unknown'

export interface RiverThresholds {
  siaga1: number | null
  siaga2: number | null
  siaga3: number | null
}

export interface RiverStation {
  id: string
  name: string
  source: RiverSourceId
  sourceLabel: string
  mergedSources: RiverSourceId[]
  lat: number
  lng: number
  value: number | null
  unit: WaterUnit
  status: AlertLevel
  statusLabel: string
  online: boolean
  thresholds: RiverThresholds
  watershed: string | null
  region: string | null
  debit: number | null
  trend: TrendDirection
  delta1h: number | null
  affectedAreas: string | null
  readingAt: string | null
  history: Array<[string, number]>
}

export interface TimelineEvent {
  id: string
  stationId: string
  stationName: string
  source: RiverSourceId
  timestamp: string
  value: number
  unit: WaterUnit
  status: AlertLevel
  statusLabel: string
  kind: 'alert' | 'change'
  message: string
}

export interface SourceHealth {
  id: RiverSourceId
  label: string
  ok: boolean
  stationCount: number
  onlineCount: number
  fetchedAt: string | null
  error: string | null
}

export interface StationsResponse {
  updatedAt: string
  summary: {
    total: number
    online: number
    offline: number
    siaga1: number
    siaga2: number
    siaga3: number
    normal: number
    alertTotal: number
  }
  sources: SourceHealth[]
  timeline: TimelineEvent[]
  stations: RiverStation[]
}

export interface PumpStation {
  id: string
  name: string
  address: string | null
  authority: string | null
  lat: number
  lng: number
  activePumps: number
  idlePumps: number
  totalPumps: number
  totalGenset: number
  weather: string | null
  isActive: boolean
  updatedAt: string | null
}

export interface PumpsResponse {
  updatedAt: string
  summary: {
    total: number
    activeStations: number
    standbyStations: number
    activeUnits: number
    totalUnits: number
  }
  pumps: PumpStation[]
}

export interface NowcastAlert {
  id: string
  headline: string
  event: string
  severity: string
  areaDesc: string
  description: string
  effectiveAt: string | null
  expiresAt: string | null
  sourceUrl: string
  polygons: Array<Array<[number, number]>>
}

export interface NowcastResponse {
  updatedAt: string
  activeCount: number
  alerts: NowcastAlert[]
}

export type Pjt2Category = 'pam' | 'weir'

export interface Pjt2Reading {
  id: string
  location: string
  metric: string
  value: number
  unit: string
  category: Pjt2Category
  timestampLabel: string | null
}

export interface Pjt2Response {
  updatedAt: string
  totalPamDebit: number
  readings: Pjt2Reading[]
}

export type RainIntensity = 'dry' | 'light' | 'moderate' | 'heavy' | 'extreme'

export interface RainStation {
  id: string
  name: string
  lat: number
  lng: number
  rainfall1h: number
  rainfallDaily: number
  intensity: RainIntensity
  intensityLabel: string
  watershed: string | null
  region: string | null
  online: boolean
  readingAt: string | null
}

export interface RainResponse {
  updatedAt: string
  summary: {
    total: number
    online: number
    raining: number
    heavy: number
  }
  stations: RainStation[]
}

export interface FloodArea {
  id: string
  areaName: string
  parentName: string | null
  cityName: string | null
  state: number
  lastUpdated: string | null
  coordinates: Array<Array<[number, number]>>
}

export interface FloodsResponse {
  updatedAt: string
  activeCount: number
  areas: FloodArea[]
}

export interface RadarFrame {
  time: number
  path: string
  tileUrl: string
}

export interface RadarResponse {
  updatedAt: string
  host: string
  frames: RadarFrame[]
}

export type AqiCategory =
  | 'good'
  | 'moderate'
  | 'sensitive'
  | 'unhealthy'
  | 'very_unhealthy'
  | 'hazardous'
  | 'unknown'

export interface AirQualityStation {
  id: string
  uid: number
  name: string
  lat: number
  lng: number
  aqi: number | null
  category: AqiCategory
  categoryLabel: string
  readingAt: string | null
}

export interface AirQualityResponse {
  updatedAt: string
  enabled: boolean
  summary: {
    total: number
    averageAqi: number | null
    unhealthyCount: number
    worstAqi: number | null
  }
  stations: AirQualityStation[]
}
