import type { Pjt2Reading } from '../../../shared/types/river'
import { parsePjt2HidrologiHtml } from '../../domain/pjt2'
import type { HttpClientPort, Pjt2SourcePort } from '../../domain/ports'

const PJT2_HIDROLOGI_URL = 'https://jasatirta2.co.id/hidrologi'

export class Pjt2HidrologiAdapter implements Pjt2SourcePort {
  constructor(private readonly http: HttpClientPort) {}

  async fetchReadings(): Promise<Pjt2Reading[]> {
    const html = await this.http.getText(PJT2_HIDROLOGI_URL)
    return parsePjt2HidrologiHtml(html)
  }
}
