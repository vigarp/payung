import { describe, expect, it } from 'vitest'
import { filterMajorStationRivers } from '../../server/domain/riverGeoFilter'

describe('riverGeoFilter domain logic', () => {
  const stations = [{ lat: -6.2078, lng: 106.8485 }] // Manggarai

  it('returns empty collection for invalid input', () => {
    expect(filterMajorStationRivers(null, stations)).toEqual({ type: 'FeatureCollection', features: [] })
    expect(filterMajorStationRivers({}, stations)).toEqual({ type: 'FeatureCollection', features: [] })
  })

  it('keeps Order 1 rivers and non-seasonal Order 2 / named rivers near stations, drops seasonal streams', () => {
    const geo = {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          properties: { ORDE: '1', NAMA_UNSUR: 'Sungai', NAMA_SUNGA: 'Ciliwung' },
          geometry: {
            type: 'LineString',
            coordinates: [
              [106.84, -6.6],
              [106.85, -6.2]
            ]
          }
        },
        {
          type: 'Feature',
          properties: { ORDE: '2', NAMA_UNSUR: 'Sungai', NAMA_SUNGA: null },
          geometry: {
            type: 'MultiLineString',
            coordinates: [
              [
                [106.848, -6.208],
                [106.849, -6.207]
              ]
            ]
          }
        },
        {
          type: 'Feature',
          properties: { ORDE: '2', NAMA_UNSUR: 'Sungai', NAMA_SUNGA: null },
          geometry: {
            type: 'LineString',
            coordinates: [
              [107.1, -6.7],
              [107.12, -6.72]
            ]
          }
        },
        {
          type: 'Feature',
          properties: { ORDE: '3', NAMA_UNSUR: 'Sungai Musiman', NAMA_SUNGA: null },
          geometry: {
            type: 'LineString',
            coordinates: [
              [106.848, -6.208],
              [106.849, -6.207]
            ]
          }
        },
        {
          type: 'Feature',
          properties: { ORDE: '1', NAMA_UNSUR: 'Sungai', NAMA_SUNGA: 'EmptyGeom' },
          geometry: null
        }
      ]
    }

    const filtered = filterMajorStationRivers(geo, stations)
    expect(filtered.features).toHaveLength(2)
  })
})
