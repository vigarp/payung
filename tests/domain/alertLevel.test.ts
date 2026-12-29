import { describe, expect, it } from 'vitest'
import {
  classifyDsdaStatus,
  classifyEwsStatus,
  classifyFromThresholds,
  STATUS_SEVERITY
} from '../../server/domain/alertLevel'

describe('alertLevel domain logic', () => {
  const thresholds = { siaga1: 300, siaga2: 200, siaga3: 150 }

  it('classifies from numeric thresholds accurately', () => {
    expect(classifyFromThresholds(null, thresholds)).toBeNull()
    expect(classifyFromThresholds(100, thresholds)).toBeNull()
    expect(classifyFromThresholds(150, thresholds)).toBe('siaga3')
    expect(classifyFromThresholds(220, thresholds)).toBe('siaga2')
    expect(classifyFromThresholds(350, thresholds)).toBe('siaga1')
    expect(classifyFromThresholds(50, { siaga1: null, siaga2: null, siaga3: null })).toBeNull()
  })

  it('classifies DSDA status strings and falls back to thresholds', () => {
    expect(classifyDsdaStatus('Status : Siaga 1', 50, thresholds)).toEqual({ status: 'siaga1', label: 'Siaga 1' })
    expect(classifyDsdaStatus('Awas', 50, thresholds)).toEqual({ status: 'siaga1', label: 'Siaga 1' })
    expect(classifyDsdaStatus('Status : Siaga 2', 50, thresholds)).toEqual({ status: 'siaga2', label: 'Siaga 2' })
    expect(classifyDsdaStatus('Status : Siaga 3', 50, thresholds)).toEqual({ status: 'siaga3', label: 'Siaga 3' })
    expect(classifyDsdaStatus('Waspada', 50, thresholds)).toEqual({ status: 'siaga3', label: 'Siaga 3' })
    expect(classifyDsdaStatus('Status : Normal', 50, thresholds)).toEqual({ status: 'normal', label: 'Normal' })
    expect(classifyDsdaStatus('', 210, thresholds)).toEqual({ status: 'siaga2', label: 'Siaga 2' })
    expect(classifyDsdaStatus('', 80, thresholds)).toEqual({ status: 'normal', label: 'Normal' })
  })

  it('classifies EWS status with offline, thresholds, and warning_status fallback', () => {
    expect(classifyEwsStatus(false, '3', 350, thresholds)).toEqual({ status: 'offline', label: 'Offline' })
    expect(classifyEwsStatus(true, '0', null, thresholds)).toEqual({ status: 'offline', label: 'Offline' })
    expect(classifyEwsStatus(true, '0', 310, thresholds)).toEqual({ status: 'siaga1', label: 'Siaga 1' })
    expect(classifyEwsStatus(true, '3', 50, thresholds)).toEqual({ status: 'siaga1', label: 'Siaga 1' })
    expect(classifyEwsStatus(true, '2', 50, thresholds)).toEqual({ status: 'siaga2', label: 'Siaga 2' })
    expect(classifyEwsStatus(true, '1', 50, thresholds)).toEqual({ status: 'siaga3', label: 'Siaga 3' })
    expect(classifyEwsStatus(true, '0', 50, thresholds)).toEqual({ status: 'normal', label: 'Normal' })
    expect(classifyEwsStatus(true, undefined, 50, thresholds)).toEqual({ status: 'normal', label: 'Normal' })
  })

  it('orders severity strictly from offline to siaga1', () => {
    expect(STATUS_SEVERITY.siaga1).toBeGreaterThan(STATUS_SEVERITY.siaga2)
    expect(STATUS_SEVERITY.siaga2).toBeGreaterThan(STATUS_SEVERITY.siaga3)
    expect(STATUS_SEVERITY.siaga3).toBeGreaterThan(STATUS_SEVERITY.normal)
    expect(STATUS_SEVERITY.normal).toBeGreaterThan(STATUS_SEVERITY.offline)
  })
})
