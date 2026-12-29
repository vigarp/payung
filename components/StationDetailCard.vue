<script setup lang="ts">
import { SOURCE_META } from '~/shared/constants/jabodetabek'
import type { RiverStation } from '~/shared/types/river'
import { formatDateTimeWib, formatNumberFixed1, formatNumberId } from '~/utils/riverFormat'

const props = defineProps<{
  station: RiverStation
}>()

defineEmits<{
  close: []
}>()

const statusClasses = computed(() => {
  switch (props.station.status) {
    case 'siaga1':
      return 'bg-red-500/20 text-red-300 border-red-500/40'
    case 'siaga2':
      return 'bg-orange-500/20 text-orange-300 border-orange-500/40'
    case 'siaga3':
      return 'bg-amber-500/20 text-amber-300 border-amber-500/40'
    case 'offline':
      return 'bg-slate-800 text-slate-400 border-slate-700'
    default:
      return 'bg-sky-500/15 text-sky-300 border-sky-500/30'
  }
})
</script>

<template>
  <section
    role="dialog"
    aria-labelledby="station-detail-title"
    class="rounded-2xl border border-slate-800 bg-slate-900/95 p-4 text-slate-100 shadow-2xl backdrop-blur-md"
  >
    <div class="flex items-start justify-between gap-2">
      <div class="min-w-0">
        <div class="flex flex-wrap items-center gap-1.5">
          <span
            class="inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold"
            :class="statusClasses"
          >
            {{ station.statusLabel }}
          </span>
          <span
            v-for="src in station.mergedSources"
            :key="src"
            class="inline-flex items-center rounded-full bg-slate-800 px-2 py-0.5 text-[10px] font-medium text-slate-300"
          >
            {{ SOURCE_META[src].short }}
          </span>
        </div>
        <h3 id="station-detail-title" class="mt-1.5 text-base font-bold leading-snug text-white">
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
        aria-label="Tutup detail pos"
        @click="$emit('close')"
      >
        <svg class="h-4 w-4" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
        </svg>
      </button>
    </div>

    <div class="mt-3 flex items-end justify-between rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-2.5">
      <div>
        <div class="text-[11px] font-medium text-slate-400">
          {{ station.unit === 'mdpl' ? 'Elevasi Muka Air' : 'Tinggi Muka Air (TMA)' }}
        </div>
        <div class="mt-0.5 flex items-baseline gap-1">
          <span class="font-mono-num text-2xl font-bold text-white">{{ formatNumberFixed1(station.value) }}</span>
          <span class="text-xs font-semibold text-slate-400">{{ station.unit }}</span>
        </div>
      </div>

      <div class="text-right">
        <div
          v-if="station.delta1h !== null && Math.abs(station.delta1h) >= 0.5"
          class="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold font-mono-num"
          :class="station.delta1h > 0 ? 'bg-red-500/20 text-red-300' : 'bg-emerald-500/20 text-emerald-300'"
        >
          <span aria-hidden="true">{{ station.delta1h > 0 ? '↑' : '↓' }}</span>
          <span>{{ Math.abs(station.delta1h) }} {{ station.unit }}</span>
        </div>
        <div
          v-else-if="station.trend === 'const'"
          class="inline-flex items-center rounded-full bg-slate-800 px-2 py-0.5 text-[11px] font-medium text-slate-300"
        >
          Stabil
        </div>
        <div v-if="station.debit !== null" class="mt-1 text-[11px] text-slate-400 font-mono-num">
          Debit: <strong class="text-slate-200">{{ formatNumberId(station.debit) }} m³/s</strong>
        </div>
      </div>
    </div>

    <div class="mt-3">
      <StationSparkline :history="station.history" :thresholds="station.thresholds" :unit="station.unit" />
    </div>

    <div
      v-if="station.affectedAreas"
      class="mt-2.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-2 text-[11px] text-amber-200"
    >
      <span class="font-semibold">Wilayah pantauan hilir:</span> {{ station.affectedAreas }}
    </div>

    <div class="mt-3 flex items-center justify-between border-t border-slate-800 pt-2 text-[11px] text-slate-400">
      <span>Update: {{ formatDateTimeWib(station.readingAt) }}</span>
      <span class="font-mono-num">{{ station.lat.toFixed(4) }}, {{ station.lng.toFixed(4) }}</span>
    </div>
  </section>
</template>
