import type { Pjt2Category, Pjt2Reading } from '../../shared/types/river'

interface TargetSpec {
  id: string
  matchLocation: string
  matchMetric?: string
  displayName: string
  category: Pjt2Category
  order: number
}

const JABODETABEK_TARGETS: readonly TargetSpec[] = [
  { id: 'pjt2-pam-pejompongan', matchLocation: 'PEJOMPONGAN', displayName: 'IPA Pejompongan', category: 'pam', order: 1 },
  { id: 'pjt2-pam-buaran', matchLocation: 'BUARAN', displayName: 'IPA Buaran', category: 'pam', order: 2 },
  { id: 'pjt2-pam-pulogadung', matchLocation: 'PULO GADUNG', displayName: 'IPA Pulo Gadung', category: 'pam', order: 3 },
  { id: 'pjt2-weir-bekasi', matchLocation: 'BENDUNG BEKASI', displayName: 'Bendung Bekasi', category: 'weir', order: 4 },
  { id: 'pjt2-weir-cikarang', matchLocation: 'BENDUNG CIKARANG', displayName: 'Bendung Cikarang', category: 'weir', order: 5 },
  {
    id: 'pjt2-weir-tarum-barat',
    matchLocation: 'BENDUNG CURUG',
    matchMetric: 'tarum barat',
    displayName: 'Tarum Barat (Curug)',
    category: 'weir',
    order: 6
  }
]

function stripTags(raw: string): string {
  return raw
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function extractDivClass(block: string, className: string): string {
  const re = new RegExp(`<div\\s+class="${className}"[^>]*>([\\s\\S]*?)<\\/div>`, 'i')
  const match = re.exec(block)
  return match ? stripTags(match[1]) : ''
}

export function parsePjt2HidrologiHtml(html: string): Pjt2Reading[] {
  const cardSplit = html.split(/<div\s+class="hidro-card[^"]*"/i)
  if (cardSplit.length <= 1) return []

  const found = new Map<string, { reading: Pjt2Reading; order: number }>()

  for (let i = 1; i < cardSplit.length; i++) {
    const chunk = cardSplit[i].slice(0, 1200)
    const locationRaw = extractDivClass(chunk, 'hidro-location').toUpperCase()
    if (!locationRaw) continue

    const metricRaw = extractDivClass(chunk, 'hidro-periodic')
    const unitRaw = extractDivClass(chunk, 'hidro-unit') || 'm³/s'
    const valStr = extractDivClass(chunk, 'hidro-value').replace(',', '.')
    const value = Number(valStr)
    if (!Number.isFinite(value)) continue

    const spec = JABODETABEK_TARGETS.find(t => {
      if (t.matchLocation !== locationRaw) return false
      if (t.matchMetric && !metricRaw.toLowerCase().includes(t.matchMetric)) return false
      return true
    })
    if (!spec) continue

    const timestampLabel = extractDivClass(chunk, 'hidro-timestamp') || null

    found.set(spec.id, {
      order: spec.order,
      reading: {
        id: spec.id,
        location: spec.displayName,
        metric: metricRaw || 'Debit',
        value: Math.round(value * 1000) / 1000,
        unit: unitRaw,
        category: spec.category,
        timestampLabel
      }
    })
  }

  return Array.from(found.values())
    .sort((a, b) => a.order - b.order)
    .map(entry => entry.reading)
}

export function computeTotalPamDebit(readings: readonly Pjt2Reading[]): number {
  const sum = readings
    .filter(r => r.category === 'pam')
    .reduce((acc, r) => acc + r.value, 0)
  return Math.round(sum * 100) / 100
}
