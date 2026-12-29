import { SOURCE_META } from '../../shared/constants/jabodetabek'
import type { RiverStation } from '../../shared/types/river'
import { haversineMeters } from './geoBounds'

const STOP_WORDS = new Set([
  'pos',
  'pda',
  'pa',
  'ps',
  'p',
  'a',
  's',
  'bendung',
  'bendungan',
  'pintu',
  'air',
  'pompa',
  'rumah',
  'waduk',
  '1',
  '2',
  '3',
  'dan',
  'di'
])

export function normalizeNameTokens(name: string): Set<string> {
  return new Set(
    name
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter(token => token.length > 1 && !STOP_WORDS.has(token))
  )
}

export function sharesCoreName(nameA: string, nameB: string): boolean {
  const tokensA = normalizeNameTokens(nameA)
  const tokensB = normalizeNameTokens(nameB)
  if (tokensA.size === 0 || tokensB.size === 0) return false

  let overlap = 0
  for (const token of tokensA) {
    if (tokensB.has(token)) overlap++
  }
  return overlap / Math.min(tokensA.size, tokensB.size) >= 0.5
}

function mergeMetadata(primary: RiverStation, secondary: RiverStation): void {
  if (!primary.mergedSources.includes(secondary.source)) {
    primary.mergedSources.push(secondary.source)
  }
  if (!primary.watershed && secondary.watershed) {
    primary.watershed = secondary.watershed
  }
  if (primary.debit === null && secondary.debit !== null) {
    primary.debit = secondary.debit
  }
  if (primary.trend === 'unknown' && secondary.trend !== 'unknown') {
    primary.trend = secondary.trend
  }
  if (primary.delta1h === null && secondary.delta1h !== null) {
    primary.delta1h = secondary.delta1h
  }
  if (primary.thresholds.siaga1 === null && secondary.thresholds.siaga1 !== null) {
    primary.thresholds = { ...secondary.thresholds }
  }
}

export function deduplicateStations(all: readonly RiverStation[]): RiverStation[] {
  const sorted = [...all].sort((a, b) => {
    if (a.online !== b.online) return a.online ? -1 : 1
    return SOURCE_META[b.source].priority - SOURCE_META[a.source].priority
  })

  const kept: RiverStation[] = []

  for (const candidate of sorted) {
    const existing = kept.find(item => {
      if (item.unit !== candidate.unit) return false
      if (item.source === candidate.source) return false
      const dist = haversineMeters(item.lat, item.lng, candidate.lat, candidate.lng)
      if (dist <= 90) return true
      return dist <= 250 && sharesCoreName(item.name, candidate.name)
    })

    if (!existing) {
      kept.push({
        ...candidate,
        mergedSources: [...candidate.mergedSources],
        thresholds: { ...candidate.thresholds },
        history: [...candidate.history]
      })
      continue
    }

    mergeMetadata(existing, candidate)
  }

  return kept
}
