import { describe, expect, it } from 'vitest'
import { classifyAqi, normalizeWaqiBounds } from '../../server/domain/airQuality'

describe('airQuality domain logic', () => {
  it('classifies US AQI levels accurately across all bands', () => {
    expect(classifyAqi(null)).toEqual({ category: 'unknown', label: 'Offline' })
    expect(classifyAqi(-5)).toEqual({ category: 'unknown', label: 'Offline' })
    expect(classifyAqi(34)).toEqual({ category: 'good', label: 'Baik' })
    expect(classifyAqi(80)).toEqual({ category: 'moderate', label: 'Sedang' })
    expect(classifyAqi(133)).toEqual({ category: 'sensitive', label: 'Sensitif' })
    expect(classifyAqi(175)).toEqual({ category: 'unhealthy', label: 'Tidak Sehat' })
    expect(classifyAqi(250)).toEqual({ category: 'very_unhealthy', label: 'Sangat Tidak Sehat' })
    expect(classifyAqi(323)).toEqual({ category: 'hazardous', label: 'Berbahaya' })
  })

  it('normalizes WAQI bounds payload, filters Jabodetabek, deduplicates, and sorts worst AQI first', () => {
    expect(normalizeWaqiBounds(null)).toEqual([])
    expect(normalizeWaqiBounds({ status: 'error', data: 'Invalid key' })).toEqual([])

    const stations = normalizeWaqiBounds({
      status: 'ok',
      data: [
        null,
        {
          uid: -416842,
          lat: -6.2155,
          lon: 106.803,
          aqi: '34',
          station: { name: 'Jakarta   GBK', time: '2026-12-31T13:00:00Z' }
        },
        {
          uid: -416842, // duplicate uid
          lat: -6.2155,
          lon: 106.803,
          aqi: '34',
          station: { name: 'Jakarta GBK', time: '2026-12-31T13:00:00Z' }
        },
        {
          uid: -416833,
          lat: -6.5727,
          lon: 106.792,
          aqi: 323,
          station: { name: 'Kota Bogor Tanah Sereal', time: '2026-12-31T13:00:00Z' }
        },
        {
          uid: -531565,
          lat: -6.2338,
          lon: 106.877,
          aqi: '-',
          station: { name: 'Jakarta Timur Kebon Nanas', time: '' }
        },
        {
          uid: -531566,
          lat: -6.25,
          lon: 106.81,
          aqi: { invalid: true },
          station: { name: '   ' }
        },
        {
          uid: -416843,
          lat: -6.22,
          lon: 106.82,
          aqi: 34,
          station: { name: 'Alpha Station', time: '2026-12-31T13:00:00Z' }
        },
        {
          uid: -999,
          lat: -7.8,
          lon: 110.4,
          aqi: '150',
          station: { name: 'Outside Jabodetabek' }
        }
      ]
    })

    expect(stations).toHaveLength(5)
    expect(stations[0]).toMatchObject({
      id: 'waqi--416833',
      name: 'Kota Bogor Tanah Sereal',
      aqi: 323,
      category: 'hazardous'
    })
    expect(stations[1]).toMatchObject({
      id: 'waqi--416843',
      name: 'Alpha Station',
      aqi: 34,
      category: 'good'
    })
    expect(stations[2]).toMatchObject({
      id: 'waqi--416842',
      name: 'Jakarta GBK',
      aqi: 34,
      category: 'good'
    })
    expect(stations[3]).toMatchObject({
      id: 'waqi--531565',
      aqi: null,
      category: 'unknown',
      readingAt: null
    })
    expect(stations[4]).toMatchObject({
      id: 'waqi--531566',
      name: 'Stasiun -531566',
      aqi: null
    })
  })
})
