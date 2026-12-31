import type { RainStation } from '../../../shared/types/river'
import type { HttpClientPort, RainSourcePort } from '../../domain/ports'
import {
  mergeRainStations,
  normalizeBbwsArr,
  normalizeEwsArr,
  type BbwsArrRow,
  type EwsArrRow
} from '../../domain/rainfall'

const EWS_ARR_URL = 'https://ewscilicis.id/Home/GetArrLastReading'
const BBWS_MARKERS_URL = 'https://hkabbwscc.higertech.com/Home/Markers'

export class EwsRainAdapter implements RainSourcePort {
  constructor(private readonly http: HttpClientPort) {}

  async fetchRainStations(): Promise<RainStation[]> {
    const [ewsRes, bbwsRes] = await Promise.allSettled([
      this.http.getJson<{ response?: EwsArrRow[] }>(EWS_ARR_URL),
      this.http.getJson<BbwsArrRow[]>(BBWS_MARKERS_URL)
    ])

    if (ewsRes.status === 'rejected' && bbwsRes.status === 'rejected') {
      throw ewsRes.reason
    }

    const ewsStations =
      ewsRes.status === 'fulfilled' && Array.isArray(ewsRes.value?.response)
        ? normalizeEwsArr(ewsRes.value.response)
        : []

    const bbwsStations =
      bbwsRes.status === 'fulfilled' && Array.isArray(bbwsRes.value)
        ? normalizeBbwsArr(bbwsRes.value)
        : []

    return mergeRainStations(ewsStations, bbwsStations)
  }
}
