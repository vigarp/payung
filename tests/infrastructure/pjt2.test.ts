import { describe, expect, it, vi } from 'vitest'
import { Pjt2MonitorService } from '../../server/application/pjt2Monitor.service'
import { computeTotalPamDebit, parsePjt2HidrologiHtml } from '../../server/domain/pjt2'
import type { HttpClientPort, Pjt2SourcePort } from '../../server/domain/ports'
import { Pjt2HidrologiAdapter } from '../../server/infrastructure/sources/pjt2.adapter'

const SAMPLE_HTML = `
<div class="hidro-card status-">
  <div class="hidro-value"> 45 </div>
  <div class="hidro-unit">m³/s</div>
  <div class="hidro-location">BENDUNG CURUG</div>
  <div class="hidro-periodic">Tarum Timur</div>
  <div class="hidro-timestamp">29 Desember, 15:00 WIB</div>
</div>
<div class="hidro-card status-">
  <div class="hidro-value"> 53.93 </div>
  <div class="hidro-unit">m³/s</div>
  <div class="hidro-location">BENDUNG CURUG</div>
  <div class="hidro-periodic">Tarum Barat</div>
  <div class="hidro-timestamp"><i class="fa fa-clock-o"></i> 29 Desember, 15:00 WIB</div>
</div>
<div class="hidro-card status-">
  <div class="hidro-value"> 7.09 </div>
  <div class="hidro-unit">m³/s</div>
  <div class="hidro-location">BENDUNG BEKASI</div>
  <div class="hidro-periodic">Limpasan</div>
  <div class="hidro-timestamp">29 Desember, 15:00 WIB</div>
</div>
<div class="hidro-card status-">
  <div class="hidro-value"> 13.79 </div>
  <div class="hidro-unit">m³/s</div>
  <div class="hidro-location">BENDUNG CIKARANG</div>
  <div class="hidro-periodic">Limpasan</div>
  <div class="hidro-timestamp">29 Desember, 14:00 WIB</div>
</div>
<div class="hidro-card status-">
  <div class="hidro-value"> 4.157 </div>
  <div class="hidro-unit">m³/s</div>
  <div class="hidro-location">PULO GADUNG</div>
  <div class="hidro-periodic">Debit</div>
  <div class="hidro-timestamp">29 Desember, 15:00 WIB</div>
</div>
<div class="hidro-card status-">
  <div class="hidro-value"> 5.342 </div>
  <div class="hidro-unit">m³/s</div>
  <div class="hidro-location">BUARAN</div>
  <div class="hidro-periodic">Total Debit</div>
  <div class="hidro-timestamp">29 Desember, 15:00 WIB</div>
</div>
<div class="hidro-card status-">
  <div class="hidro-value"> 6.179 </div>
  <div class="hidro-unit">m³/s</div>
  <div class="hidro-location">PEJOMPONGAN</div>
  <div class="hidro-periodic">Total Debit</div>
  <div class="hidro-timestamp">29 Desember, 12:00 WIB</div>
</div>
<div class="hidro-card status-">
  <div class="hidro-value"> invalid </div>
  <div class="hidro-location">BENDUNG BEKASI</div>
</div>
<div class="hidro-card status-">
  <div class="hidro-value"> 10 </div>
</div>
`

describe('PJT II Hidrologi domain, adapter & service', () => {
  it('parses only Jabodetabek PAM DKI & Bekasi/Tarum Barat cards and computes total PAM debit', async () => {
    expect(parsePjt2HidrologiHtml('<html></html>')).toEqual([])

    const readings = parsePjt2HidrologiHtml(SAMPLE_HTML)
    expect(readings).toHaveLength(6)
    expect(readings.map(r => r.id)).toEqual([
      'pjt2-pam-pejompongan',
      'pjt2-pam-buaran',
      'pjt2-pam-pulogadung',
      'pjt2-weir-bekasi',
      'pjt2-weir-cikarang',
      'pjt2-weir-tarum-barat'
    ])
    expect(readings[0]).toMatchObject({ location: 'IPA Pejompongan', value: 6.179, category: 'pam' })
    expect(readings[5]).toMatchObject({ location: 'Tarum Barat (Curug)', value: 53.93, category: 'weir' })
    expect(computeTotalPamDebit(readings)).toBe(15.68)

    const http: HttpClientPort = {
      getText: vi.fn(async () => SAMPLE_HTML),
      getJson: vi.fn()
    }
    const adapter = new Pjt2HidrologiAdapter(http)
    expect(await adapter.fetchReadings()).toHaveLength(6)
  })

  it('caches, rate-limits, and falls back gracefully in Pjt2MonitorService', async () => {
    let clock = 50_000
    let shouldFail = false

    const source: Pjt2SourcePort = {
      fetchReadings: vi.fn(async () => {
        if (shouldFail) throw new Error('PJT2 down')
        return parsePjt2HidrologiHtml(SAMPLE_HTML)
      })
    }

    const svc = new Pjt2MonitorService(source, { minRefreshIntervalMs: 60_000, now: () => clock })
    const snap1 = await svc.getSnapshot()
    expect(snap1.totalPamDebit).toBe(15.68)
    expect(snap1.readings).toHaveLength(6)

    // Rate-limited
    clock += 10_000
    expect(await svc.refresh(false)).toBe(snap1)
    expect(source.fetchReadings).toHaveBeenCalledTimes(1)

    // Failure preserves cached snapshot
    clock += 120_000
    shouldFail = true
    expect(await svc.refresh(false)).toBe(snap1)

    // Cold-start failure returns empty
    const cold = new Pjt2MonitorService(source, { now: () => clock })
    const empty = await cold.getSnapshot()
    expect(empty.readings).toEqual([])
    expect(empty.totalPamDebit).toBe(0)
  })
})
