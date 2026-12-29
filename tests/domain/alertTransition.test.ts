import { describe, expect, it } from 'vitest'
import {
  detectAlertTransitions,
  escapeTelegramHtml,
  formatTelegramAlertMessage,
  isPlausibleJump
} from '../../server/domain/alertTransition'
import type { RiverStation } from '../../shared/types/river'

function makeStation(overrides: Partial<RiverStation>): RiverStation {
  return {
    id: 'dsda-1',
    name: 'P.A. Manggarai',
    source: 'dsda',
    sourceLabel: 'DSDA DKI Jakarta',
    mergedSources: ['dsda'],
    lat: -6.207,
    lng: 106.848,
    value: 540,
    unit: 'cm',
    status: 'normal',
    statusLabel: 'Normal',
    online: true,
    thresholds: { siaga1: 950, siaga2: 850, siaga3: 750 },
    watershed: 'DAS Ciliwung',
    region: 'Jakarta Selatan',
    debit: null,
    trend: 'const',
    delta1h: 0,
    affectedAreas: null,
    readingAt: '2026-12-29T13:00:00Z',
    history: [],
    ...overrides
  }
}

describe('alertTransition domain logic', () => {
  it('stays silent on cold boot and filters impossible sensor glitch spikes', () => {
    const cooldowns = new Map<string, number>()
    const now = Date.parse('2026-12-29T13:00:00Z')

    // Cold boot (empty previous)
    const curr = [makeStation({ id: 'a', status: 'siaga2', statusLabel: 'Siaga 2', value: 860 })]
    expect(detectAlertTransitions([], curr, cooldowns, now)).toEqual([])

    // Sensor glitch spike (e.g. Cipinang Hilir 54 cm -> 848 cm in 1 poll)
    const prevGlitch = [makeStation({ id: 'cipinang', value: 54, status: 'normal' })]
    const currGlitch = [makeStation({ id: 'cipinang', value: 848, status: 'siaga1', statusLabel: 'Siaga 1' })]
    expect(isPlausibleJump(prevGlitch[0], currGlitch[0], 200)).toBe(false)
    expect(detectAlertTransitions(prevGlitch, currGlitch, cooldowns, now)).toEqual([])
  })

  it('detects escalations and recoveries, enforces cooldown, and bypasses cooldown for critical Siaga 1-2', () => {
    const cooldowns = new Map<string, number>()
    const t0 = Date.parse('2026-12-29T13:00:00Z')

    const prev = [
      makeStation({ id: 's1', name: 'Katulampa', value: 70, status: 'normal' }),
      makeStation({ id: 's2', name: 'Pasar Ikan', value: 195, status: 'siaga3', statusLabel: 'Siaga 3' })
    ]
    const next1 = [
      makeStation({ id: 's1', name: 'Katulampa', value: 90, status: 'siaga3', statusLabel: 'Siaga 3' }),
      makeStation({ id: 's2', name: 'Pasar Ikan', value: 160, status: 'normal', statusLabel: 'Normal' })
    ]

    const events1 = detectAlertTransitions(prev, next1, cooldowns, t0)
    expect(events1).toHaveLength(2)
    expect(events1[0]).toMatchObject({ stationId: 's1', direction: 'escalated', currentStatus: 'siaga3' })
    expect(events1[1]).toMatchObject({ stationId: 's2', direction: 'recovered', currentStatus: 'normal' })

    // 10 min later (within 30m cooldown): flapping back to Normal is suppressed
    const t1 = t0 + 10 * 60 * 1000
    const nextFlap = [makeStation({ id: 's1', name: 'Katulampa', value: 75, status: 'normal' })]
    expect(detectAlertTransitions(next1, nextFlap, cooldowns, t1)).toEqual([])

    // But escalation to Siaga 2 bypasses cooldown immediately!
    const nextCritical = [makeStation({ id: 's1', name: 'Katulampa', value: 155, status: 'siaga2', statusLabel: 'Siaga 2' })]
    const criticalEvents = detectAlertTransitions(next1, nextCritical, cooldowns, t1)
    expect(criticalEvents).toHaveLength(1)
    expect(criticalEvents[0]).toMatchObject({ stationId: 's1', currentStatus: 'siaga2', direction: 'escalated' })
  })

  it('formats escaped Telegram HTML messages for escalations and recoveries', () => {
    expect(escapeTelegramHtml('A < B & C > D')).toBe('A &lt; B &amp; C &gt; D')

    const escalationMsg = formatTelegramAlertMessage([
      {
        stationId: 's1',
        stationName: 'P.A. <Manggarai>',
        watershed: 'DAS Ciliwung',
        previousStatus: 'siaga2',
        currentStatus: 'siaga1',
        previousLabel: 'Siaga 2',
        currentLabel: 'Siaga 1',
        value: 960,
        unit: 'cm',
        direction: 'escalated',
        readingAt: '2026-12-29T13:00:00Z'
      }
    ])
    expect(escalationMsg).toContain('🔴')
    expect(escalationMsg).toContain('P.A. &lt;Manggarai&gt;')
    expect(escalationMsg).toContain('Siaga 2 → <b>Siaga 1</b>')
    expect(escalationMsg).toContain('960,0 cm')
    expect(escalationMsg).toContain('https://payung.vigarp.web.id')

    const recoveryMsg = formatTelegramAlertMessage([
      {
        stationId: 's2',
        stationName: 'Pasar Ikan',
        watershed: null,
        previousStatus: 'siaga3',
        currentStatus: 'normal',
        previousLabel: 'Siaga 3',
        currentLabel: 'Normal',
        value: 160,
        unit: 'cm',
        direction: 'recovered',
        readingAt: null
      }
    ])
    expect(recoveryMsg).toContain('✅')
    expect(recoveryMsg).toContain('Pembaruan Status Sungai')
  })
})
