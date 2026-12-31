import { resolve } from 'node:path'
import { SafeHttpClient } from '../infrastructure/httpClient'
import { TelegramAlertNotifier } from '../infrastructure/notifiers/telegram.notifier'
import {
  FileGeoJsonCacheRepository,
  FileHistoryRepository
} from '../infrastructure/repositories/fileStorage.repository'
import { BbwsSourceAdapter } from '../infrastructure/sources/bbws.adapter'
import { BmkgNowcastAdapter } from '../infrastructure/sources/bmkgNowcast.adapter'
import { DsdaSourceAdapter } from '../infrastructure/sources/dsda.adapter'
import { EwsCilicisSourceAdapter } from '../infrastructure/sources/ewscilicis.adapter'
import { EwsGeoJsonAdapter } from '../infrastructure/sources/geojson.adapter'
import { PetaBencanaFloodAdapter } from '../infrastructure/sources/petabencana.adapter'
import { Pjt2HidrologiAdapter } from '../infrastructure/sources/pjt2.adapter'
import { JakartaPumpAdapter } from '../infrastructure/sources/pumps.adapter'
import { EwsRainAdapter } from '../infrastructure/sources/rain.adapter'
import { RainViewerRadarAdapter } from '../infrastructure/sources/rainviewer.adapter'
import { WaqiAirQualityAdapter } from '../infrastructure/sources/waqi.adapter'
import { AirQualityMonitorService } from './airQualityMonitor.service'
import { FloodMonitorService } from './floodMonitor.service'
import { GeoLayerService } from './geoLayer.service'
import { NowcastMonitorService } from './nowcastMonitor.service'
import { Pjt2MonitorService } from './pjt2Monitor.service'
import { PumpMonitorService } from './pumpMonitor.service'
import { RadarMonitorService } from './radarMonitor.service'
import { RainMonitorService } from './rainMonitor.service'
import { RiverMonitorService } from './riverMonitor.service'

export interface AppContainer {
  readonly riverMonitor: RiverMonitorService
  readonly pumpMonitor: PumpMonitorService
  readonly nowcastMonitor: NowcastMonitorService
  readonly pjt2Monitor: Pjt2MonitorService
  readonly rainMonitor: RainMonitorService
  readonly floodMonitor: FloodMonitorService
  readonly radarMonitor: RadarMonitorService
  readonly airQualityMonitor: AirQualityMonitorService
  readonly geoLayers: GeoLayerService
}

let singleton: AppContainer | null = null

function readRuntimeSettings(): {
  dataDir: string
  telegramBotToken: string
  telegramChatId: string
  telegramCooldownMs: number
  waqiToken: string
  publicUrl: string
} {
  try {
    const config = useRuntimeConfig()
    const cooldownMin = Math.max(1, Number(config.telegramCooldownMinutes) || 30)
    return {
      dataDir: resolve(process.cwd(), config.dataDir || '.data'),
      telegramBotToken: String(config.telegramBotToken || ''),
      telegramChatId: String(config.telegramChatId || ''),
      telegramCooldownMs: cooldownMin * 60 * 1000,
      waqiToken: String(config.waqiToken || ''),
      publicUrl: String(config.publicUrl || 'https://payung.vigarp.web.id')
    }
  } catch {
    return {
      dataDir: resolve(process.cwd(), '.data'),
      telegramBotToken: process.env.NUXT_TELEGRAM_BOT_TOKEN || '',
      telegramChatId: process.env.NUXT_TELEGRAM_CHAT_ID || '',
      telegramCooldownMs: 30 * 60 * 1000,
      waqiToken: process.env.NUXT_WAQI_TOKEN || '',
      publicUrl: process.env.NUXT_PUBLIC_URL || 'https://payung.vigarp.web.id'
    }
  }
}

export function getAppContainer(): AppContainer {
  if (singleton) return singleton

  const settings = readRuntimeSettings()
  const http = new SafeHttpClient()

  const sources = [
    new DsdaSourceAdapter(http),
    new EwsCilicisSourceAdapter(http),
    new BbwsSourceAdapter(http)
  ]

  const historyRepo = new FileHistoryRepository(settings.dataDir)
  const geoCacheRepo = new FileGeoJsonCacheRepository(settings.dataDir)
  const geoSource = new EwsGeoJsonAdapter(http)
  const pumpSource = new JakartaPumpAdapter(http)
  const nowcastSource = new BmkgNowcastAdapter(http)
  const pjt2Source = new Pjt2HidrologiAdapter(http)
  const rainSource = new EwsRainAdapter(http)
  const floodSource = new PetaBencanaFloodAdapter(http)
  const radarSource = new RainViewerRadarAdapter(http)
  const airQualitySource = new WaqiAirQualityAdapter(http, settings.waqiToken)
  const notifier = new TelegramAlertNotifier({
    botToken: settings.telegramBotToken,
    chatId: settings.telegramChatId
  })

  singleton = {
    riverMonitor: new RiverMonitorService(sources, historyRepo, {
      notifier,
      alertCooldownMs: settings.telegramCooldownMs,
      publicUrl: settings.publicUrl
    }),
    pumpMonitor: new PumpMonitorService(pumpSource),
    nowcastMonitor: new NowcastMonitorService(nowcastSource, {
      notifier,
      publicUrl: settings.publicUrl
    }),
    pjt2Monitor: new Pjt2MonitorService(pjt2Source),
    rainMonitor: new RainMonitorService(rainSource),
    floodMonitor: new FloodMonitorService(floodSource),
    radarMonitor: new RadarMonitorService(radarSource),
    airQualityMonitor: new AirQualityMonitorService(airQualitySource),
    geoLayers: new GeoLayerService(geoSource, geoCacheRepo)
  }

  return singleton
}
