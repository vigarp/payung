import { describe, expect, it } from 'vitest'
import {
  formatNowcastTelegramMessage,
  isRelevantProvinceTitle,
  parseBmkgCapXml,
  parseBmkgRssItems,
  parseCapPolygon
} from '../../server/domain/nowcast'

const SAMPLE_RSS = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <item>
      <title>Hujan Lebat disertai Petir di Jakarta</title>
      <link>https://www.bmkg.go.id/alerts/nowcast/id/CJK1_alert.xml</link>
      <guid>id-jkt-1</guid>
    </item>
    <item>
      <title>Hujan Lebat disertai Petir di Banten</title>
      <link>https://www.bmkg.go.id/alerts/nowcast/id/CBT1_alert.xml</link>
      <guid>id-btn-1</guid>
    </item>
    <item>
      <title>Hujan Lebat disertai Petir di Sulawesi Tengah</title>
      <link>https://www.bmkg.go.id/alerts/nowcast/id/CSG1_alert.xml</link>
      <guid>id-slw-1</guid>
    </item>
  </channel>
</rss>`

const CAP_JABODETABEK = `<?xml version="1.0" ?>
<alert>
  <identifier>cap-jkt-001</identifier>
  <info>
    <event>Hujan Lebat dan Petir</event>
    <severity>Moderate</severity>
    <effective>2026-12-31T11:30:00+07:00</effective>
    <expires>2026-12-31T14:30:00+07:00</expires>
    <headline>Hujan Lebat disertai Petir di Jakarta</headline>
    <description>Hujan lebat di Kemayoran &amp; Menteng.</description>
    <area>
      <areaDesc>DKI Jakarta</areaDesc>
      <polygon>-6.20,106.82 -6.18,106.85 -6.22,106.86 -6.20,106.82</polygon>
    </area>
  </info>
</alert>`

const CAP_BANTEN_OUTSIDE = `<?xml version="1.0" ?>
<alert>
  <identifier>cap-btn-outside</identifier>
  <info>
    <expires>2026-12-31T14:30:00+07:00</expires>
    <headline>Hujan Lebat disertai Petir di Banten</headline>
    <description>Hujan di Cibaliung, Pandeglang.</description>
    <area>
      <areaDesc>Banten</areaDesc>
      <polygon>-6.80,105.70 -6.75,105.75 -6.82,105.78 -6.80,105.70</polygon>
    </area>
  </info>
</alert>`

describe('BMKG Nowcast domain logic', () => {
  it('filters RSS items to Jakarta, Banten, and Jawa Barat only', () => {
    expect(isRelevantProvinceTitle('Hujan Lebat di Jawa Barat')).toBe(true)
    expect(isRelevantProvinceTitle('Hujan Lebat di Aceh')).toBe(false)

    const items = parseBmkgRssItems(SAMPLE_RSS)
    expect(items).toHaveLength(2)
    expect(items.map(i => i.guid)).toEqual(['id-jkt-1', 'id-btn-1'])
  })

  it('parses CAP polygons, filters non-Jabodetabek & expired alerts', () => {
    const nowMs = Date.parse('2026-12-31T12:00:00+07:00')

    expect(parseCapPolygon('-6.2,106.8 -6.3,106.9')).toEqual([]) // <3 points

    const jkt = parseBmkgCapXml(CAP_JABODETABEK, 'https://www.bmkg.go.id/alerts/nowcast/id/CJK1_alert.xml', nowMs)
    expect(jkt).not.toBeNull()
    expect(jkt?.id).toBe('cap-jkt-001')
    expect(jkt?.description).toBe('Hujan lebat di Kemayoran & Menteng.')
    expect(jkt?.polygons).toHaveLength(1)
    expect(jkt?.polygons[0][0]).toEqual([106.82, -6.2])

    // Banten Pandeglang outside Jabodetabek -> rejected
    expect(parseBmkgCapXml(CAP_BANTEN_OUTSIDE, 'https://www.bmkg.go.id/alerts/nowcast/id/CBT1_alert.xml', nowMs)).toBeNull()

    // Expired alert -> rejected
    const afterExpiry = Date.parse('2026-12-31T16:00:00+07:00')
    expect(parseBmkgCapXml(CAP_JABODETABEK, 'https://www.bmkg.go.id/alerts/nowcast/id/CJK1_alert.xml', afterExpiry)).toBeNull()

    // Invalid XML -> null
    expect(parseBmkgCapXml('<alert></alert>', 'https://www.bmkg.go.id/x', nowMs)).toBeNull()
  })

  it('formats Telegram HTML alert message with escaping and truncation', () => {
    const longDesc = 'A'.repeat(300)
    const msg = formatNowcastTelegramMessage([
      {
        id: 'cap-1',
        headline: 'Hujan Lebat & Petir di Jakarta',
        event: 'Hujan Lebat',
        severity: 'Moderate',
        areaDesc: 'DKI Jakarta',
        description: longDesc,
        effectiveAt: '2026-12-31T11:30:00+07:00',
        expiresAt: '2026-12-31T14:30:00+07:00',
        sourceUrl: 'https://www.bmkg.go.id/alerts/nowcast/id/CJK1_alert.xml',
        polygons: []
      }
    ])

    expect(msg).toContain('⛈️')
    expect(msg).toContain('Hujan Lebat &amp; Petir di Jakarta')
    expect(msg).toContain('WIB')
    expect(msg).toContain('…')
    expect(msg).toContain('Sumber: BMKG')

    const minimalMsg = formatNowcastTelegramMessage([
      {
        id: 'cap-2',
        headline: 'Hujan di Depok',
        event: 'Hujan',
        severity: 'Moderate',
        areaDesc: 'Jawa Barat',
        description: '',
        effectiveAt: null,
        expiresAt: null,
        sourceUrl: 'https://www.bmkg.go.id/x',
        polygons: []
      }
    ])
    expect(minimalMsg).toContain('Hujan di Depok')
    expect(minimalMsg).not.toContain('Berlaku s/d')
  })
})
