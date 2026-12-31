<script setup lang="ts">
import type { NowcastAlert } from '~/shared/types/river'
import { formatTimeWib } from '~/utils/riverFormat'

const props = defineProps<{
  alerts: NowcastAlert[]
}>()

const expanded = ref(false)

const primaryAlert = computed(() => props.alerts[0] || null)
</script>

<template>
  <div
    v-if="primaryAlert"
    class="pointer-events-auto fixed left-3 right-3 top-3 z-30 md:left-1/2 md:right-auto md:w-[420px] md:-translate-x-1/2"
  >
    <div
      class="overflow-hidden rounded-2xl border border-amber-500/40 bg-slate-900/95 text-slate-100 shadow-2xl backdrop-blur-md"
    >
      <button
        type="button"
        class="flex w-full items-center justify-between gap-2.5 px-3.5 py-2.5 text-left transition hover:bg-amber-500/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
        :aria-expanded="expanded"
        @click="expanded = !expanded"
      >
        <div class="flex min-w-0 items-center gap-2">
          <span class="h-2 w-2 shrink-0 rounded-full bg-amber-400 animate-pulse" aria-hidden="true" />
          <div class="min-w-0">
            <div class="truncate text-xs font-semibold text-amber-200">
              {{ primaryAlert.headline }}
            </div>
            <div class="text-[11px] text-slate-400">
              BMKG Nowcast
              <span v-if="primaryAlert.expiresAt"> · s/d {{ formatTimeWib(primaryAlert.expiresAt) }}</span>
              <span v-if="alerts.length > 1"> · +{{ alerts.length - 1 }} wilayah lain</span>
            </div>
          </div>
        </div>

        <svg
          class="h-4 w-4 shrink-0 text-slate-400 transition-transform duration-150"
          :class="{ 'rotate-180': expanded }"
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
        >
          <path stroke-linecap="round" stroke-linejoin="round" d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      <div
        v-if="expanded"
        class="max-h-60 space-y-2.5 overflow-y-auto border-t border-slate-800 px-3.5 py-3 text-xs thin-scroll"
      >
        <article
          v-for="alert in alerts"
          :key="alert.id"
          class="rounded-xl border border-slate-800 bg-slate-950/70 p-2.5"
        >
          <div class="flex items-center justify-between gap-2">
            <h3 class="font-semibold text-amber-200">{{ alert.headline }}</h3>
            <span v-if="alert.expiresAt" class="shrink-0 font-mono-num text-[10px] text-slate-400">
              s/d {{ formatTimeWib(alert.expiresAt) }}
            </span>
          </div>
          <p class="mt-1 leading-relaxed text-[11px] text-slate-300">
            {{ alert.description }}
          </p>
        </article>
        <p class="text-[10px] text-slate-400">
          Sumber resmi: Peringatan Dini Cuaca BMKG (CAP / public domain)
        </p>
      </div>
    </div>
  </div>
</template>
