import type { HttpClientPort } from '../domain/ports'

export const ALLOWED_UPSTREAM_HOSTS: ReadonlySet<string> = new Set([
  'poskobanjir.dsdadki.web.id',
  'ewscilicis.id',
  'hkabbwscc.higertech.com',
  'sisteminformasibanjir.jakarta.go.id',
  'www.bmkg.go.id',
  'jasatirta2.co.id',
  'data.petabencana.id',
  'api.rainviewer.com',
  'api.waqi.info'
])

const DEFAULT_TIMEOUT_MS = 15_000
const DEFAULT_MAX_BYTES = 15 * 1024 * 1024 // 15 MB cap (covers large river GeoJSON safely)
const USER_AGENT = 'PayungPersonalMonitor/1.0 (+Jabodetabek River Dashboard)'

export function validateUpstreamUrl(rawUrl: string, allowlist: ReadonlySet<string> = ALLOWED_UPSTREAM_HOSTS): URL {
  let parsed: URL
  try {
    parsed = new URL(rawUrl)
  } catch {
    throw new Error(`Invalid upstream URL: ${rawUrl}`)
  }

  if (parsed.protocol !== 'https:') {
    throw new Error(`Blocked non-HTTPS upstream protocol: ${parsed.protocol}`)
  }

  if (!allowlist.has(parsed.hostname)) {
    throw new Error(`Blocked non-allowlisted upstream host: ${parsed.hostname}`)
  }

  return parsed
}

export interface SafeHttpClientOptions {
  timeoutMs?: number
  maxBytes?: number
  allowlist?: ReadonlySet<string>
  fetchImpl?: typeof fetch
}

export class SafeHttpClient implements HttpClientPort {
  private readonly timeoutMs: number
  private readonly maxBytes: number
  private readonly allowlist: ReadonlySet<string>
  private readonly fetchImpl: typeof fetch

  constructor(options: SafeHttpClientOptions = {}) {
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS
    this.maxBytes = options.maxBytes ?? DEFAULT_MAX_BYTES
    this.allowlist = options.allowlist ?? ALLOWED_UPSTREAM_HOSTS
    this.fetchImpl = options.fetchImpl ?? fetch
  }

  async getText(url: string, accept = 'text/html,application/xhtml+xml,*/*'): Promise<string> {
    const safeUrl = validateUpstreamUrl(url, this.allowlist)
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), this.timeoutMs)

    try {
      const res = await this.fetchImpl(safeUrl.toString(), {
        method: 'GET',
        redirect: 'error',
        signal: controller.signal,
        headers: {
          'User-Agent': USER_AGENT,
          Accept: accept
        }
      })

      if (!res.ok) {
        throw new Error(`Upstream HTTP ${res.status} from ${safeUrl.hostname}`)
      }

      const contentLengthHeader = res.headers?.get?.('content-length')
      if (contentLengthHeader) {
        const declared = Number(contentLengthHeader)
        if (Number.isFinite(declared) && declared > this.maxBytes) {
          throw new Error(`Upstream response exceeds size limit (${declared} bytes)`)
        }
      }

      const text = await res.text()
      const byteLength = Buffer.byteLength(text, 'utf-8')
      if (byteLength > this.maxBytes) {
        throw new Error(`Upstream body exceeds size limit (${byteLength} bytes)`)
      }

      return text
    } finally {
      clearTimeout(timer)
    }
  }

  async getJson<T>(url: string): Promise<T> {
    const text = await this.getText(url, 'application/json')
    return JSON.parse(text) as T
  }
}
