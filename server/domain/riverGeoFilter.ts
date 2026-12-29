import type { RiverStation } from '../../shared/types/river'
import { haversineMeters } from './geoBounds'

interface GeoJsonFeature {
  type: 'Feature'
  properties?: Record<string, unknown> | null
  geometry?: {
    type: string
    coordinates: unknown
  } | null
}

interface GeoJsonFeatureCollection {
  type: 'FeatureCollection'
  features: GeoJsonFeature[]
}

const STATION_PROXIMITY_METERS = 1_200

function extractSamplePoints(geometry: GeoJsonFeature['geometry']): Array<[number, number]> {
  if (!geometry || !geometry.coordinates) return []
  const points: Array<[number, number]> = []

  const collectLine = (line: unknown) => {
    if (!Array.isArray(line)) return
    const step = Math.max(1, Math.floor(line.length / 8))
    for (let i = 0; i < line.length; i += step) {
      const pt = line[i]
      if (Array.isArray(pt) && pt.length >= 2 && typeof pt[0] === 'number' && typeof pt[1] === 'number') {
        points.push([pt[1], pt[0]]) // [lat, lng]
      }
    }
    const last = line[line.length - 1]
    if (Array.isArray(last) && last.length >= 2 && typeof last[0] === 'number' && typeof last[1] === 'number') {
      points.push([last[1], last[0]])
    }
  }

  if (geometry.type === 'LineString') {
    collectLine(geometry.coordinates)
  } else if (geometry.type === 'MultiLineString' && Array.isArray(geometry.coordinates)) {
    for (const line of geometry.coordinates) {
      collectLine(line)
    }
  }

  return points
}

function isNearAnyStation(
  samplePoints: readonly [number, number][],
  stations: readonly Pick<RiverStation, 'lat' | 'lng'>[],
  maxDistanceMeters: number
): boolean {
  for (const [lat, lng] of samplePoints) {
    for (const st of stations) {
      // Fast bounding box pre-check (~0.015 deg ≈ 1.6 km)
      if (Math.abs(lat - st.lat) > 0.015 || Math.abs(lng - st.lng) > 0.015) continue
      if (haversineMeters(lat, lng, st.lat, st.lng) <= maxDistanceMeters) {
        return true
      }
    }
  }
  return false
}

/**
 * Keep only major rivers (Order 1) and named / Order-2 non-seasonal river segments
 * that pass near active monitoring stations — eliminating small seasonal tributary clutter.
 */
export function filterMajorStationRivers(
  rawGeoJson: unknown,
  stations: readonly Pick<RiverStation, 'lat' | 'lng'>[],
  maxDistanceMeters = STATION_PROXIMITY_METERS
): GeoJsonFeatureCollection {
  if (
    !rawGeoJson ||
    typeof rawGeoJson !== 'object' ||
    !Array.isArray((rawGeoJson as GeoJsonFeatureCollection).features)
  ) {
    return { type: 'FeatureCollection', features: [] }
  }

  const input = rawGeoJson as GeoJsonFeatureCollection
  const filtered: GeoJsonFeature[] = []

  for (const feature of input.features) {
    const props = feature.properties || {}
    const orde = String(props.ORDE ?? '').trim()
    const unsur = String(props.NAMA_UNSUR ?? '').toLowerCase()
    const namaSungai = String(props.NAMA_SUNGA ?? '').trim()

    // Always exclude tiny seasonal streams (Sungai Musiman)
    if (unsur.includes('musiman')) continue

    const points = extractSamplePoints(feature.geometry)
    if (points.length === 0) continue

    const nearStation = stations.length > 0 && isNearAnyStation(points, stations, maxDistanceMeters)

    // Keep Order 1 major rivers, or named rivers / Order 2 rivers near stations
    if (orde === '1' || (namaSungai.length > 0 && nearStation) || (orde === '2' && nearStation)) {
      filtered.push(feature)
    }
  }

  return {
    type: 'FeatureCollection',
    features: filtered
  }
}
