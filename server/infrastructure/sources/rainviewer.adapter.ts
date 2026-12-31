import type { RadarFrame } from '../../../shared/types/river'
import type { HttpClientPort, RadarSourcePort } from '../../domain/ports'
import { parseRainViewerPayload } from '../../domain/radar'

const RAINVIEWER_MAPS_URL = 'https://api.rainviewer.com/public/weather-maps.json'

export class RainViewerRadarAdapter implements RadarSourcePort {
  constructor(private readonly http: HttpClientPort) {}

  async fetchRadar(): Promise<{ host: string; frames: RadarFrame[] }> {
    const payload = await this.http.getJson<unknown>(RAINVIEWER_MAPS_URL)
    return parseRainViewerPayload(payload)
  }
}
