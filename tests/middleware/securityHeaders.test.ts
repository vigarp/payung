import type { H3Event } from 'h3'
import { describe, expect, it, vi } from 'vitest'

// Provide Nitro global stub before importing middleware module
vi.stubGlobal('defineEventHandler', (fn: unknown) => fn)

describe('security-headers middleware', () => {
  it('builds strict CSP and security headers with conditional HSTS', async () => {
    const { buildSecurityHeaders, applySecurityHeaders } = await import(
      '../../server/middleware/security-headers'
    )

    const httpHeaders = buildSecurityHeaders(false)
    expect(httpHeaders['X-Content-Type-Options']).toBe('nosniff')
    expect(httpHeaders['X-Frame-Options']).toBe('DENY')
    expect(httpHeaders['Referrer-Policy']).toBe('strict-origin-when-cross-origin')
    expect(httpHeaders['Cross-Origin-Opener-Policy']).toBe('same-origin')
    expect(httpHeaders['Content-Security-Policy']).toContain("object-src 'none'")
    expect(httpHeaders['Content-Security-Policy']).toContain("frame-ancestors 'none'")
    expect(httpHeaders['Strict-Transport-Security']).toBeUndefined()

    const httpsHeaders = buildSecurityHeaders(true)
    expect(httpsHeaders['Strict-Transport-Security']).toContain('max-age=31536000')

    const setHeader = vi.fn()
    const fakeEvent = {
      node: {
        req: { headers: { 'x-forwarded-proto': 'https' } },
        res: { setHeader }
      }
    } as unknown as H3Event

    applySecurityHeaders(fakeEvent)
    expect(setHeader).toHaveBeenCalledWith('X-Frame-Options', 'DENY')
    expect(setHeader).toHaveBeenCalledWith(
      'Strict-Transport-Security',
      'max-age=31536000; includeSubDomains'
    )
  })
})
