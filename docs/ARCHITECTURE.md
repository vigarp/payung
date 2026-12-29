# Arsitektur & Standar Keamanan Payung

## 1. Clean Architecture (Modular & Mudah Diaudit)

```text
shared/
  types/river.ts                     # Kontrak DTO & domain types
  constants/jabodetabek.ts           # Bounding box, konfigurasi peta, metadata sumber

server/
  domain/                            # Layer 1: Logika bisnis murni (0 I/O, 0 framework)
    alertLevel.ts                    # Klasifikasi status Siaga 1-3 & urutan severitas
    geoBounds.ts                     # Validasi koordinat Jabodetabek & jarak Haversine
    deduplicator.ts                  # Deduplikasi pos lintas sumber & merge metadata
    timeline.ts                      # Window riwayat 24 jam, delta 1 jam, linimasa
    ports.ts                         # Interface (Ports) untuk Dependency Inversion

  infrastructure/                    # Layer 2: Adapter I/O eksternal & keamanan
    httpClient.ts                    # SafeHttpClient (SSRF allowlist, HTTPS-only, cap 15MB)
    sources/                         # Adapter DSDA, EWS Ciliwung-Cisadane, BBWS, GeoJSON
    repositories/fileStorage.repository.ts  # Persistensi JSON dengan guard path traversal

  application/                       # Layer 3: Use-case & Dependency Injection
    riverMonitor.service.ts          # Orkestrasi polling, dedupe, fallback, rate limit
    geoLayer.service.ts              # Cache GeoJSON 24 jam (memory + disk)
    container.ts                     # Composition Root

  middleware/security-headers.ts     # CSP, HSTS, X-Frame-Options, COOP, Permissions-Policy
  api/                               # Layer 4: Thin HTTP handlers + validasi input ketat
  plugins/poller.ts                  # Background scheduler 10 menit

utils/                               # Pure frontend helpers (format, filter, sparkline math)
composables/usePwa.ts                # Service Worker registration, offline & install prompt
components/                          # UI komponen modular (zero innerHTML)
```

## 2. Kontrol Keamanan (SonarQube & Aikido Security)

- **SSRF Protection:** `SafeHttpClient` hanya mengizinkan HTTPS ke 3 host resmi di `ALLOWED_UPSTREAM_HOSTS` dan menolak redirect (`redirect: 'error'`), dengan timeout 15 detik serta batas ukuran respons 15 MB.
- **Zero DOM XSS:** Marker peta dibangun menggunakan `document.createElement` & `textContent` (tanpa `innerHTML`).
- **Path Traversal Guard:** `resolveSafeFilePath` memverifikasi nama file dan memastikan path absolut tetap berada di dalam `dataDir`.
- **Input Validation:** Parameter `:id` pada `/api/stations/:id` divalidasi dengan regex ketat (`/^[a-z0-9_-]{2,80}$/i`).
- **HTTP Security Headers:** `Content-Security-Policy`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, `Cross-Origin-Opener-Policy`, dan `Strict-Transport-Security` (saat HTTPS).
- **SonarQube Ready:** [sonar-project.properties](../sonar-project.properties) sudah menunjuk ke `coverage/lcov.info` dari Vitest.

## 3. PWA, Mobile-Friendly & Lighthouse
- **Installable PWA:** `public/manifest.webmanifest`, `public/sw.js` (network-first untuk API/navigasi, stale-while-revalidate untuk GeoJSON), dan ikon PNG `192px`/`512px`/`maskable`/`apple-touch-icon`.
- **Performance:** Dynamic `import('maplibre-gl')`, system font stack (0 third-party font request), kompresi aset Nitro.
- **Accessibility (WCAG AA):** Landmark semantik (`<main>`, `<aside>`, `<header>`, `<nav>`, `<footer>`), kontras teks ≥ 4.5:1, `aria-label`/`aria-pressed`, target sentuh ≥ 44px di mobile.
