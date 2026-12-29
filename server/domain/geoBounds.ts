import { JABODETABEK_BOUNDS } from '../../shared/constants/jabodetabek'

const EARTH_RADIUS_METERS = 6_371_000

export function isInJabodetabek(lat: number, lng: number): boolean {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false
  return (
    lat >= JABODETABEK_BOUNDS.minLat &&
    lat <= JABODETABEK_BOUNDS.maxLat &&
    lng >= JABODETABEK_BOUNDS.minLng &&
    lng <= JABODETABEK_BOUNDS.maxLng
  )
}

export function haversineMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180
  const dLat = toRad(lat2 - lat1)
  const dLng = toRad(lng2 - lng1)
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2)
  return 2 * EARTH_RADIUS_METERS * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}
