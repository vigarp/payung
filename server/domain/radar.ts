import type { RadarFrame } from '../../shared/types/river'

const ALLOWED_TILE_HOST = 'tilecache.rainviewer.com'
const SAFE_RADAR_PATH_RE = /^\/v2\/radar\/[a-zA-Z0-9_-]{4,64}$/
const MAX_RADAR_FRAMES = 13

export interface RainViewerPayload {
  host?: unknown
  radar?: {
    past?: unknown
  } | null
}

function validateTileHost(rawHost: unknown): string | null {
  if (typeof rawHost !== 'string') return null
  try {
    const parsed = new URL(rawHost.trim())
    if (parsed.protocol !== 'https:' || parsed.hostname !== ALLOWED_TILE_HOST) {
      return null
    }
    return parsed.origin
  } catch {
    return null
  }
}

export function parseRainViewerPayload(payload: unknown): { host: string; frames: RadarFrame[] } {
  if (!payload || typeof payload !== 'object') {
    return { host: '', frames: [] }
  }

  const raw = payload as RainViewerPayload
  const host = validateTileHost(raw.host)
  if (!host) {
    return { host: '', frames: [] }
  }

  const past = Array.isArray(raw.radar?.past) ? raw.radar.past : []
  const byTime = new Map<number, RadarFrame>()

  for (const item of past) {
    if (!item || typeof item !== 'object') continue
    const rec = item as { time?: unknown; path?: unknown }
    const time = Number(rec.time)
    const path = typeof rec.path === 'string' ? rec.path.trim() : ''
    if (!Number.isFinite(time) || time <= 0) continue
    if (!SAFE_RADAR_PATH_RE.test(path)) continue

    byTime.set(time, {
      time,
      path,
      tileUrl: `${host}${path}/512/{z}/{x}/{y}/2/1_1.png`
    })
  }

  const frames = [...byTime.values()]
    .sort((a, b) => a.time - b.time)
    .slice(-MAX_RADAR_FRAMES)

  return { host, frames }
}
