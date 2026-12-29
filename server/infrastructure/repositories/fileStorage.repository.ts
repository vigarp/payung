import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { resolve, sep } from 'node:path'
import type { GeoJsonCachePort, GeoLayerKind, HistoryRepositoryPort } from '../../domain/ports'
import type { HistoryMap } from '../../domain/timeline'

const SAFE_FILENAME_RE = /^[a-z0-9._-]+$/i

export function resolveSafeFilePath(baseDir: string, fileName: string): string {
  if (!SAFE_FILENAME_RE.test(fileName) || fileName.includes('..')) {
    throw new Error(`Invalid file name: ${fileName}`)
  }
  const resolvedBase = resolve(baseDir)
  const target = resolve(resolvedBase, fileName)
  if (!target.startsWith(resolvedBase + sep)) {
    throw new Error(`Path traversal detected: ${fileName}`)
  }
  return target
}

export class FileHistoryRepository implements HistoryRepositoryPort {
  private readonly filePath: string

  constructor(private readonly dataDir: string, fileName = 'history.json') {
    this.filePath = resolveSafeFilePath(dataDir, fileName)
  }

  async load(): Promise<HistoryMap> {
    try {
      const raw = await readFile(this.filePath, 'utf-8')
      const parsed = JSON.parse(raw) as unknown
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as HistoryMap
      }
      return {}
    } catch {
      return {}
    }
  }

  async save(history: HistoryMap): Promise<void> {
    await mkdir(resolve(this.dataDir), { recursive: true })
    await writeFile(this.filePath, JSON.stringify(history), 'utf-8')
  }
}

export class FileGeoJsonCacheRepository implements GeoJsonCachePort {
  constructor(private readonly dataDir: string) {}

  private pathFor(kind: GeoLayerKind): string {
    return resolveSafeFilePath(this.dataDir, `${kind}.geojson.json`)
  }

  async load(kind: GeoLayerKind): Promise<unknown | null> {
    try {
      const raw = await readFile(this.pathFor(kind), 'utf-8')
      return JSON.parse(raw)
    } catch {
      return null
    }
  }

  async save(kind: GeoLayerKind, data: unknown): Promise<void> {
    await mkdir(resolve(this.dataDir), { recursive: true })
    await writeFile(this.pathFor(kind), JSON.stringify(data), 'utf-8')
  }
}
