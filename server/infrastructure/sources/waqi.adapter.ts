import { JABODETABEK_BOUNDS } from '../../../shared/constants/jabodetabek'
import type { AirQualityStation } from '../../../shared/types/river'
import { normalizeWaqiBounds } from '../../domain/airQuality'
import type { AirQualitySourcePort, HttpClientPort } from '../../domain/ports'

export class WaqiAirQualityAdapter implements AirQualitySourcePort {
  private readonly token: string

  constructor(
    private readonly http: HttpClientPort,
    token: string
  ) {
    this.token = token.trim()
  }

  isEnabled(): boolean {
    return this.token.length > 0
  }

  async fetchStations(): Promise<AirQualityStation[]> {
    if (!this.isEnabled()) return []
    const { minLat, minLng, maxLat, maxLng } = JABODETABEK_BOUNDS
    const url =
      `https://api.waqi.info/v2/map/bounds?latlng=${minLat},${minLng},${maxLat},${maxLng}` +
      `&networks=all&token=${encodeURIComponent(this.token)}`
    const payload = await this.http.getJson<unknown>(url)
    return normalizeWaqiBounds(payload)
  }
}
