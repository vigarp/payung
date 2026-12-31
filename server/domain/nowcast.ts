import type { NowcastAlert } from '../../shared/types/river'
import { escapeTelegramHtml } from './alertTransition'
import { isInJabodetabek } from './geoBounds'

export interface BmkgRssItem {
  title: string
  link: string
  guid: string
}

const RELEVANT_PROVINCES = ['jakarta', 'banten', 'jawa barat']

function decodeXmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim()
}

function extractTag(xml: string, tag: string): string {
  const re = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, 'i')
  const match = re.exec(xml)
  return match ? decodeXmlEntities(match[1]) : ''
}

function extractAllTags(xml: string, tag: string): string[] {
  const re = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, 'gi')
  const results: string[] = []
  let match: RegExpExecArray | null
  while ((match = re.exec(xml)) !== null) {
    results.push(decodeXmlEntities(match[1]))
  }
  return results
}

export function isRelevantProvinceTitle(title: string): boolean {
  const lower = title.toLowerCase()
  return RELEVANT_PROVINCES.some(prov => lower.includes(prov))
}

export function parseBmkgRssItems(rssXml: string): BmkgRssItem[] {
  const items: BmkgRssItem[] = []
  const itemRe = /<item>([\s\S]*?)<\/item>/gi
  let match: RegExpExecArray | null

  while ((match = itemRe.exec(rssXml)) !== null) {
    const block = match[1]
    const title = extractTag(block, 'title')
    const link = extractTag(block, 'link')
    const guid = extractTag(block, 'guid') || link

    if (!title || !link) continue
    if (!isRelevantProvinceTitle(title)) continue
    items.push({ title, link, guid })
  }

  return items
}

export function parseCapPolygon(rawPolygon: string): Array<[number, number]> {
  const ring: Array<[number, number]> = []
  const pairs = rawPolygon.trim().split(/\s+/)

  for (const pair of pairs) {
    const [latStr, lngStr] = pair.split(',')
    const lat = Number(latStr)
    const lng = Number(lngStr)
    if (Number.isFinite(lat) && Number.isFinite(lng)) {
      ring.push([lng, lat]) // GeoJSON [lng, lat] order
    }
  }

  return ring.length >= 3 ? ring : []
}

function ringTouchesJabodetabek(ring: readonly [number, number][]): boolean {
  return ring.some(([lng, lat]) => isInJabodetabek(lat, lng))
}

export function parseBmkgCapXml(
  capXml: string,
  sourceUrl: string,
  nowMs = Date.now()
): NowcastAlert | null {
  const id = extractTag(capXml, 'identifier')
  const headline = extractTag(capXml, 'headline')
  if (!id || !headline) return null

  const expiresAt = extractTag(capXml, 'expires') || null
  if (expiresAt) {
    const expMs = Date.parse(expiresAt)
    if (!Number.isNaN(expMs) && expMs < nowMs) {
      return null // Already expired
    }
  }

  const areaDesc = extractTag(capXml, 'areaDesc') || headline
  const rawPolygons = extractAllTags(capXml, 'polygon')
  const jabodetabekPolygons = rawPolygons
    .map(parseCapPolygon)
    .filter(ring => ring.length >= 3 && ringTouchesJabodetabek(ring))

  const isJakartaArea = areaDesc.toLowerCase().includes('jakarta')

  // For Banten / Jawa Barat alerts, only include if at least one polygon touches Jabodetabek
  if (jabodetabekPolygons.length === 0 && !isJakartaArea) {
    return null
  }

  return {
    id,
    headline,
    event: extractTag(capXml, 'event') || 'Peringatan Dini Cuaca',
    severity: extractTag(capXml, 'severity') || 'Moderate',
    areaDesc,
    description: extractTag(capXml, 'description').replace(/\s+/g, ' ').trim(),
    effectiveAt: extractTag(capXml, 'effective') || null,
    expiresAt,
    sourceUrl,
    polygons: jabodetabekPolygons
  }
}

function formatWibTime(iso: string | null): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return (
    new Intl.DateTimeFormat('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Asia/Jakarta'
    }).format(d) + ' WIB'
  )
}

export function formatNowcastTelegramMessage(
  alerts: readonly NowcastAlert[],
  publicUrl = 'https://payung.vigarp.web.id'
): string {
  const header = '⛈️ <b>[Payung] Peringatan Dini Cuaca BMKG</b>'

  const blocks = alerts.map(alert => {
    const until = formatWibTime(alert.expiresAt)
    const timeLine = until ? `\n   Berlaku s/d <b>${escapeTelegramHtml(until)}</b>` : ''
    const shortDesc =
      alert.description.length > 260
        ? `${alert.description.slice(0, 257).trim()}…`
        : alert.description
    const descLine = shortDesc ? `\n   <i>${escapeTelegramHtml(shortDesc)}</i>` : ''
    return `• <b>${escapeTelegramHtml(alert.headline)}</b>${timeLine}${descLine}`
  })

  return `${header}\n\n${blocks.join('\n\n')}\n\nSumber: BMKG · 🔗 ${escapeTelegramHtml(publicUrl)}`
}
