import type { FloodArea } from '../../shared/types/river'
import { isInJabodetabek } from './geoBounds'

interface TopoGeometry {
  type?: string
  properties?: {
    area_id?: string | number
    geom_id?: string
    area_name?: string
    parent_name?: string
    city_name?: string
    state?: number
    last_updated?: string | null
  }
  arcs?: unknown
}

interface TopoPayload {
  result?: {
    type?: string
    transform?: { scale: [number, number]; translate: [number, number] } | null
    arcs?: Array<Array<[number, number]>>
    objects?: {
      output?: {
        geometries?: TopoGeometry[]
      }
    }
  } | null
}

const MAX_FLOOD_AGE_MS = 48 * 60 * 60 * 1000 // Ignore stale reports >48h old

function decodeArc(
  arcIndex: number,
  arcs: readonly Array<[number, number]>[],
  transform?: { scale: [number, number]; translate: [number, number] } | null
): Array<[number, number]> {
  const reversed = arcIndex < 0
  const idx = reversed ? ~arcIndex : arcIndex
  const rawArc = arcs[idx]
  if (!Array.isArray(rawArc)) return []

  let pts: Array<[number, number]>
  if (transform) {
    let x = 0
    let y = 0
    pts = rawArc.map(([dx, dy]) => {
      x += dx
      y += dy
      return [
        x * transform.scale[0] + transform.translate[0],
        y * transform.scale[1] + transform.translate[1]
      ]
    })
  } else {
    pts = rawArc.map(([lng, lat]) => [lng, lat])
  }

  return reversed ? pts.reverse() : pts
}

function decodeRing(
  arcIndexes: readonly number[],
  arcs: readonly Array<[number, number]>[],
  transform?: { scale: [number, number]; translate: [number, number] } | null
): Array<[number, number]> {
  const ring: Array<[number, number]> = []
  for (const idx of arcIndexes) {
    const pts = decodeArc(idx, arcs, transform)
    for (let i = 0; i < pts.length; i++) {
      if (ring.length > 0 && i === 0) continue // avoid duplicate stitch vertex
      ring.push(pts[i])
    }
  }
  return ring.length >= 3 ? ring : []
}

function decodeGeometryRings(
  geom: TopoGeometry,
  arcs: readonly Array<[number, number]>[],
  transform?: { scale: [number, number]; translate: [number, number] } | null
): Array<Array<[number, number]>> {
  const rings: Array<Array<[number, number]>> = []
  if (geom.type === 'Polygon' && Array.isArray(geom.arcs)) {
    const outer = geom.arcs[0]
    if (Array.isArray(outer)) {
      const ring = decodeRing(outer as number[], arcs, transform)
      if (ring.length >= 3) rings.push(ring)
    }
  } else if (geom.type === 'MultiPolygon' && Array.isArray(geom.arcs)) {
    for (const poly of geom.arcs as unknown[]) {
      if (Array.isArray(poly) && Array.isArray(poly[0])) {
        const ring = decodeRing(poly[0] as number[], arcs, transform)
        if (ring.length >= 3) rings.push(ring)
      }
    }
  }
  return rings
}

export function parsePetaBencanaTopoJson(
  payload: unknown,
  nowMs = Date.now(),
  maxAgeMs = MAX_FLOOD_AGE_MS
): FloodArea[] {
  const topo = (payload as TopoPayload | null)?.result
  if (!topo || !Array.isArray(topo.arcs) || !Array.isArray(topo.objects?.output?.geometries)) {
    return []
  }

  const areas: FloodArea[] = []

  for (const geom of topo.objects.output.geometries) {
    const props = geom.properties || {}
    const state = Number(props.state)
    if (!Number.isFinite(state) || state < 1) continue

    const lastUpdated = props.last_updated || null
    if (lastUpdated) {
      const ts = Date.parse(lastUpdated)
      if (!Number.isNaN(ts) && nowMs - ts > maxAgeMs) continue
    }

    const rings = decodeGeometryRings(geom, topo.arcs, topo.transform).filter(ring =>
      ring.some(([lng, lat]) => isInJabodetabek(lat, lng))
    )
    if (rings.length === 0) continue

    areas.push({
      id: `pb-${props.geom_id || props.area_id || areas.length}`,
      areaName: props.area_name || 'Area Genangan',
      parentName: props.parent_name || null,
      cityName: props.city_name || null,
      state,
      lastUpdated,
      coordinates: rings
    })
  }

  return areas
}
