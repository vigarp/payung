export default defineNuxtConfig({
  compatibilityDate: '2025-01-01',
  telemetry: false,
  devtools: { enabled: false },
  modules: ['@nuxtjs/tailwindcss'],
  tailwindcss: {
    cssPath: '~/assets/css/main.css'
  },
  css: ['maplibre-gl/dist/maplibre-gl.css'],
  typescript: {
    strict: true,
    typeCheck: false
  },
  app: {
    head: {
      title: 'Payung · Pantau Sungai Jabodetabek',
      htmlAttrs: { lang: 'id', class: 'dark' },
      meta: [
        { name: 'viewport', content: 'width=device-width, initial-scale=1, viewport-fit=cover' },
        { name: 'theme-color', content: '#0b1120' },
        { name: 'apple-mobile-web-app-capable', content: 'yes' },
        { name: 'apple-mobile-web-app-status-bar-style', content: 'black-translucent' },
        { name: 'apple-mobile-web-app-title', content: 'Payung' },
        {
          name: 'description',
          content:
            'Dashboard pribadi pemantauan tinggi muka air (TMA) sungai wilayah Jabodetabek dari DSDA DKI Jakarta, EWS Ciliwung-Cisadane, dan BBWS.'
        }
      ],
      link: [
        { rel: 'manifest', href: '/manifest.webmanifest' },
        { rel: 'icon', type: 'image/png', sizes: '192x192', href: '/icons/icon-192.png' },
        { rel: 'apple-touch-icon', sizes: '180x180', href: '/icons/apple-touch-icon.png' }
      ]
    }
  },
  runtimeConfig: {
    pollIntervalMinutes: 10,
    dataDir: '.data',
    telegramBotToken: '',
    telegramChatId: '',
    telegramCooldownMinutes: 30,
    waqiToken: '',
    publicUrl: 'https://payung.vigarp.web.id'
  },
  nitro: {
    compressPublicAssets: true,
    experimental: {
      tasks: false
    }
  }
})
