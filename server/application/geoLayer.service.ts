import type { GeoJsonCachePort, GeoJsonSourcePort, GeoLayerKind } from '../domain/ports'

const DEFAULT_TTL_MS = 24 * 60 * 60 * 1000
const EMPTY_COLLECTION = Object.freeze({ type: 'FeatureCollection', features: [] })

export class GeoLayerService {
  private readonly memoryCache = new Map<GeoLayerKind, { data: unknown; fetchedAt: number }>()
  private readonly ttlMs: number
  private readonly now: () => number

  constructor(
    private readonly source: GeoJsonSourcePort,
    private readonly cacheRepo: GeoJsonCachePort,
    options: { ttlMs?: number; now?: () => number } = {}
  ) {
    this.ttlMs = options.ttlMs ?? DEFAULT_TTL_MS
    this.now = options.now ?? (() => Date.now())
  }

  async getLayer(kind: GeoLayerKind): Promise<unknown> {
    const cached = this.memoryCache.get(kind)
    if (cached && this.now() - cached.fetchedAt < this.ttlMs) {
      return cached.data
    }

    try {
      const fresh = await this.source.fetchLayer(kind)
      this.memoryCache.set(kind, { data: fresh, fetchedAt: this.now() })
      await this.cacheRepo.save(kind, fresh).catch(() => undefined)
      return fresh
    } catch {
      const fromDisk = await this.cacheRepo.load(kind)
      if (fromDisk) {
        this.memoryCache.set(kind, { data: fromDisk, fetchedAt: this.now() })
        return fromDisk
      }
      return EMPTY_COLLECTION
    }
  }
}
