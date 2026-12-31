<script setup lang="ts">
import type { RainStation } from '~/shared/types/river'
import { formatDateTimeWib, formatNumberFixed1 } from '~/utils/riverFormat'

const props = defineProps<{
  station: RainStation
}>()

defineEmits<{
  close: []
}>()

const badgeClass = computed(() => {
  switch (props.station.intensity) {
    case 'extreme':
      return 'border-red-500/40 bg-red-500/20 text-red-300'
    case 'heavy':
      return 'border-orange-500/40 bg-orange-500/20 text-orange-300'
    case 'moderate':
      return 'border-amber-500/40 bg-amber-500/20 text-amber-300'
    case 'light':
      return 'border-sky-500/40 bg-sky-500/20 text-sky-300'
    default:
      return 'border-slate-700 bg-slate-800 text-slate-300'
  }
})
</script>

<template>
  <section
    role="dialog"
    aria-labelledby="rain-detail-title"
    class="rounded-2xl border border-slate-800 bg-slate-900/95 p-4 text-slate-100 shadow-2xl backdrop-blur-md"
  >
    <div class="flex items-start justify-between gap-2">
      <div class="min-w-0">
        <div class="flex flex-wrap items-center gap-1.5">
          <span
            class="inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold"
            :class="badgeClass"
          >
            {{ station.intensityLabel }}
          </span>
          <span class="inline-flex items-center rounded-full bg-slate-800 px-2 py-0.5 text-[10px] font-medium text-slate-300">
            EWS PU (ARR)
          </span>
        </div>
        <h3 id="rain-detail-title" class="mt-1.5 text-base font-bold leading-snug text-white">
          {{ station.name }}
        </h3>
        <p class="mt-0.5 text-xs text-slate-400">
          <span v-if="station.watershed">{{ station.watershed }}</span>
          <span v-if="station.watershed && station.region"> · </span>
          <span v-if="station.region">{{ station.region }}</span>
        </p>
      </div>

      <button
        type="button"
        class="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-800 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
        aria-label="Tutup detail pos hujan"
        @click="$emit('close')"
      >
        <svg class="h-4 w-4" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
        </svg>
      </button>
    </div>

    <div class="mt-3 grid grid-cols-2 gap-2 rounded-xl border border-slate-800 bg-slate-950/70 p-3">
      <div>
        <div class="text-[11px] font-medium text-slate-400">1 Jam Terakhir</div>
        <div class="mt-0.5 flex items-baseline gap-1">
          <span class="font-mono-num text-2xl font-bold text-white">
            {{ formatNumberFixed1(station.rainfall1h) }}
          </span>
          <span class="text-xs font-semibold text-slate-400">mm</span>
        </div>
      </div>

      <div class="border-l border-slate-800 pl-3">
        <div class="text-[11px] font-medium text-slate-400">Akumulasi Harian</div>
        <div class="mt-0.5 flex items-baseline gap-1">
          <span class="font-mono-num text-2xl font-bold text-sky-300">
            {{ formatNumberFixed1(station.rainfallDaily) }}
          </span>
          <span class="text-xs font-semibold text-slate-400">mm</span>
        </div>
      </div>
    </div>

    <div class="mt-3 flex items-center justify-between border-t border-slate-800 pt-2 text-[11px] text-slate-400">
      <span>Update: {{ formatDateTimeWib(station.readingAt) }}</span>
      <span class="font-mono-num">{{ station.lat.toFixed(4) }}, {{ station.lng.toFixed(4) }}</span>
    </div>
  </section>
</template>
