import { describe, expect, it, vi } from 'vitest'
import type { HttpClientPort } from '../../server/domain/ports'
import {
  BbwsSourceAdapter,
  normalizeBbwsMarkers,
  parseFirstPipeNumber
} from '../../server/infrastructure/sources/bbws.adapter'
import { DsdaSourceAdapter, parseDsdaHtml } from '../../server/infrastructure/sources/dsda.adapter'
import {
  EwsCilicisSourceAdapter,
  normalizeEwsAwlr
} from '../../server/infrastructure/sources/ewscilicis.adapter'
import { EwsGeoJsonAdapter } from '../../server/infrastructure/sources/geojson.adapter'

describe('Upstream source adapters', () => {
  it('parses DSDA HTML including negative TMA, entities, duplicates, and out-of-bounds', async () => {
    const html = `
      <td onclick="ShowPopup(&#39;Bendung Katulampa 2&#39;,&#39;210&#39;,&#39;2000&#39;,&#39;1500&#39;,&#39;800&#39;,&#39;-6.633167,106.836806,Bendung Katulampa 2,210,Status : Normal,116&#39;,&#39;Proses Pemetaan&#39;)"></td>
      <td onclick="ShowPopup(&#39;Bendung Katulampa 2&#39;,&#39;210&#39;,&#39;2000&#39;,&#39;1500&#39;,&#39;800&#39;,&#39;-6.633167,106.836806,Bendung Katulampa 2,210,Status : Normal,116&#39;,&#39;Proses Pemetaan&#39;)"></td>
      <td onclick="ShowPopup(&#39;Rumah Pompa Pluit 1&#39;,&#39;-1600&#39;,&#39;450&#39;,&#39;0&#39;,&#39;-500&#39;,&#39;-6.109552,106.797342,Pluit,-1600,Status : Siaga 3,167&#39;,&#39;Penjaringan, Pluit&#39;)"></td>
      <td onclick="ShowPopup(&#39;Luar Jabodetabek&#39;,&#39;100&#39;,&#39;200&#39;,&#39;150&#39;,&#39;100&#39;,&#39;-7.5,110.4,Solo,100,Status : Normal,999&#39;,&#39;&#39;)"></td>
    `
    const parsed = parseDsdaHtml(html, '2026-12-29T09:00:00Z')
    expect(parsed).toHaveLength(2)
    expect(parsed[0]).toMatchObject({
      id: 'dsda-116',
      value: 21,
      unit: 'cm',
      status: 'normal',
      affectedAreas: null
    })
    expect(parsed[1]).toMatchObject({
      id: 'dsda-167',
      value: -160,
      status: 'siaga3',
      affectedAreas: 'Penjaringan, Pluit'
    })

    const http: HttpClientPort = {
      getText: vi.fn().mockResolvedValue(html),
      getJson: vi.fn()
    }
    const adapter = new DsdaSourceAdapter(http)
    expect((await adapter.fetchStations())).toHaveLength(2)
  })

  it('normalizes EWS Ciliwung-Cisadane AWLR rows (m -> cm, mdpl, trends, WIB timestamps)', async () => {
    const rows = [
      {
        id: 'ciawi-1',
        name: 'PDA OUTLET BENDUNGAN CIAWI',
        watershed_name: 'DAS CILIWUNG',
        latitude: -6.65869,
        longitude: 106.875248,
        regency_name: 'KABUPATEN BOGOR',
        district_name: 'CIAWI',
        unit_display: 'm',
        siaga1: 6.0,
        siaga2: 5.0,
        siaga3: 4.0,
        water_level: 0.5,
        debit: 3.456,
        change_value: 0.05,
        change_status: 'up',
        warning_status: '0',
        reading_at: '2026-12-29T15:25:00',
        status: 'online'
      },
      {
        id: 'elev-1',
        name: 'POS CILEUNGSI',
        latitude: -6.453,
        longitude: 106.924,
        unit_display: 'mdpl',
        water_level: 63.31,
        change_status: 'down',
        reading_at: '2026-12-29T15:25:00Z',
        status: 'online'
      },
      {
        id: 'const-1',
        name: 'POS KONSTAN',
        latitude: -6.25,
        longitude: 106.85,
        unit_display: 'm',
        water_level: 1.2,
        change_status: 'const',
        status: 'online'
      },
      {
        id: 'out-1',
        name: 'POS LUAR',
        latitude: -8.0,
        longitude: 112.0,
        water_level: 1.0,
        status: 'online'
      }
    ]

    const stations = normalizeEwsAwlr(rows)
    expect(stations).toHaveLength(3)
    expect(stations[0]).toMatchObject({
      id: 'ews-ciawi-1',
      name: 'PDA Outlet Bendungan Ciawi',
      value: 50,
      unit: 'cm',
      debit: 3.46,
      trend: 'up',
      delta1h: 5,
      readingAt: '2026-12-29T15:25:00+07:00'
    })
    expect(stations[1]).toMatchObject({
      value: 63.3,
      unit: 'mdpl',
      trend: 'down',
      readingAt: '2026-12-29T15:25:00Z'
    })
    expect(stations[2].trend).toBe('const')

    const http: HttpClientPort = {
      getText: vi.fn(),
      getJson: vi.fn().mockResolvedValue({ response: rows })
    }
    const adapter = new EwsCilicisSourceAdapter(http)
    expect(await adapter.fetchStations()).toHaveLength(3)
  })

  it('normalizes BBWS Higertech markers and parses pipe-delimited readings', async () => {
    expect(parseFirstPipeNumber('0.24|||')).toBe(0.24)
    expect(parseFirstPipeNumber(1.5)).toBe(1.5)
    expect(parseFirstPipeNumber('|||')).toBeNull()
    expect(parseFirstPipeNumber(null)).toBeNull()

    const rows = [
      {
        id: '1',
        type: 'AWLR',
        name: 'POS AWLR CILEUNGSI',
        slug: 'cileungsi',
        latitude: -6.453,
        longitude: 106.924,
        unit: 'mdpl',
        lastReading: '2026-12-29T15:30:00Z',
        lastData: '63.31||63.31|',
        deviceStatus: 'online'
      },
      {
        id: '2',
        type: 'AWLR_ARR',
        name: 'POS AWLR DAN ARR INLET SUDETAN',
        slug: 'inlet-sudetan',
        latitude: -6.233,
        longitude: 106.865,
        unit: 'm',
        lastReading: '2026-12-29T15:30:00Z',
        lastData: '0.9||0',
        deviceStatus: 'online'
      },
      {
        id: '3',
        type: 'AWLR',
        name: 'POS AWLR CIBONGAS',
        latitude: -6.557,
        longitude: 106.868,
        unit: 'mdpl',
        lastData: '|||',
        deviceStatus: 'offline'
      },
      {
        id: '4',
        type: 'ARR', // Rain-only -> ignored in river v1
        name: 'POS ARR ANCOL',
        latitude: -6.126,
        longitude: 106.851,
        lastData: 0,
        deviceStatus: 'online'
      }
    ]

    const stations = normalizeBbwsMarkers(rows)
    expect(stations).toHaveLength(3)
    expect(stations[0]).toMatchObject({ id: 'bbws-cileungsi', value: 63.3, unit: 'mdpl', online: true })
    expect(stations[1]).toMatchObject({ id: 'bbws-inlet-sudetan', value: 90, unit: 'cm', online: true })
    expect(stations[2]).toMatchObject({ id: 'bbws-3', value: null, online: false, status: 'offline' })

    const http: HttpClientPort = {
      getText: vi.fn(),
      getJson: vi.fn().mockResolvedValue(rows)
    }
    const adapter = new BbwsSourceAdapter(http)
    expect(await adapter.fetchStations()).toHaveLength(3)
  })

  it('fetches GeoJSON layers via EwsGeoJsonAdapter', async () => {
    const http: HttpClientPort = {
      getText: vi.fn(),
      getJson: vi.fn().mockResolvedValue({ type: 'FeatureCollection', features: [] })
    }
    const adapter = new EwsGeoJsonAdapter(http)
    expect(await adapter.fetchLayer('rivers')).toEqual({ type: 'FeatureCollection', features: [] })
    expect(await adapter.fetchLayer('watersheds')).toEqual({ type: 'FeatureCollection', features: [] })
  })
})
