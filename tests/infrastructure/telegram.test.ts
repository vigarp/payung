import { describe, expect, it, vi } from 'vitest'
import { RiverMonitorService } from '../../server/application/riverMonitor.service'
import type { AlertNotifierPort, HistoryRepositoryPort, RiverSourcePort } from '../../server/domain/ports'
import { TelegramAlertNotifier } from '../../server/infrastructure/notifiers/telegram.notifier'
import type { RiverStation } from '../../shared/types/river'

function makeStation(overrides: Partial<RiverStation>): RiverStation {
  return {
    id: 'dsda-1',
    name: 'Katulampa',
    source: 'dsda',
    sourceLabel: 'DSDA DKI Jakarta',
    mergedSources: ['dsda'],
    lat: -6.633,
    lng: 106.836,
    value: 70,
    unit: 'cm',
    status: 'normal',
    statusLabel: 'Normal',
    online: true,
    thresholds: { siaga1: 200, siaga2: 150, siaga3: 80 },
    watershed: 'DAS Ciliwung',
    region: 'Bogor',
    debit: null,
    trend: 'const',
    delta1h: 0,
    affectedAreas: null,
    readingAt: '2026-12-29T13:00:00Z',
    history: [],
    ...overrides
  }
}

describe('TelegramAlertNotifier & RiverMonitorService integration', () => {
  it('stays disabled when token or chatId is missing and sends HTML when configured', async () => {
    const disabled = new TelegramAlertNotifier({ botToken: '', chatId: '' })
    expect(disabled.isEnabled()).toBe(false)
    await expect(disabled.sendMessage('ignored')).resolves.toBeUndefined()

    const okFetch = vi.fn().mockResolvedValue({ ok: true, status: 200 })
    const notifier = new TelegramAlertNotifier({
      botToken: '123456:FAKE_TOKEN',
      chatId: '1664563122',
      fetchImpl: okFetch as unknown as typeof fetch
    })
    expect(notifier.isEnabled()).toBe(true)
    await notifier.sendMessage('<b>Test</b>')
    expect(okFetch).toHaveBeenCalledWith(
      'https://api.telegram.org/bot123456:FAKE_TOKEN/sendMessage',
      expect.objectContaining({ method: 'POST', redirect: 'error' })
    )

    // Error must never leak botToken
    const errFetch = vi.fn().mockResolvedValue({ ok: false, status: 401 })
    const badNotifier = new TelegramAlertNotifier({
      botToken: 'SECRET_TOKEN_XYZ',
      chatId: '1664563122',
      fetchImpl: errFetch as unknown as typeof fetch
    })
    await expect(badNotifier.sendMessage('test')).rejects.toThrow(/HTTP 401/)
    try {
      await badNotifier.sendMessage('test')
    } catch (e) {
      expect(String(e)).not.toContain('SECRET_TOKEN_XYZ')
    }
  })

  it('triggers Telegram notification on RiverMonitorService status escalation', async () => {
    let clock = Date.parse('2026-12-29T13:00:00Z')
    let currentValue = 70
    let currentStatus: RiverStation['status'] = 'normal'
    let currentLabel = 'Normal'

    const source: RiverSourcePort = {
      id: 'dsda',
      label: 'DSDA DKI Jakarta',
      fetchStations: vi.fn(async () => [
        makeStation({ value: currentValue, status: currentStatus, statusLabel: currentLabel })
      ])
    }
    const historyRepo: HistoryRepositoryPort = {
      load: vi.fn(async () => ({})),
      save: vi.fn(async () => undefined)
    }
    const notifier: AlertNotifierPort = {
      isEnabled: () => true,
      sendMessage: vi.fn(async () => undefined)
    }

    const service = new RiverMonitorService([source], historyRepo, {
      notifier,
      now: () => clock
    })

    // First poll (cold boot): baseline only, no notification
    await service.refresh(true)
    expect(notifier.sendMessage).not.toHaveBeenCalled()

    // Second poll: escalates Normal -> Siaga 3 -> sends notification
    clock += 10 * 60 * 1000
    currentValue = 95
    currentStatus = 'siaga3'
    currentLabel = 'Siaga 3'

    await service.refresh(true)
    expect(notifier.sendMessage).toHaveBeenCalledTimes(1)
    expect(notifier.sendMessage).toHaveBeenCalledWith(expect.stringContaining('Katulampa'))
  })
})
