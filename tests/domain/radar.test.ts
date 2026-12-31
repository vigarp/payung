import { describe, expect, it } from 'vitest'
import { parseRainViewerPayload } from '../../server/domain/radar'

describe('parseRainViewerPayload', () => {
  it('parses valid RainViewer payload, deduplicates, sorts ascending, and caps to 13 frames', () => {
    const past = Array.from({ length: 15 }, (_, idx) => ({
      time: 1700000000 + (15 - idx) * 600,
      path: `/v2/radar/frame_${idx}`
    }))
    // Add duplicate timestamp to verify deduplication
    past.push({ time: 1700000600, path: '/v2/radar/frame_dup' })

    const result = parseRainViewerPayload({
      host: 'https://tilecache.rainviewer.com',
      radar: { past }
    })

    expect(result.host).toBe('https://tilecache.rainviewer.com')
    expect(result.frames).toHaveLength(13)
    expect(result.frames[0].time).toBeLessThan(result.frames[12].time)
    expect(result.frames[12].tileUrl).toMatch(
      /^https:\/\/tilecache\.rainviewer\.com\/v2\/radar\/[a-zA-Z0-9_-]+\/512\/\{z\}\/\{x\}\/\{y\}\/2\/1_1\.png$/
    )
  })

  it('rejects untrusted hosts, non-HTTPS URLs, and unsafe paths', () => {
    expect(parseRainViewerPayload(null)).toEqual({ host: '', frames: [] })
    expect(parseRainViewerPayload({ host: 'http://tilecache.rainviewer.com', radar: { past: [] } })).toEqual({
      host: '',
      frames: []
    })
    expect(parseRainViewerPayload({ host: 'https://evil.example.com', radar: { past: [] } })).toEqual({
      host: '',
      frames: []
    })
    expect(parseRainViewerPayload({ host: 'not-a-url', radar: { past: [] } })).toEqual({
      host: '',
      frames: []
    })

    const filtered = parseRainViewerPayload({
      host: 'https://tilecache.rainviewer.com',
      radar: {
        past: [
          null,
          { time: -1, path: '/v2/radar/abcdef' },
          { time: 1700000600, path: '/v2/radar/../../etc/passwd' },
          { time: 1700000600, path: '/v2/radar/valid_1234' }
        ]
      }
    })
    expect(filtered.frames).toHaveLength(1)
    expect(filtered.frames[0].path).toBe('/v2/radar/valid_1234')
  })

  it('handles missing radar.past gracefully', () => {
    expect(
      parseRainViewerPayload({
        host: 'https://tilecache.rainviewer.com',
        radar: null
      })
    ).toEqual({
      host: 'https://tilecache.rainviewer.com',
      frames: []
    })
  })
})
