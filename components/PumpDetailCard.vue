<script setup lang="ts">
import type { PumpStation } from '~/shared/types/river'
import { formatDateTimeWib } from '~/utils/riverFormat'

defineProps<{
  pump: PumpStation
}>()

defineEmits<{
  close: []
}>()
</script>

<template>
  <section
    role="dialog"
    aria-labelledby="pump-detail-title"
    class="rounded-2xl border border-slate-800 bg-slate-900/95 p-4 text-slate-100 shadow-2xl backdrop-blur-md"
  >
    <div class="flex items-start justify-between gap-2">
      <div class="min-w-0">
        <div class="flex flex-wrap items-center gap-1.5">
          <span
            class="inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-semibold"
            :class="
              pump.isActive
                ? 'border-sky-500/40 bg-sky-500/20 text-sky-300'
                : 'border-slate-700 bg-slate-800 text-slate-400'
            "
          >
            <span
              class="h-1.5 w-1.5 rounded-full"
              :class="pump.isActive ? 'bg-sky-400 animate-pulse' : 'bg-slate-500'"
              aria-hidden="true"
            />
            {{ pump.isActive ? 'Pompa Aktif' : 'Standby' }}
          </span>
          <span class="inline-flex items-center rounded-full bg-slate-800 px-2 py-0.5 text-[10px] font-medium text-slate-300">
            DSDA DKI
          </span>
        </div>
        <h3 id="pump-detail-title" class="mt-1.5 text-base font-bold leading-snug text-white">
          {{ pump.name }}
        </h3>
        <p v-if="pump.authority" class="mt-0.5 text-xs text-slate-400">
          {{ pump.authority }}
        </p>
      </div>

      <button
        type="button"
        class="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-800 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
        aria-label="Tutup detail rumah pompa"
        @click="$emit('close')"
      >
        <svg class="h-4 w-4" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
        </svg>
      </button>
    </div>

    <div class="mt-3 grid grid-cols-3 gap-2 rounded-xl border border-slate-800 bg-slate-950/70 p-3 text-center">
      <div>
        <div class="font-mono-num text-xl font-bold text-sky-300">{{ pump.activePumps }}</div>
        <div class="text-[10px] font-medium text-slate-400">Aktif</div>
      </div>
      <div class="border-x border-slate-800">
        <div class="font-mono-num text-xl font-bold text-slate-200">{{ pump.idlePumps }}</div>
        <div class="text-[10px] font-medium text-slate-400">Siaga</div>
      </div>
      <div>
        <div class="font-mono-num text-xl font-bold text-white">{{ pump.totalPumps }}</div>
        <div class="text-[10px] font-medium text-slate-400">Total Unit</div>
      </div>
    </div>

    <div v-if="pump.address" class="mt-3 text-xs leading-relaxed text-slate-300">
      <span class="text-slate-400">Lokasi:</span> {{ pump.address }}
    </div>

    <div class="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
      <span v-if="pump.totalGenset > 0" class="rounded-md bg-slate-800/90 px-2 py-0.5 font-mono-num">
        Genset: {{ pump.totalGenset }}
      </span>
      <span v-if="pump.weather" class="rounded-md bg-slate-800/90 px-2 py-0.5">
        Cuaca: {{ pump.weather }}
      </span>
    </div>

    <div class="mt-3 flex items-center justify-between border-t border-slate-800 pt-2 text-[11px] text-slate-400">
      <span>Update: {{ formatDateTimeWib(pump.updatedAt) }}</span>
      <span class="font-mono-num">{{ pump.lat.toFixed(4) }}, {{ pump.lng.toFixed(4) }}</span>
    </div>
  </section>
</template>
