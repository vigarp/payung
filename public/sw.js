const CACHE_VERSION = 'payung-v2'
const STATIC_CACHE = `${CACHE_VERSION}-static`
const API_CACHE = `${CACHE_VERSION}-api`

const PRECACHE_URLS = [
  '/',
  '/manifest.webmanifest',
  '/icons/icon-192.png',
  '/icons/icon-512.png'
]

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(STATIC_CACHE).then((cache) => cache.addAll(PRECACHE_URLS))
  )
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => !key.startsWith(CACHE_VERSION))
          .map((key) => caches.delete(key))
      )
    )
  )
  self.clients.claim()
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return

  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return

  // GeoJSON layers: stale-while-revalidate (large static-ish hydrology geometry)
  if (url.pathname.startsWith('/api/geojson/')) {
    event.respondWith(
      caches.open(API_CACHE).then(async (cache) => {
        const cached = await cache.match(request)
        const networkPromise = fetch(request)
          .then((res) => {
            if (res.ok) cache.put(request, res.clone())
            return res
          })
          .catch(() => cached)
        return cached || networkPromise
      })
    )
    return
  }

  // Station & pump readings + HTML navigation: network-first with offline cache fallback
  if (
    url.pathname.startsWith('/api/stations') ||
    url.pathname.startsWith('/api/pumps') ||
    url.pathname.startsWith('/api/nowcast') ||
    url.pathname.startsWith('/api/pjt2') ||
    url.pathname.startsWith('/api/rain') ||
    url.pathname.startsWith('/api/floods') ||
    request.mode === 'navigate'
  ) {
    event.respondWith(
      fetch(request)
        .then((res) => {
          if (res.ok) {
            const targetCache = url.pathname.startsWith('/api/') ? API_CACHE : STATIC_CACHE
            const clone = res.clone()
            caches.open(targetCache).then((cache) => cache.put(request, clone))
          }
          return res
        })
        .catch(async () => {
          const cached = await caches.match(request)
          if (cached) return cached
          if (request.mode === 'navigate') {
            return caches.match('/')
          }
          return new Response(JSON.stringify({ error: 'Offline' }), {
            status: 503,
            headers: { 'Content-Type': 'application/json' }
          })
        })
    )
    return
  }

  // Immutable Nuxt hashed assets: cache-first
  if (url.pathname.startsWith('/_nuxt/') || url.pathname.startsWith('/icons/')) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached
        return fetch(request).then((res) => {
          if (res.ok) {
            const clone = res.clone()
            caches.open(STATIC_CACHE).then((cache) => cache.put(request, clone))
          }
          return res
        })
      })
    )
  }
})
