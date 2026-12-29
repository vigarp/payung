import { resolve } from 'node:path'
import { SafeHttpClient } from '../infrastructure/httpClient'
import {
  FileGeoJsonCacheRepository,
  FileHistoryRepository
} from '../infrastructure/repositories/fileStorage.repository'
import { BbwsSourceAdapter } from '../infrastructure/sources/bbws.adapter'
import { DsdaSourceAdapter } from '../infrastructure/sources/dsda.adapter'
import { EwsCilicisSourceAdapter } from '../infrastructure/sources/ewscilicis.adapter'
import { EwsGeoJsonAdapter } from '../infrastructure/sources/geojson.adapter'
import { JakartaPumpAdapter } from '../infrastructure/sources/pumps.adapter'
import { GeoLayerService } from './geoLayer.service'
import { PumpMonitorService } from './pumpMonitor.service'
import { RiverMonitorService } from './riverMonitor.service'

export interface AppContainer {
  readonly riverMonitor: RiverMonitorService
  readonly pumpMonitor: PumpMonitorService
  readonly geoLayers: GeoLayerService
}

let singleton: AppContainer | null = null

function resolveDataDir(): string {
  try {
    const config = useRuntimeConfig()
    return resolve(process.cwd(), config.dataDir || '.data')
  } catch {
    return resolve(process.cwd(), '.data')
  }
}

export function getAppContainer(): AppContainer {
  if (singleton) return singleton

  const dataDir = resolveDataDir()
  const http = new SafeHttpClient()

  const sources = [
    new DsdaSourceAdapter(http),
    new EwsCilicisSourceAdapter(http),
    new BbwsSourceAdapter(http)
  ]

  const historyRepo = new FileHistoryRepository(dataDir)
  const geoCacheRepo = new FileGeoJsonCacheRepository(dataDir)
  const geoSource = new EwsGeoJsonAdapter(http)
  const pumpSource = new JakartaPumpAdapter(http)

  singleton = {
    riverMonitor: new RiverMonitorService(sources, historyRepo),
    pumpMonitor: new PumpMonitorService(pumpSource),
    geoLayers: new GeoLayerService(geoSource, geoCacheRepo)
  }

  return singleton
}
