import type { RainStation } from '../../../shared/types/river'
import type { HttpClientPort, RainSourcePort } from '../../domain/ports'
import { normalizeEwsArr, type EwsArrRow } from '../../domain/rainfall'

const EWS_ARR_URL = 'https://ewscilicis.id/Home/GetArrLastReading'

export class EwsRainAdapter implements RainSourcePort {
  constructor(private readonly http: HttpClientPort) {}

  async fetchRainStations(): Promise<RainStation[]> {
    const payload = await this.http.getJson<{ response?: EwsArrRow[] }>(EWS_ARR_URL)
    return normalizeEwsArr(Array.isArray(payload.response) ? payload.response : [])
  }
}
