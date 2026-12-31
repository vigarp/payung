import { describe, expect, it } from 'vitest'
import { parsePetaBencanaTopoJson } from '../../server/domain/floods'
import {
  classifyRainIntensity,
  mergeRainStations,
  normalizeBbwsArr,
  normalizeEwsArr
} from '../../server/domain/rainfall'

describe('rainfall domain logic', () => {
  it('classifies rainfall intensity accurately', () => {
    expect(classifyRainIntensity(25, '')).toEqual({ intensity: 'extreme', label: 'Sangat Lebat' })
    expect(classifyRainIntensity(12, '')).toEqual({ intensity: 'heavy', label: 'Hujan Lebat' })
    expect(classifyRainIntensity(6, '')).toEqual({ intensity: 'moderate', label: 'Hujan Sedang' })
    expect(classifyRainIntensity(1.5, '')).toEqual({ intensity: 'light', label: 'Hujan Ringan' })
    expect(classifyRainIntensity(0, 'Tidak Hujan')).toEqual({ intensity: 'dry', label: 'Tidak Hujan' })
  })

  it('normalizes EWS ARR rows, filters Jabodetabek, and sorts wettest first', () => {
    const stations = normalizeEwsArr([
      {
        id: '1',
        name: 'PCH KATULAMPA',
        watershed_name: 'DAS CILIWUNG',
        latitude: -6.633,
        longitude: 106.838,
        regency_name: 'KOTA BOGOR',
        district_name: 'BOGOR TIMUR',
        rainfall: 2.0,
        rainfall_last_hour: 0.0,
        intensity_last_hour: 'Tidak Hujan',
        reading_at: '2026-12-31T11:25:00',
        status: 'online'
      },
      {
        id: '2',
        name: 'PCH GUNUNG MAS',
        latitude: -6.701,
        longitude: 106.951,
        rainfall: 18.4,
        rainfall_last_hour: 12.6,
        intensity_last_hour: 'Hujan Lebat',
        reading_at: '2026-12-31T11:25:00Z',
        status: 'online'
      },
      {
        id: '3',
        name: 'PCH BOGOR BARAT',
        latitude: -6.58,
        longitude: 106.79,
        rainfall: null,
        rainfall_last_hour: null,
        intensity_last_hour: null,
        reading_at: null,
        status: 'offline'
      },
      {
        id: '4',
        name: 'PCH BOGOR UTARA',
        latitude: -6.57,
        longitude: 106.81,
        rainfall: 0,
        rainfall_last_hour: 0,
        status: 'online'
      },
      {
        id: '5',
        name: 'PCH LUAR',
        latitude: -7.5,
        longitude: 110.4,
        rainfall_last_hour: 30,
        status: 'online'
      }
    ])

    expect(stations).toHaveLength(4)
    expect(stations[0]).toMatchObject({
      id: 'arr-2',
      name: 'PCH Gunung Mas',
      rainfall1h: 12.6,
      intensity: 'heavy',
      readingAt: '2026-12-31T11:25:00Z'
    })
    expect(stations[1]).toMatchObject({
      id: 'arr-1',
      readingAt: '2026-12-31T11:25:00+07:00',
      region: 'Bogor Timur, Kota Bogor'
    })
  })

  it('normalizes BBWS ARR & AWLR_ARR rows and merges without duplicating nearby EWS stations', () => {
    const bbws = normalizeBbwsArr([
      {
        id: 'b1',
        slug: 'kalijodo',
        type: 'ARR',
        name: 'POS ARR RTH KALIJODO',
        watershedName: 'DAS CILIWUNG',
        latitude: -6.1428,
        longitude: 106.7902,
        lastData: '6.5',
        lastReading: '2026-12-31T20:00:00Z',
        deviceStatus: 'online'
      },
      {
        id: 'b2',
        type: 'AWLR_ARR',
        name: 'POS AWLR DAN ARR INLET SUDETAN',
        latitude: -6.233,
        longitude: 106.8658,
        lastData: '1.45||2.5',
        lastReading: '2026-12-31T20:00:00',
        deviceStatus: 'online'
      },
      {
        id: 'b3',
        type: 'ARR',
        name: 'ARR CIMANCERI',
        latitude: -6.3626,
        longitude: 106.4623,
        lastData: 0,
        deviceStatus: 'offline'
      },
      {
        id: 'b4',
        type: 'ARR',
        name: 'ARR INVALID DATA',
        latitude: -6.2,
        longitude: 106.7,
        lastData: null,
        deviceStatus: 'online'
      },
      {
        id: 'b5',
        type: 'AWLR',
        name: 'POS AWLR ONLY',
        latitude: -6.2,
        longitude: 106.8,
        lastData: '1.2',
        deviceStatus: 'online'
      },
      {
        id: 'b6',
        type: 'ARR',
        name: 'POS ARR OUTSIDE',
        latitude: -7.9,
        longitude: 110.4,
        lastData: '5.0',
        deviceStatus: 'online'
      }
    ])

    expect(bbws).toHaveLength(4)
    expect(bbws[0]).toMatchObject({
      id: 'bbws-arr-kalijodo',
      name: 'RTH Kalijodo',
      rainfall1h: 6.5,
      intensity: 'moderate',
      online: true
    })
    expect(bbws[1]).toMatchObject({
      id: 'bbws-arr-b2',
      name: 'Inlet Sudetan',
      rainfall1h: 2.5,
      intensity: 'light'
    })

    const ews = normalizeEwsArr([
      {
        id: 'e1',
        name: 'PCH KALIJODO',
        latitude: -6.1429,
        longitude: 106.7902,
        rainfall: 8,
        rainfall_last_hour: 7,
        status: 'online'
      }
    ])

    const merged = mergeRainStations(ews, bbws)
    // Kalijodo from BBWS is within 150m of EWS Kalijodo -> deduplicated
    expect(merged).toHaveLength(4)
    expect(merged.some(s => s.id === 'arr-e1')).toBe(true)
    expect(merged.some(s => s.id === 'bbws-arr-kalijodo')).toBe(false)
    expect(merged.some(s => s.id === 'bbws-arr-b2')).toBe(true)
  })
})

describe('PetaBencana TopoJSON domain logic', () => {
  it('decodes Polygon & MultiPolygon arcs (with transform & reversed arcs), filters stale & out-of-bounds', () => {
    const nowMs = Date.parse('2026-12-31T12:00:00Z')
    expect(parsePetaBencanaTopoJson(null, nowMs)).toEqual([])

    const payload = {
      result: {
        type: 'Topology',
        arcs: [
          [
            [106.9, -6.29],
            [106.91, -6.29],
            [106.91, -6.3],
            [106.9, -6.29]
          ],
          [
            [106.8, -6.2],
            [106.81, -6.2],
            [106.81, -6.21],
            [106.8, -6.2]
          ],
          [
            [106.82, -6.2],
            [106.83, -6.2]
          ],
          [
            [106.83, -6.2],
            [106.83, -6.22],
            [106.82, -6.2]
          ]
        ],
        objects: {
          output: {
            geometries: [
              {
                type: 'Polygon',
                properties: {
                  geom_id: 'rt-active',
                  area_name: 'RT 013',
                  parent_name: 'LUBANG BUAYA',
                  city_name: 'CIPAYUNG',
                  state: 2,
                  last_updated: '2026-12-31T10:00:00Z'
                },
                arcs: [[0]]
              },
              {
                type: 'MultiPolygon',
                properties: {
                  area_id: 'rt-multi',
                  area_name: 'RT 005',
                  state: 3,
                  last_updated: '2026-12-31T11:00:00Z'
                },
                arcs: [[[~1]]] // negative reversed arc index
              },
              {
                type: 'Polygon',
                properties: {
                  state: 1
                },
                arcs: [[2, 3]] // stitched multi-arc ring
              },
              {
                type: 'Polygon',
                properties: {
                  geom_id: 'rt-stale',
                  area_name: 'RT Lama',
                  state: 2,
                  last_updated: '2024-09-27T11:00:00Z' // >48h old -> ignored
                },
                arcs: [[0]]
              },
              {
                type: 'Polygon',
                properties: { state: 0 }, // state < 1 -> ignored
                arcs: [[0]]
              }
            ]
          }
        }
      }
    }

    const areas = parsePetaBencanaTopoJson(payload, nowMs)
    expect(areas).toHaveLength(3)
    expect(areas[0]).toMatchObject({ id: 'pb-rt-active', areaName: 'RT 013', state: 2 })
    expect(areas[1]).toMatchObject({ id: 'pb-rt-multi', state: 3 })

    // Quantized TopoJSON with transform
    const quantized = {
      result: {
        type: 'Topology',
        transform: { scale: [0.001, 0.001], translate: [106.8, -6.2] },
        arcs: [
          [
            [0, 0],
            [10, 0],
            [0, -10],
            [-10, 10]
          ]
        ],
        objects: {
          output: {
            geometries: [
              {
                type: 'Polygon',
                properties: { geom_id: 'q1', area_name: 'RW 01', state: 1 },
                arcs: [[0]]
              }
            ]
          }
        }
      }
    }
    const qAreas = parsePetaBencanaTopoJson(quantized, nowMs)
    expect(qAreas).toHaveLength(1)
    expect(qAreas[0].coordinates[0][1]).toEqual([106.81, -6.2])
  })
})
