import type { AlertNotifierPort } from '../../domain/ports'

const TELEGRAM_API_ORIGIN = 'https://api.telegram.org'
const DEFAULT_TIMEOUT_MS = 10_000

export interface TelegramNotifierOptions {
  botToken: string
  chatId: string
  timeoutMs?: number
  fetchImpl?: typeof fetch
}

export class TelegramAlertNotifier implements AlertNotifierPort {
  private readonly botToken: string
  private readonly chatId: string
  private readonly timeoutMs: number
  private readonly fetchImpl: typeof fetch

  constructor(options: TelegramNotifierOptions) {
    this.botToken = options.botToken.trim()
    this.chatId = options.chatId.trim()
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS
    this.fetchImpl = options.fetchImpl ?? fetch
  }

  isEnabled(): boolean {
    return this.botToken.length > 0 && this.chatId.length > 0
  }

  async sendMessage(htmlText: string): Promise<void> {
    if (!this.isEnabled()) return

    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), this.timeoutMs)

    try {
      const endpoint = `${TELEGRAM_API_ORIGIN}/bot${this.botToken}/sendMessage`
      const res = await this.fetchImpl(endpoint, {
        method: 'POST',
        redirect: 'error',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          chat_id: this.chatId,
          text: htmlText,
          parse_mode: 'HTML',
          disable_web_page_preview: true
        })
      })

      if (!res.ok) {
        // Never include botToken in error messages
        throw new Error(`Telegram sendMessage failed with HTTP ${res.status}`)
      }
    } finally {
      clearTimeout(timer)
    }
  }
}
