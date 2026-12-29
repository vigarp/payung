# Payung — Pantau Sungai Jabodetabek

Dashboard pribadi berbasis **Nuxt 3 + TypeScript + MapLibre GL** (Clean Architecture, PWA, Mobile-First) untuk memantau tinggi muka air (TMA) sungai di wilayah **Jabodetabek** tanpa CCTV.

Lihat rincian arsitektur dan kontrol keamanan di [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md).

## Sumber Data Resmi
- **DSDA DKI Jakarta** (`poskobanjir.dsdadki.web.id`) — Pos pintu air, bendung, dan waduk hulu–hilir
- **EWS Ciliwung–Cisadane, Kemen PU / BBWS** (`ewscilicis.id`) — Pos TMA (AWLR) + layer GeoJSON sungai & DAS
- **BBWS Ciliwung–Cisadane (Higertech)** (`hkabbwscc.higertech.com`) — Pos AWLR tambahan (Cileungsi `mdpl`, Cibalok Gadog, Cipinang, Inlet Sudetan Ciliwung)

## Perintah Utama

```bash
# Development lokal
npm install
npm run dev

# Unit test & coverage report (termasuk coverage/lcov.info untuk SonarQube)
npm run test
npm run test:coverage

# Audit dependensi produksi
npm run audit:security

# Build & jalankan di VPS
npm run build
PORT=3000 HOST=0.0.0.0 node .output/server/index.mjs
```

### Variabel Lingkungan Opsional
- `PORT` — Port HTTP server (default: `3000`)
- `NUXT_POLL_INTERVAL_MINUTES` — Interval polling upstream dalam menit (default: `10`, minimum `5`)
- `NUXT_DATA_DIR` — Direktori penyimpanan riwayat 24 jam & cache GeoJSON (default: `.data`)

### Contoh dengan PM2
```bash
pm2 start .output/server/index.mjs --name payung --env production
```
