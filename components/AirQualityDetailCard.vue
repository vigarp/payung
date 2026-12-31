<script setup lang="ts">
import type { AirQualityStation } from '~/shared/types/river'
import { formatDateTimeWib } from '~/utils/riverFormat'

const props = defineProps<{
  station: AirQualityStation
}>()

defineEmits<{
  close: []
}>()

const badgeClasses = computed(() => {
  switch (props.station.category) {
    case 'good':
      return 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
    case 'moderate':
      return 'bg-amber-500/20 text-amber-300 border-amber-500/40'
    case 'sensitive':
      return 'bg-orange-500/20 text-orange-300 border-orange-500/40'
    case 'unhealthy':
      return 'bg-red-500/20 text-red-300 border-red-500/40'
    case 'very_unhealthy':
      return 'bg-purple-500/20 text-purple-300 border-purple-500/40'
    case 'hazardous':
      return 'bg-rose-600/25 text-rose-200 border-rose-500/50'
    default:
      return 'bg-slate-800 text-slate-400 border-slate-700'
  }
})

const guidance = computed(() => {
  switch (props.station.category) {
    case 'good':
      return 'Kualitas udara baik untuk aktivitas luar ruang.'
    case 'moderate':
      return 'Dapat diterima; kelompok sangat sensitif sebaiknya memantau gejala.'
    case 'sensitive':
      return 'Kelompok sensitif (anak, lansia, asma) sebaiknya kurangi aktivitas luar yang berat.'
    case 'unhealthy':
      return 'Tidak sehat — disarankan pakai masker & kurangi aktivitas di luar ruang.'
    case 'very_unhealthy':
      return 'Sangat tidak sehat — hindari aktivitas luar ruang dan tutup ventilasi.'
    case 'hazardous':
      return 'Berbahaya — tetap di dalam ruangan dengan penyaring udara jika tersedia.'
    default:
      return 'Data indeks kualitas udara sedang tidak tersedia.'
  }
})
</script>

<template>
  <section
    role="dialog"
    aria-labelledby="aqi-detail-title"
    class="rounded-2xl border border-slate-800 bg-slate-900/95 p-4 text-slate-100 shadow-2xl backdrop-blur-md"
  >
    <div class="flex items-start justify-between gap-2">
      <div class="min-w-0">
        <div class="flex flex-wrap items-center gap-1.5">
          <span
            class="inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold"
            :class="badgeClasses"
          >
            {{ station.categoryLabel }}
          </span>
          <span class="inline-flex items-center rounded-full bg-slate-800 px-2 py-0.5 text-[10px] font-medium text-slate-300">
            WAQI
          </span>
        </div>
        <h3 id="aqi-detail-title" class="mt-1.5 text-base font-bold leading-snug text-white">
          {{ station.name }}
        </h3>
      </div>

      <button
        type="button"
        class="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-800 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
        aria-label="Tutup detail stasiun udara"
        @click="$emit('close')"
      >
        <svg class="h-4 w-4" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
        </svg>
      </button>
    </div>

    <div class="mt-3 flex items-end justify-between rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-2.5">
      <div>
        <div class="text-[11px] font-medium text-slate-400">Indeks Kualitas Udara (US AQI)</div>
        <div class="mt-0.5 flex items-baseline gap-1.5">
          <span class="font-mono-num text-2xl font-bold text-white">
            {{ station.aqi !== null ? station.aqi : '—' }}
          </span>
          <span class="text-xs font-semibold text-slate-400">AQI</span>
        </div>
      </div>

      <div class="text-right text-[11px] text-slate-400">
        Skala EPA / WAQI
      </div>
    </div>

    <p class="mt-2.5 text-xs leading-relaxed text-slate-300">
      {{ guidance }}
    </p>

    <div class="mt-3 flex items-center justify-between border-t border-slate-800 pt-2 text-[11px] text-slate-400">
      <span>Update: {{ formatDateTimeWib(station.readingAt) }}</span>
      <span class="font-mono-num">{{ station.lat.toFixed(4) }}, {{ station.lng.toFixed(4) }}</span>
    </div>
  </section>
</template>
