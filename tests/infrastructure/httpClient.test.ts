import { describe, expect, it, vi } from 'vitest'
import { SafeHttpClient, validateUpstreamUrl } from '../../server/infrastructure/httpClient'

describe('SafeHttpClient & SSRF protection', () => {
  it('allows only allowlisted HTTPS hosts', () => {
    expect(validateUpstreamUrl('https://ewscilicis.id/Home/GetAwlrLastReading').hostname).toBe('ewscilicis.id')
    expect(() => validateUpstreamUrl('not-a-url')).toThrow(/Invalid upstream URL/)
    expect(() => validateUpstreamUrl('http://ewscilicis.id/test')).toThrow(/non-HTTPS/)
    expect(() => validateUpstreamUrl('https://169.254.169.254/latest/meta-data')).toThrow(/non-allowlisted/)
    expect(() => validateUpstreamUrl('https://evil.example.com/data')).toThrow(/non-allowlisted/)
  })

  it('fetches text and JSON safely with redirect:error', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-length': '15' }),
      text: async () => '{"hello":"ok"}'
    })

    const client = new SafeHttpClient({ fetchImpl: mockFetch as unknown as typeof fetch })
    const data = await client.getJson<{ hello: string }>('https://ewscilicis.id/test')
    expect(data).toEqual({ hello: 'ok' })
    expect(mockFetch).toHaveBeenCalledWith(
      'https://ewscilicis.id/test',
      expect.objectContaining({ redirect: 'error', method: 'GET' })
    )
  })

  it('rejects HTTP errors and oversized responses', async () => {
    const errFetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 503,
      headers: new Headers(),
      text: async () => 'unavailable'
    })
    const clientErr = new SafeHttpClient({ fetchImpl: errFetch as unknown as typeof fetch })
    await expect(clientErr.getText('https://ewscilicis.id/down')).rejects.toThrow(/HTTP 503/)

    const headerBigFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-length': '9999' }),
      text: async () => 'tiny'
    })
    const clientSmall = new SafeHttpClient({
      maxBytes: 10,
      fetchImpl: headerBigFetch as unknown as typeof fetch
    })
    await expect(clientSmall.getText('https://ewscilicis.id/big')).rejects.toThrow(/exceeds size limit/)

    const bodyBigFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Headers(),
      text: async () => '0123456789abcdef'
    })
    const clientBodyCap = new SafeHttpClient({
      maxBytes: 10,
      fetchImpl: bodyBigFetch as unknown as typeof fetch
    })
    await expect(clientBodyCap.getText('https://ewscilicis.id/big2')).rejects.toThrow(/exceeds size limit/)
  })
})
