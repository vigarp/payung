<script setup lang="ts">
import type {
  AirQualityResponse,
  AirQualityStation,
  FloodsResponse,
  NowcastResponse,
  Pjt2Response,
  PumpStation,
  PumpsResponse,
  RadarResponse,
  RainStation,
  RainResponse,
  RiverStation,
  StationsResponse
} from '~/shared/types/river'
import { filterStations } from '~/utils/riverFilter'
import { formatNumberFixed1, formatTimeWib, formatWaterValueFixed1 } from '~/utils/riverFormat'

const { isOffline, canInstall, installApp } = usePwa()

const { data, pending, refresh } = await useFetch<StationsResponse>('/api/stations', {
  default: () => ({
    updatedAt: '',
    summary: {
      total: 0,
      online: 0,
      offline: 0,
      siaga1: 0,
      siaga2: 0,
      siaga3: 0,
      normal: 0,
      alertTotal: 0
    },
    sources: [],
    timeline: [],
    stations: []
  })
})

const { data: pumpsData, refresh: refreshPumps } = await useFetch<PumpsResponse>('/api/pumps', {
  default: () => ({
    updatedAt: '',
    summary: {
      total: 0,
      activeStations: 0,
      standbyStations: 0,
      activeUnits: 0,
      totalUnits: 0
    },
    pumps: []
  })
})

const { data: nowcastData, refresh: refreshNowcast } = await useFetch<NowcastResponse>('/api/nowcast', {
  default: () => ({
    updatedAt: '',
    activeCount: 0,
    alerts: []
  })
})

const { data: pjt2Data, refresh: refreshPjt2 } = await useFetch<Pjt2Response>('/api/pjt2', {
  default: () => ({
    updatedAt: '',
    totalPamDebit: 0,
    readings: []
  })
})

const { data: rainData, refresh: refreshRain } = await useFetch<RainResponse>('/api/rain', {
  default: () => ({
    updatedAt: '',
    summary: { total: 0, online: 0, raining: 0, heavy: 0 },
    stations: []
  })
})

const { data: floodsData, refresh: refreshFloods } = await useFetch<FloodsResponse>('/api/floods', {
  default: () => ({
    updatedAt: '',
    activeCount: 0,
    areas: []
  })
})

const { data: radarData, refresh: refreshRadar } = await useFetch<RadarResponse>('/api/radar', {
  default: () => ({
    updatedAt: '',
    host: '',
    frames: []
  })
})

const { data: airData, refresh: refreshAir } = await useFetch<AirQualityResponse>('/api/air-quality', {
  default: () => ({
    updatedAt: '',
    enabled: false,
    summary: { total: 0, averageAqi: null, unhealthyCount: 0, worstAqi: null },
    stations: []
  })
})

const mapRef = ref<{
  flyToStation: (s: RiverStation) => void
  flyToCoords: (lat: number, lng: number) => void
  resetView: () => void
} | null>(null)

const activeMode = ref<'river' | 'rain' | 'air'>('river')
const search = ref('')
const selectedId = ref<string | null>(null)
const selectedPumpId = ref<string | null>(null)
const selectedRainId = ref<string | null>(null)
const selectedAirId = ref<string | null>(null)
const isRefreshing = ref(false)
const mobilePanelOpen = ref(false)

const filteredStations = computed(() =>
  filterStations(data.value?.stations || [], {
    search: search.value,
    source: 'all',
    status: 'all'
  })
)

const filteredRainStations = computed(() => {
  const list = rainData.value?.stations || []
  const q = search.value.trim().toLowerCase()
  if (!q) return list
  return list.filter(s => `${s.name} ${s.watershed || ''} ${s.region || ''}`.toLowerCase().includes(q))
})

const filteredAirStations = computed(() => {
  const list = airData.value?.stations || []
  const q = search.value.trim().toLowerCase()
  if (!q) return list
  return list.filter(s => `${s.name} ${s.categoryLabel}`.toLowerCase().includes(q))
})

const selectedAir = computed(() => {
  if (!selectedAirId.value) return null
  return (airData.value?.stations || []).find(s => s.id === selectedAirId.value) || null
})

const selectedStation = computed(() => {
  if (!selectedId.value) return null
  return (data.value?.stations || []).find(s => s.id === selectedId.value) || null
})

const selectedPump = computed(() => {
  if (!selectedPumpId.value) return null
  return (pumpsData.value?.pumps || []).find(p => p.id === selectedPumpId.value) || null
})

const selectedRain = computed(() => {
  if (!selectedRainId.value) return null
  return (rainData.value?.stations || []).find(s => s.id === selectedRainId.value) || null
})

function switchMode(mode: 'river' | 'rain' | 'air') {
  activeMode.value = mode
  selectedId.value = null
  selectedPumpId.value = null
  selectedRainId.value = null
  selectedAirId.value = null
}

function selectStation(station: RiverStation) {
  selectedPumpId.value = null
  selectedRainId.value = null
  selectedAirId.value = null
  selectedId.value = station.id
  mobilePanelOpen.value = false
  mapRef.value?.flyToStation(station)
}

function selectPump(pump: PumpStation) {
  selectedId.value = null
  selectedRainId.value = null
  selectedAirId.value = null
  selectedPumpId.value = pump.id
  mobilePanelOpen.value = false
  mapRef.value?.flyToCoords(pump.lat, pump.lng)
}

function selectRainStation(station: RainStation) {
  selectedId.value = null
  selectedPumpId.value = null
  selectedAirId.value = null
  selectedRainId.value = station.id
  mobilePanelOpen.value = false
  mapRef.value?.flyToCoords(station.lat, station.lng)
}

function selectAirStation(station: AirQualityStation) {
  selectedId.value = null
  selectedPumpId.value = null
  selectedRainId.value = null
  selectedAirId.value = station.id
  mobilePanelOpen.value = false
  mapRef.value?.flyToCoords(station.lat, station.lng)
}

async function handleManualRefresh() {
  if (isRefreshing.value || isOffline.value) return
  isRefreshing.value = true
  try {
    await $fetch('/api/refresh', { method: 'POST' })
    await Promise.all([
      refresh(),
      refreshPumps(),
      refreshNowcast(),
      refreshPjt2(),
      refreshRain(),
      refreshFloods(),
      refreshRadar(),
      refreshAir()
    ])
  } finally {
    isRefreshing.value = false
  }
}

function aqiDotClass(category: AirQualityStation['category']): string {
  switch (category) {
    case 'good':
      return 'bg-emerald-400'
    case 'moderate':
      return 'bg-amber-400'
    case 'sensitive':
      return 'bg-orange-500'
    case 'unhealthy':
      return 'bg-red-500'
    case 'very_unhealthy':
      return 'bg-purple-500'
    case 'hazardous':
      return 'bg-rose-600'
    default:
      return 'bg-slate-600'
  }
}

function rainDotClass(intensity: RainStation['intensity']): string {
  switch (intensity) {
    case 'extreme':
      return 'bg-red-500'
    case 'heavy':
      return 'bg-orange-500'
    case 'moderate':
      return 'bg-amber-400'
    case 'light':
      return 'bg-sky-400'
    default:
      return 'bg-slate-600'
  }
}

function statusDotClass(status: RiverStation['status']): string {
  switch (status) {
    case 'siaga1':
      return 'bg-red-500'
    case 'siaga2':
      return 'bg-orange-500'
    case 'siaga3':
      return 'bg-amber-400'
    case 'offline':
      return 'bg-slate-500'
    default:
      return 'bg-sky-400'
  }
}

function statusPillClass(status: RiverStation['status']): string {
  switch (status) {
    case 'siaga1':
      return 'bg-red-500/20 text-red-300'
    case 'siaga2':
      return 'bg-orange-500/20 text-orange-300'
    case 'siaga3':
      return 'bg-amber-500/20 text-amber-300'
    case 'offline':
      return 'bg-slate-800 text-slate-400'
    default:
      return 'bg-sky-500/15 text-sky-300'
  }
}

let uiTimer: ReturnType<typeof setInterval> | null = null
onMounted(() => {
  uiTimer = setInterval(() => {
    if (!isOffline.value) {
      refresh()
      refreshNowcast()
      refreshRadar()
      refreshAir()
    }
  }, 5 * 60 * 1000)
})
onBeforeUnmount(() => {
  if (uiTimer) clearInterval(uiTimer)
})
</script>

<template>
  <main class="relative h-[100dvh] w-screen overflow-hidden bg-[#0b1120] text-slate-100">
    <!-- Offline banner for PWA -->
    <div
      v-if="isOffline"
      role="status"
      aria-live="polite"
      class="fixed left-1/2 top-3 z-40 -translate-x-1/2 rounded-full border border-slate-700 bg-slate-900 px-3.5 py-1.5 text-xs font-medium text-slate-100 shadow-lg"
    >
      Mode offline · Menampilkan data terakhir tersimpan
    </div>

    <!-- BMKG Nowcast Alert Banner (only visible when active in Jabodetabek) -->
    <NowcastBanner :alerts="nowcastData?.alerts || []" />

    <!-- Full-bleed Dark Minimalist Map -->
    <ClientOnly>
      <RiverMap
        ref="mapRef"
        :mode="activeMode"
        :stations="filteredStations"
        :rain-stations="filteredRainStations"
        :air-stations="filteredAirStations"
        :pumps="pumpsData?.pumps || []"
        :nowcast-alerts="nowcastData?.alerts || []"
        :flood-areas="floodsData?.areas || []"
        :radar-frames="radarData?.frames || []"
        :selected-id="selectedId"
        :selected-pump-id="selectedPumpId"
        :selected-rain-id="selectedRainId"
        :selected-air-id="selectedAirId"
        @select="selectStation"
        @select-pump="selectPump"
        @select-rain="selectRainStation"
        @select-air="selectAirStation"
      />
      <template #fallback>
        <div class="flex h-full w-full items-center justify-center bg-[#0b1120] text-sm text-slate-400">
          Memuat peta Jabodetabek…
        </div>
      </template>
    </ClientOnly>

    <!-- Reset View Button (top-right, left of zoom controls) -->
    <nav
      aria-label="Kontrol peta"
      class="pointer-events-auto fixed right-14 top-3 z-20 flex items-center"
    >
      <button
        type="button"
        class="inline-flex min-h-[36px] items-center rounded-xl border border-slate-700/80 bg-slate-900/90 px-2.5 py-1.5 text-xs font-medium text-slate-200 shadow-md backdrop-blur-md transition hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
        aria-label="Reset tampilan peta ke Jabodetabek"
        @click="mapRef?.resetView()"
      >
        Jabodetabek
      </button>
    </nav>

    <!-- Mobile Floating Bar (opens bottom sheet) -->
    <div
      class="fixed bottom-4 left-3 right-3 z-30 flex items-center justify-between gap-2 pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      <button
        type="button"
        class="inline-flex min-h-[44px] flex-1 items-center justify-between rounded-2xl border border-slate-700/90 bg-slate-900/95 px-4 py-2.5 text-xs font-semibold text-slate-100 shadow-xl backdrop-blur-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
        :aria-expanded="mobilePanelOpen"
        aria-controls="river-sidebar"
        @click="mobilePanelOpen = !mobilePanelOpen"
      >
        <span class="flex items-center gap-2">
          <span class="h-2 w-2 rounded-full bg-emerald-400" aria-hidden="true" />
          <span>{{ mobilePanelOpen ? 'Lihat Peta' : 'Payung · Daftar Pos' }}</span>
        </span>
        <span class="flex items-center gap-1.5 font-mono-num">
          <span
            v-if="(data?.summary.alertTotal || 0) > 0"
            class="rounded-full bg-amber-500/20 px-2 py-0.5 text-[11px] font-bold text-amber-300"
          >
            {{ data?.summary.alertTotal }} Siaga
          </span>
          <span class="rounded-full bg-sky-500/20 px-2 py-0.5 text-[11px] font-bold text-sky-300">
            {{ data?.summary.online || 0 }}
          </span>
        </span>
      </button>
    </div>

    <!-- Left Floating Sidebar (Compact Dark Mode, no Linimasa) -->
    <aside
      id="river-sidebar"
      aria-label="Panel pemantauan sungai Jabodetabek"
      class="fixed inset-x-3 bottom-16 z-20 flex max-h-[76dvh] flex-col overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/92 shadow-2xl backdrop-blur-md transition-transform duration-200 md:inset-x-auto md:bottom-auto md:left-3 md:top-3 md:max-h-[calc(100dvh-24px)] md:w-[344px]"
      :class="mobilePanelOpen ? 'translate-y-0' : 'translate-y-[120%] md:translate-y-0'"
    >
      <!-- Header -->
      <header class="flex items-center justify-between border-b border-slate-800/90 px-4 py-3.5">
        <div class="flex items-center gap-2.5">
          <div class="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-500/20 text-sky-300 border border-sky-500/30">
            <svg class="h-5 w-5" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                d="M12 3v1m0 0a9 9 0 00-9 9h18a9 9 0 00-9-9zm0 9v6a2 2 0 01-4 0"
              />
            </svg>
          </div>
          <div>
            <div class="flex items-center gap-2">
              <h1 class="text-base font-bold tracking-tight text-white">Payung</h1>
              <span
                class="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-300"
              >
                <span class="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" aria-hidden="true" />
                Live
              </span>
            </div>
            <p class="text-[11px] text-slate-400">
              Jabodetabek · {{ formatTimeWib(data?.updatedAt) }}
            </p>
          </div>
        </div>

        <div class="flex items-center gap-1.5">
          <button
            v-if="canInstall"
            type="button"
            class="inline-flex h-9 items-center rounded-xl border border-sky-500/40 bg-sky-500/15 px-2.5 text-[11px] font-semibold text-sky-200 transition hover:bg-sky-500/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
            @click="installApp"
          >
            Pasang
          </button>

          <button
            type="button"
            class="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-700 bg-slate-800/80 text-slate-300 transition hover:bg-slate-800 hover:text-white disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
            :disabled="isRefreshing || pending || isOffline"
            aria-label="Muat ulang data sungai"
            @click="handleManualRefresh"
          >
            <svg
              class="h-4 w-4"
              aria-hidden="true"
              :class="{ 'animate-spin': isRefreshing || pending }"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
            >
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
              />
            </svg>
          </button>
        </div>
      </header>

      <!-- Mode Tabs (Sungai | Hujan | Udara) + Search -->
      <div class="space-y-2.5 border-b border-slate-800/90 px-4 py-3">
        <div
          class="grid grid-cols-3 gap-1 rounded-xl border border-slate-800 bg-slate-950/70 p-1"
          role="tablist"
          aria-label="Mode pantauan"
        >
          <button
            type="button"
            role="tab"
            :aria-selected="activeMode === 'river'"
            class="min-h-[32px] rounded-lg px-2 py-1 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
            :class="
              activeMode === 'river'
                ? 'bg-slate-800 text-white shadow-sm'
                : 'text-slate-400 hover:text-slate-200'
            "
            @click="switchMode('river')"
          >
            Sungai
          </button>
          <button
            type="button"
            role="tab"
            :aria-selected="activeMode === 'rain'"
            class="inline-flex min-h-[32px] items-center justify-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
            :class="
              activeMode === 'rain'
                ? 'bg-slate-800 text-white shadow-sm'
                : 'text-slate-400 hover:text-slate-200'
            "
            @click="switchMode('rain')"
          >
            <span>Hujan</span>
            <span
              v-if="(rainData?.summary.raining || 0) > 0"
              class="rounded-full bg-sky-500/20 px-1.5 py-0.5 font-mono-num text-[10px] text-sky-300"
            >
              {{ rainData?.summary.raining }}
            </span>
          </button>
          <button
            type="button"
            role="tab"
            :aria-selected="activeMode === 'air'"
            class="inline-flex min-h-[32px] items-center justify-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
            :class="
              activeMode === 'air'
                ? 'bg-slate-800 text-white shadow-sm'
                : 'text-slate-400 hover:text-slate-200'
            "
            @click="switchMode('air')"
          >
            <span>Udara</span>
            <span
              v-if="(airData?.summary.unhealthyCount || 0) > 0"
              class="rounded-full bg-orange-500/20 px-1.5 py-0.5 font-mono-num text-[10px] text-orange-300"
            >
              {{ airData?.summary.unhealthyCount }}
            </span>
          </button>
        </div>

        <div class="flex items-center gap-2">
          <div class="relative flex-1">
            <label for="station-search" class="sr-only">Cari pos pantau</label>
            <svg
              class="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
            >
              <path stroke-linecap="round" stroke-linejoin="round" d="M21 21l-4.35-4.35M17 11a6 6 0 11-12 0 6 6 0 0112 0z" />
            </svg>
            <input
              id="station-search"
              v-model="search"
              type="search"
              :placeholder="
                activeMode === 'river'
                  ? 'Cari pos, sungai, atau DAS...'
                  : activeMode === 'rain'
                    ? 'Cari pos hujan atau DAS...'
                    : 'Cari stasiun kualitas udara...'
              "
              class="w-full rounded-xl border border-slate-700/90 bg-slate-950/70 py-2 pl-8 pr-3 text-xs text-slate-100 placeholder:text-slate-400 focus:border-sky-400 focus:bg-slate-950 focus:outline-none focus:ring-2 focus:ring-sky-400/20"
            />
          </div>
          <span class="shrink-0 text-[11px] font-medium text-slate-400 font-mono-num">
            {{
              activeMode === 'river'
                ? filteredStations.length
                : activeMode === 'rain'
                  ? filteredRainStations.length
                  : filteredAirStations.length
            }}
            pos
          </span>
        </div>
      </div>

      <!-- Station List (River or Rain) -->
      <div class="flex-1 overflow-y-auto px-3 py-2 thin-scroll" aria-label="Daftar pos pantau">
        <template v-if="activeMode === 'river'">
          <div v-if="pending && !filteredStations.length" class="py-10 text-center text-xs text-slate-400">
            Mengambil data pos pantau Jabodetabek…
          </div>

          <div v-else-if="!filteredStations.length" class="py-10 text-center text-xs text-slate-400">
            Tidak ada pos yang cocok dengan filter saat ini.
          </div>

          <ul v-else class="space-y-1">
            <li v-for="s in filteredStations" :key="s.id">
              <button
                type="button"
                class="flex min-h-[44px] w-full items-center justify-between gap-2 rounded-xl border px-2.5 py-2 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
                :class="
                  selectedId === s.id
                    ? 'border-sky-500/60 bg-sky-500/15'
                    : 'border-transparent hover:border-slate-800 hover:bg-slate-800/60'
                "
                @click="selectStation(s)"
              >
                <div class="flex min-w-0 items-center gap-2.5">
                  <span class="h-2.5 w-2.5 shrink-0 rounded-full" :class="statusDotClass(s.status)" aria-hidden="true" />
                  <div class="min-w-0">
                    <div class="truncate text-xs font-semibold text-slate-100">{{ s.name }}</div>
                    <div class="truncate text-[11px] text-slate-400">
                      {{ s.watershed || s.region || s.sourceLabel }}
                    </div>
                  </div>
                </div>

                <div class="shrink-0 text-right">
                  <div class="font-mono-num text-xs font-bold text-white">
                    {{ formatWaterValueFixed1(s.value, s.unit) }}
                  </div>
                  <span
                    class="mt-0.5 inline-block rounded-full px-1.5 py-0.5 text-[10px] font-semibold"
                    :class="statusPillClass(s.status)"
                  >
                    {{ s.statusLabel }}
                  </span>
                </div>
              </button>
            </li>
          </ul>
        </template>

        <template v-else-if="activeMode === 'rain'">
          <div v-if="!filteredRainStations.length" class="py-10 text-center text-xs text-slate-400">
            Tidak ada pos hujan yang cocok.
          </div>

          <ul v-else class="space-y-1">
            <li v-for="r in filteredRainStations" :key="r.id">
              <button
                type="button"
                class="flex min-h-[44px] w-full items-center justify-between gap-2 rounded-xl border px-2.5 py-2 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
                :class="
                  selectedRainId === r.id
                    ? 'border-sky-500/60 bg-sky-500/15'
                    : 'border-transparent hover:border-slate-800 hover:bg-slate-800/60'
                "
                @click="selectRainStation(r)"
              >
                <div class="flex min-w-0 items-center gap-2.5">
                  <span class="h-2.5 w-2.5 shrink-0 rounded-full" :class="rainDotClass(r.intensity)" aria-hidden="true" />
                  <div class="min-w-0">
                    <div class="truncate text-xs font-semibold text-slate-100">{{ r.name }}</div>
                    <div class="truncate text-[11px] text-slate-400">
                      {{ r.watershed || r.region || 'EWS PU (ARR)' }}
                    </div>
                  </div>
                </div>

                <div class="shrink-0 text-right">
                  <div class="font-mono-num text-xs font-bold text-white">
                    {{ formatNumberFixed1(r.rainfall1h) }} mm
                  </div>
                  <div class="text-[10px] text-slate-400">
                    {{ r.intensityLabel }}
                  </div>
                </div>
              </button>
            </li>
          </ul>
        </template>

        <template v-else>
          <div v-if="!airData?.enabled" class="py-10 text-center text-xs text-slate-400">
            Token WAQI belum dikonfigurasi.
          </div>
          <div v-else-if="!filteredAirStations.length" class="py-10 text-center text-xs text-slate-400">
            Tidak ada stasiun kualitas udara yang cocok.
          </div>

          <ul v-else class="space-y-1">
            <li v-for="a in filteredAirStations" :key="a.id">
              <button
                type="button"
                class="flex min-h-[44px] w-full items-center justify-between gap-2 rounded-xl border px-2.5 py-2 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
                :class="
                  selectedAirId === a.id
                    ? 'border-sky-500/60 bg-sky-500/15'
                    : 'border-transparent hover:border-slate-800 hover:bg-slate-800/60'
                "
                @click="selectAirStation(a)"
              >
                <div class="flex min-w-0 items-center gap-2.5">
                  <span class="h-2.5 w-2.5 shrink-0 rounded-full" :class="aqiDotClass(a.category)" aria-hidden="true" />
                  <div class="min-w-0">
                    <div class="truncate text-xs font-semibold text-slate-100">{{ a.name }}</div>
                    <div class="truncate text-[11px] text-slate-400">WAQI · US AQI</div>
                  </div>
                </div>

                <div class="shrink-0 text-right">
                  <div class="font-mono-num text-xs font-bold text-white">
                    {{ a.aqi !== null ? a.aqi : '—' }}
                  </div>
                  <div class="text-[10px] text-slate-400">
                    {{ a.categoryLabel }}
                  </div>
                </div>
              </button>
            </li>
          </ul>
        </template>
      </div>

      <!-- PJT II Compact Panel (PAM DKI & Kali Bekasi) -->
      <Pjt2Panel :data="pjt2Data" />

      <!-- Footer -->
      <footer class="border-t border-slate-800/90 bg-slate-950/60 px-4 py-2.5 text-[11px] text-slate-400">
        <div class="mb-1 flex flex-wrap items-center gap-2.5">
          <span
            v-for="src in data?.sources"
            :key="src.id"
            class="inline-flex items-center gap-1"
            :title="src.error || `${src.onlineCount}/${src.stationCount} online`"
          >
            <span class="h-1.5 w-1.5 rounded-full" :class="src.ok ? 'bg-emerald-400' : 'bg-red-400'" aria-hidden="true" />
            <span>{{ src.id === 'dsda' ? 'DSDA' : src.id === 'ewscilicis' ? 'EWS PU' : 'BBWS' }}</span>
          </span>
        </div>
        <p class="leading-relaxed text-slate-400">
          DSDA DKI · Kemen PU / BBWS · PJT II · BMKG · PetaBencana · RainViewer · WAQI · © OpenStreetMap / OpenFreeMap
        </p>
      </footer>
    </aside>

    <!-- Floating Detail Card (River Station, Flood Pump, or Rain Gauge) -->
    <Transition
      enter-active-class="transition duration-200 ease-out"
      enter-from-class="opacity-0 translate-y-2"
      enter-to-class="opacity-100 translate-y-0"
      leave-active-class="transition duration-150 ease-in"
      leave-from-class="opacity-100 translate-y-0"
      leave-to-class="opacity-0 translate-y-2"
    >
      <div
        v-if="selectedStation || selectedPump || selectedRain || selectedAir"
        class="fixed bottom-16 left-3 right-3 z-30 md:bottom-auto md:left-[368px] md:right-auto md:top-3 md:w-[356px]"
      >
        <StationDetailCard v-if="selectedStation" :station="selectedStation" @close="selectedId = null" />
        <PumpDetailCard v-else-if="selectedPump" :pump="selectedPump" @close="selectedPumpId = null" />
        <RainDetailCard v-else-if="selectedRain" :station="selectedRain" @close="selectedRainId = null" />
        <AirQualityDetailCard v-else-if="selectedAir" :station="selectedAir" @close="selectedAirId = null" />
      </div>
    </Transition>
  </main>
</template>
