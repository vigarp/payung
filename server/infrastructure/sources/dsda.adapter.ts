import { SOURCE_META } from '../../../shared/constants/jabodetabek'
import type { RiverStation } from '../../../shared/types/river'
import { classifyDsdaStatus } from '../../domain/alertLevel'
import { isInJabodetabek } from '../../domain/geoBounds'
import type { HttpClientPort, RiverSourcePort } from '../../domain/ports'

const DSDA_URL = 'https://poskobanjir.dsdadki.web.id/'

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .trim()
}

function parseNumber(raw: string | undefined): number | null {
  if (!raw) return null
  const cleaned = raw.replace(/[^0-9.-]/g, '')
  if (!cleaned) return null
  const parsed = Number(cleaned)
  return Number.isFinite(parsed) ? parsed : null
}

function mmToCm(raw: string | undefined): number | null {
  const mm = parseNumber(raw)
  return mm !== null ? Math.round(mm) / 10 : null
}

export function parseDsdaHtml(html: string, fetchedAtIso: string): RiverStation[] {
  const decoded = decodeHtmlEntities(html)
  const regex =
    /ShowPopup\(\s*'([^']*)'\s*,\s*'([^']*)'\s*,\s*'([^']*)'\s*,\s*'([^']*)'\s*,\s*'([^']*)'\s*,\s*'([^']*)'\s*,\s*'([^']*)'\s*\)/g
  const stations: RiverStation[] = []
  const seen = new Set<string>()

  let match: RegExpExecArray | null
  while ((match = regex.exec(decoded)) !== null) {
    const [, rawName, rawTmaMm, rawS1Mm, rawS2Mm, rawS3Mm, rawCoordBlob, rawAffected] = match
    const parts = rawCoordBlob.split(',').map(p => p.trim())
    const lat = Number(parts[0])
    const lng = Number(parts[1])
    if (!isInJabodetabek(lat, lng)) continue

    const posId = parts[parts.length - 1] || rawName.toLowerCase().replace(/[^a-z0-9]+/g, '-')
    const id = `dsda-${posId}`
    if (seen.has(id)) continue
    seen.add(id)

    const valueCm = mmToCm(rawTmaMm)
    const thresholds = {
      siaga1: mmToCm(rawS1Mm),
      siaga2: mmToCm(rawS2Mm),
      siaga3: mmToCm(rawS3Mm)
    }

    const statusPart = parts.find(p => p.toLowerCase().includes('status')) || ''
    const { status, label } = classifyDsdaStatus(statusPart, valueCm, thresholds)
    const affectedAreas =
      rawAffected && rawAffected.toLowerCase() !== 'proses pemetaan' ? rawAffected : null

    stations.push({
      id,
      name: rawName.trim(),
      source: 'dsda',
      sourceLabel: SOURCE_META.dsda.label,
      mergedSources: ['dsda'],
      lat,
      lng,
      value: valueCm,
      unit: 'cm',
      status,
      statusLabel: label,
      online: valueCm !== null,
      thresholds,
      watershed: null,
      region: 'DKI Jakarta / Hulu Ciliwung',
      debit: null,
      trend: 'unknown',
      delta1h: null,
      affectedAreas,
      readingAt: fetchedAtIso,
      history: []
    })
  }

  return stations
}

export class DsdaSourceAdapter implements RiverSourcePort {
  readonly id = 'dsda' as const
  readonly label = SOURCE_META.dsda.label

  constructor(private readonly http: HttpClientPort) {}

  async fetchStations(): Promise<RiverStation[]> {
    const html = await this.http.getText(DSDA_URL)
    return parseDsdaHtml(html, new Date().toISOString())
  }
}
