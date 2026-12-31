import type { FloodArea } from '../../../shared/types/river'
import { parsePetaBencanaTopoJson } from '../../domain/floods'
import type { FloodSourcePort, HttpClientPort } from '../../domain/ports'

const JABODETABEK_ADMIN_CODES = ['ID-JK', 'ID-JB', 'ID-BT'] as const
const PETABENCANA_BASE = 'https://data.petabencana.id/floods'

export class PetaBencanaFloodAdapter implements FloodSourcePort {
  constructor(
    private readonly http: HttpClientPort,
    private readonly now: () => number = () => Date.now()
  ) {}

  async fetchFloodAreas(): Promise<FloodArea[]> {
    const results = await Promise.all(
      JABODETABEK_ADMIN_CODES.map(async code => {
        try {
          const payload = await this.http.getJson<unknown>(
            `${PETABENCANA_BASE}?admin=${code}&minimum_state=1`
          )
          return parsePetaBencanaTopoJson(payload, this.now())
        } catch {
          return []
        }
      })
    )

    const seen = new Set<string>()
    const merged: FloodArea[] = []
    for (const list of results) {
      for (const area of list) {
        if (seen.has(area.id)) continue
        seen.add(area.id)
        merged.push(area)
      }
    }
    return merged
  }
}
