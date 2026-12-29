import type { AlertLevel, RiverThresholds } from '../../shared/types/river'

export const STATUS_SEVERITY: Readonly<Record<AlertLevel, number>> = Object.freeze({
  siaga1: 4,
  siaga2: 3,
  siaga3: 2,
  normal: 1,
  offline: 0
})

export const STATUS_LABELS: Readonly<Record<AlertLevel, string>> = Object.freeze({
  siaga1: 'Siaga 1',
  siaga2: 'Siaga 2',
  siaga3: 'Siaga 3',
  normal: 'Normal',
  offline: 'Offline'
})

export function classifyFromThresholds(
  value: number | null,
  thresholds: RiverThresholds
): AlertLevel | null {
  if (value === null) return null
  if (thresholds.siaga1 !== null && thresholds.siaga1 > 0 && value >= thresholds.siaga1) {
    return 'siaga1'
  }
  if (thresholds.siaga2 !== null && thresholds.siaga2 > 0 && value >= thresholds.siaga2) {
    return 'siaga2'
  }
  if (thresholds.siaga3 !== null && thresholds.siaga3 > 0 && value >= thresholds.siaga3) {
    return 'siaga3'
  }
  return null
}

export function classifyDsdaStatus(
  rawStatus: string,
  valueCm: number | null,
  thresholds: RiverThresholds
): { status: AlertLevel; label: string } {
  const lower = rawStatus.toLowerCase()
  if (lower.includes('siaga 1') || lower.includes('awas')) {
    return { status: 'siaga1', label: STATUS_LABELS.siaga1 }
  }
  if (lower.includes('siaga 2')) {
    return { status: 'siaga2', label: STATUS_LABELS.siaga2 }
  }
  if (lower.includes('siaga 3') || lower.includes('waspada')) {
    return { status: 'siaga3', label: STATUS_LABELS.siaga3 }
  }
  if (lower.includes('normal')) {
    return { status: 'normal', label: STATUS_LABELS.normal }
  }

  const fromThreshold = classifyFromThresholds(valueCm, thresholds)
  if (fromThreshold) {
    return { status: fromThreshold, label: STATUS_LABELS[fromThreshold] }
  }
  return { status: 'normal', label: STATUS_LABELS.normal }
}

export function classifyEwsStatus(
  online: boolean,
  warningStatus: string | number | null | undefined,
  value: number | null,
  thresholds: RiverThresholds
): { status: AlertLevel; label: string } {
  if (!online || value === null) {
    return { status: 'offline', label: STATUS_LABELS.offline }
  }

  const fromThreshold = classifyFromThresholds(value, thresholds)
  if (fromThreshold) {
    return { status: fromThreshold, label: STATUS_LABELS[fromThreshold] }
  }

  const ws = String(warningStatus ?? '0')
  if (ws === '3') return { status: 'siaga1', label: STATUS_LABELS.siaga1 }
  if (ws === '2') return { status: 'siaga2', label: STATUS_LABELS.siaga2 }
  if (ws === '1') return { status: 'siaga3', label: STATUS_LABELS.siaga3 }

  return { status: 'normal', label: STATUS_LABELS.normal }
}
