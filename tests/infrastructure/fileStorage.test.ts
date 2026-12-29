import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import {
  FileGeoJsonCacheRepository,
  FileHistoryRepository,
  resolveSafeFilePath
} from '../../server/infrastructure/repositories/fileStorage.repository'

const tempDirs: string[] = []

async function makeTempDir(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'payung-test-'))
  tempDirs.push(dir)
  return dir
}

afterEach(async () => {
  while (tempDirs.length) {
    const dir = tempDirs.pop()
    if (dir) await rm(dir, { recursive: true, force: true })
  }
})

describe('File storage repositories & path traversal protection', () => {
  it('blocks path traversal and invalid file names', () => {
    expect(() => resolveSafeFilePath('/tmp/data', '../etc/passwd')).toThrow(/Invalid file name/)
    expect(() => resolveSafeFilePath('/tmp/data', 'sub/file.json')).toThrow(/Invalid file name/)
    expect(() => resolveSafeFilePath('/tmp/data', '..')).toThrow(/Invalid file name/)
    expect(resolveSafeFilePath('/tmp/data', 'history.json')).toBe('/tmp/data/history.json')
  })

  it('loads empty map when missing or corrupt, and persists cleanly', async () => {
    const dir = await makeTempDir()
    const repo = new FileHistoryRepository(dir)

    expect(await repo.load()).toEqual({})

    await repo.save({ 'dsda-1': [['2026-12-29T08:00:00Z', 120]] })
    expect(await repo.load()).toEqual({ 'dsda-1': [['2026-12-29T08:00:00Z', 120]] })

    await writeFile(join(dir, 'history.json'), '[]', 'utf-8')
    expect(await repo.load()).toEqual({})

    await writeFile(join(dir, 'history.json'), '{broken', 'utf-8')
    expect(await repo.load()).toEqual({})
  })

  it('caches and reloads GeoJSON layers safely', async () => {
    const dir = await makeTempDir()
    const cache = new FileGeoJsonCacheRepository(dir)

    expect(await cache.load('rivers')).toBeNull()

    const geo = { type: 'FeatureCollection', features: [{ type: 'Feature' }] }
    await cache.save('rivers', geo)
    expect(await cache.load('rivers')).toEqual(geo)
  })
})
