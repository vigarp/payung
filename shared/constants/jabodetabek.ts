import type { RiverSourceId } from '../types/river'

export const JABODETABEK_BOUNDS = Object.freeze({
  minLat: -6.85,
  maxLat: -5.95,
  minLng: 106.35,
  maxLng: 107.25
})

export const JABODETABEK_MAP_DEFAULT = Object.freeze({
  center: [106.82, -6.28] as const,
  zoom: 10.4,
  minZoom: 9,
  maxZoom: 17,
  maxBounds: [
    [106.1, -6.98],
    [107.45, -5.85]
  ] as const
})

export const SOURCE_META: Readonly<Record<RiverSourceId, { short: string; label: string; priority: number }>> =
  Object.freeze({
    dsda: { short: 'DSDA DKI', label: 'DSDA DKI Jakarta', priority: 3 },
    ewscilicis: { short: 'EWS PU', label: 'EWS Ciliwung-Cisadane (PU)', priority: 2 },
    bbws: { short: 'BBWS', label: 'BBWS Ciliwung-Cisadane (Higertech)', priority: 1 }
  })
