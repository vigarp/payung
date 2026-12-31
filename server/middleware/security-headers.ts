import type { H3Event } from 'h3'

export function buildSecurityHeaders(isHttps: boolean, isDev = false): Record<string, string> {
  const connectSources = isDev
    ? "'self' https://tiles.openfreemap.org https://tilecache.rainviewer.com ws: wss:"
    : "'self' https://tiles.openfreemap.org https://tilecache.rainviewer.com"

  const csp = [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https://tiles.openfreemap.org https://tilecache.rainviewer.com",
    `connect-src ${connectSources}`,
    "worker-src 'self' blob:",
    "font-src 'self' data:",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'"
  ].join('; ')

  const headers: Record<string, string> = {
    'Content-Security-Policy': csp,
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
    'Cross-Origin-Opener-Policy': 'same-origin'
  }

  if (isHttps) {
    headers['Strict-Transport-Security'] = 'max-age=31536000; includeSubDomains'
  }

  return headers
}

export function applySecurityHeaders(event: H3Event): void {
  const proto = event.node?.req?.headers?.['x-forwarded-proto']
  const isHttps = proto === 'https'
  const isDev = process.env.NODE_ENV !== 'production'
  const headers = buildSecurityHeaders(isHttps, isDev)

  for (const [key, value] of Object.entries(headers)) {
    event.node.res.setHeader(key, value)
  }
}

export default defineEventHandler(event => {
  applySecurityHeaders(event)
})
