import type { AlertLevel, RiverStation, WaterUnit } from '../../shared/types/river'
import { STATUS_LABELS, STATUS_SEVERITY } from './alertLevel'

export type TransitionDirection = 'escalated' | 'recovered'

export interface AlertTransition {
  stationId: string
  stationName: string
  watershed: string | null
  previousStatus: AlertLevel
  currentStatus: AlertLevel
  previousLabel: string
  currentLabel: string
  value: number
  unit: WaterUnit
  direction: TransitionDirection
  readingAt: string | null
}

export interface TransitionOptions {
  cooldownMs?: number
  maxPlausibleJumpCm?: number
}

const DEFAULT_COOLDOWN_MS = 30 * 60 * 1000
const DEFAULT_MAX_JUMP_CM = 200

function isAlertStatus(status: AlertLevel): boolean {
  return status === 'siaga1' || status === 'siaga2' || status === 'siaga3'
}

export function isPlausibleJump(prev: RiverStation, curr: RiverStation, maxJumpCm: number): boolean {
  if (curr.unit !== 'cm' || prev.unit !== 'cm') return true
  if (prev.value === null || curr.value === null) return true
  return Math.abs(curr.value - prev.value) < maxJumpCm
}

/**
 * Detects meaningful alert level transitions between two snapshots while:
 * - Staying silent on cold boot (empty previous list)
 * - Filtering hardware sensor glitch spikes (>= 200 cm single-interval jump)
 * - Enforcing per-station cooldown (bypassed for escalations to higher severity)
 */
export function detectAlertTransitions(
  previousStations: readonly RiverStation[],
  currentStations: readonly RiverStation[],
  lastNotifiedAt: Map<string, number>,
  nowMs: number,
  options: TransitionOptions = {}
): AlertTransition[] {
  if (previousStations.length === 0) return []

  const cooldownMs = options.cooldownMs ?? DEFAULT_COOLDOWN_MS
  const maxJumpCm = options.maxPlausibleJumpCm ?? DEFAULT_MAX_JUMP_CM

  const prevById = new Map<string, RiverStation>()
  for (const st of previousStations) {
    prevById.set(st.id, st)
  }

  const transitions: AlertTransition[] = []

  for (const curr of currentStations) {
    if (!curr.online || curr.value === null) continue
    const prev = prevById.get(curr.id)
    if (!prev || !prev.online) continue
    if (prev.status === curr.status) continue

    // Ignore physically impossible ultrasonic/radar sensor spikes
    if (!isPlausibleJump(prev, curr, maxJumpCm)) continue

    const prevSev = STATUS_SEVERITY[prev.status]
    const currSev = STATUS_SEVERITY[curr.status]

    let direction: TransitionDirection | null = null
    if (currSev > prevSev && isAlertStatus(curr.status)) {
      direction = 'escalated'
    } else if (currSev < prevSev && isAlertStatus(prev.status) && curr.status !== 'offline') {
      direction = 'recovered'
    }

    if (!direction) continue

    const lastSent = lastNotifiedAt.get(curr.id) ?? 0
    const inCooldown = nowMs - lastSent < cooldownMs
    const isCriticalEscalation = direction === 'escalated' && currSev >= STATUS_SEVERITY.siaga2

    if (inCooldown && !isCriticalEscalation) continue

    lastNotifiedAt.set(curr.id, nowMs)
    transitions.push({
      stationId: curr.id,
      stationName: curr.name,
      watershed: curr.watershed,
      previousStatus: prev.status,
      currentStatus: curr.status,
      previousLabel: STATUS_LABELS[prev.status],
      currentLabel: STATUS_LABELS[curr.status],
      value: curr.value,
      unit: curr.unit,
      direction,
      readingAt: curr.readingAt
    })
  }

  return transitions.sort(
    (a, b) => STATUS_SEVERITY[b.currentStatus] - STATUS_SEVERITY[a.currentStatus]
  )
}

export function escapeTelegramHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

function statusEmoji(status: AlertLevel, direction: TransitionDirection): string {
  if (direction === 'recovered' && status === 'normal') return '✅'
  switch (status) {
    case 'siaga1':
      return '🔴'
    case 'siaga2':
      return '🟠'
    case 'siaga3':
      return '🟡'
    default:
      return '🔵'
  }
}

function formatWibShort(iso: string | null): string {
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

export function formatTelegramAlertMessage(
  transitions: readonly AlertTransition[],
  publicUrl = 'https://payung.vigarp.web.id'
): string {
  const hasEscalation = transitions.some(t => t.direction === 'escalated')
  const header = hasEscalation
    ? '⚠️ <b>[Payung] Perubahan Status Siaga Sungai</b>'
    : '✅ <b>[Payung] Pembaruan Status Sungai</b>'

  const lines = transitions.map(t => {
    const emoji = statusEmoji(t.currentStatus, t.direction)
    const val = new Intl.NumberFormat('id-ID', {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1
    }).format(t.value)
    const timeStr = formatWibShort(t.readingAt)
    const meta = [t.watershed, timeStr].filter(Boolean).join(' · ')
    const metaLine = meta ? `\n   <i>${escapeTelegramHtml(meta)}</i>` : ''
    return `${emoji} <b>${escapeTelegramHtml(t.stationName)}</b>\n   ${escapeTelegramHtml(t.previousLabel)} → <b>${escapeTelegramHtml(t.currentLabel)}</b> (<code>${val} ${t.unit}</code>)${metaLine}`
  })

  return `${header}\n\n${lines.join('\n\n')}\n\n🔗 ${escapeTelegramHtml(publicUrl)}`
}
