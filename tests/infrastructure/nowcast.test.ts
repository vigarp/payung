import { describe, expect, it, vi } from 'vitest'
import { NowcastMonitorService } from '../../server/application/nowcastMonitor.service'
import type { AlertNotifierPort, HttpClientPort, NowcastSourcePort } from '../../server/domain/ports'
import { BmkgNowcastAdapter } from '../../server/infrastructure/sources/bmkgNowcast.adapter'
import type { NowcastAlert } from '../../shared/types/river'

function makeAlert(id: string): NowcastAlert {
  return {
    id,
    headline: `Hujan Lebat di Jakarta (${id})`,
    event: 'Hujan Lebat dan Petir',
    severity: 'Moderate',
    areaDesc: 'DKI Jakarta',
    description: 'Hujan lebat di Jakarta Selatan.',
    effectiveAt: '2026-12-31T11:30:00+07:00',
    expiresAt: '2026-12-31T14:30:00+07:00',
    sourceUrl: 'https://www.bmkg.go.id/alerts/nowcast/id/CJK1_alert.xml',
    polygons: [[[106.8, -6.2], [106.85, -6.2], [106.85, -6.25], [106.8, -6.2]]]
  }
}

describe('BmkgNowcastAdapter & NowcastMonitorService', () => {
  it('fetches RSS and CAP XML through HttpClientPort and handles partial CAP failures', async () => {
    const rss = `<rss><channel>
      <item><title>Hujan di Jakarta</title><link>https://www.bmkg.go.id/alerts/nowcast/id/ok.xml</link></item>
      <item><title>Hujan di Banten</title><link>https://www.bmkg.go.id/alerts/nowcast/id/fail.xml</link></item>
    </channel></rss>`

    const capOk = `<alert><identifier>ok-1</identifier><info>
      <expires>2026-12-31T14:30:00+07:00</expires>
      <headline>Hujan Lebat di Jakarta</headline>
      <description>Hujan di Tebet.</description>
      <area><areaDesc>DKI Jakarta</areaDesc><polygon>-6.22,106.85 -6.23,106.86 -6.24,106.84 -6.22,106.85</polygon></area>
    </info></alert>`

    const http: HttpClientPort = {
      getText: vi.fn(async (url: string) => {
        if (url.endsWith('rss.xml')) return rss
        if (url.endsWith('ok.xml')) return capOk
        throw new Error('HTTP 500')
      }),
      getJson: vi.fn()
    }

    const adapter = new BmkgNowcastAdapter(http, () => Date.parse('2026-12-31T12:00:00+07:00'))
    const alerts = await adapter.fetchAlerts()
    expect(alerts).toHaveLength(1)
    expect(alerts[0].id).toBe('ok-1')

    // Empty RSS returns []
    const emptyHttp: HttpClientPort = {
      getText: vi.fn(async () => '<rss><channel></channel></rss>'),
      getJson: vi.fn()
    }
    expect(await new BmkgNowcastAdapter(emptyHttp).fetchAlerts()).toEqual([])
  })

  it('seeds baseline on cold boot, notifies Telegram only for new alerts, rate-limits, and falls back on error', async () => {
    let clock = Date.parse('2026-12-31T12:00:00+07:00')
    let currentAlerts: NowcastAlert[] = [makeAlert('existing-1')]
    let shouldFail = false

    const source: NowcastSourcePort = {
      fetchAlerts: vi.fn(async () => {
        if (shouldFail) throw new Error('BMKG timeout')
        return currentAlerts
      })
    }
    const notifier: AlertNotifierPort = {
      isEnabled: () => true,
      sendMessage: vi.fn(async () => undefined)
    }

    const svc = new NowcastMonitorService(source, {
      minRefreshIntervalMs: 60_000,
      notifier,
      now: () => clock
    })

    // Cold boot: baseline seeded, no Telegram notification
    const snap1 = await svc.getSnapshot()
    expect(snap1.activeCount).toBe(1)
    expect(notifier.sendMessage).not.toHaveBeenCalled()

    // Rate-limited
    clock += 10_000
    expect(await svc.refresh(false)).toBe(snap1)

    // New alert appears -> notifies Telegram once
    clock += 120_000
    currentAlerts = [makeAlert('existing-1'), makeAlert('new-2')]
    const snap2 = await svc.refresh(false)
    expect(snap2.activeCount).toBe(2)
    expect(notifier.sendMessage).toHaveBeenCalledTimes(1)
    expect(notifier.sendMessage).toHaveBeenCalledWith(expect.stringContaining('new-2'))

    // Same alerts on next poll -> no duplicate Telegram notification
    clock += 120_000
    await svc.refresh(false)
    expect(notifier.sendMessage).toHaveBeenCalledTimes(1)

    // Telegram send failure is caught gracefully without breaking snapshot
    vi.mocked(notifier.sendMessage).mockRejectedValueOnce(new Error('Telegram 502'))
    clock += 120_000
    currentAlerts = [makeAlert('existing-1'), makeAlert('new-3')]
    const snap3 = await svc.refresh(false)
    expect(snap3.activeCount).toBe(2)

    // Upstream failure preserves last snapshot
    clock += 120_000
    shouldFail = true
    const fallback = await svc.refresh(false)
    expect(fallback.activeCount).toBe(2)

    // Cold-start failure returns empty
    const coldFail = new NowcastMonitorService(source, { now: () => clock })
    expect((await coldFail.getSnapshot()).alerts).toEqual([])
  })
})
