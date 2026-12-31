import type { NowcastAlert } from '../../../shared/types/river'
import { parseBmkgCapXml, parseBmkgRssItems } from '../../domain/nowcast'
import type { HttpClientPort, NowcastSourcePort } from '../../domain/ports'

const BMKG_NOWCAST_RSS_URL = 'https://www.bmkg.go.id/alerts/nowcast/id/rss.xml'

export class BmkgNowcastAdapter implements NowcastSourcePort {
  constructor(
    private readonly http: HttpClientPort,
    private readonly now: () => number = () => Date.now()
  ) {}

  async fetchAlerts(): Promise<NowcastAlert[]> {
    const rssXml = await this.http.getText(BMKG_NOWCAST_RSS_URL, 'application/rss+xml,application/xml,text/xml')
    const relevantItems = parseBmkgRssItems(rssXml)
    if (relevantItems.length === 0) return []

    const capResults = await Promise.all(
      relevantItems.map(async item => {
        try {
          const capXml = await this.http.getText(item.link, 'application/xml,text/xml')
          return parseBmkgCapXml(capXml, item.link, this.now())
        } catch {
          return null
        }
      })
    )

    return capResults.filter((a): a is NowcastAlert => a !== null)
  }
}
