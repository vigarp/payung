<script setup lang="ts">
import type { Pjt2Response } from '~/shared/types/river'
import { formatNumberFixed1 } from '~/utils/riverFormat'

const props = defineProps<{
  data: Pjt2Response | null
}>()

const expanded = ref(false)

const pamReadings = computed(() => (props.data?.readings || []).filter(r => r.category === 'pam'))
const weirReadings = computed(() => (props.data?.readings || []).filter(r => r.category === 'weir'))
const bekasiWeir = computed(() => weirReadings.value.find(r => r.id === 'pjt2-weir-bekasi') || null)
</script>

<template>
  <section
    v-if="(data?.readings.length || 0) > 0"
    aria-label="Data debit PJT II"
    class="border-t border-slate-800/90 bg-slate-950/40"
  >
    <button
      type="button"
      class="flex w-full items-center justify-between gap-2 px-4 py-2.5 text-left transition hover:bg-slate-800/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
      :aria-expanded="expanded"
      @click="expanded = !expanded"
    >
      <div class="min-w-0">
        <div class="text-[11px] font-semibold text-slate-200">PAM DKI &amp; Kali Bekasi</div>
        <div class="mt-0.5 truncate font-mono-num text-[10px] text-slate-400">
          PAM {{ formatNumberFixed1(data?.totalPamDebit ?? null) }} m³/s
          <span v-if="bekasiWeir"> · Bekasi {{ formatNumberFixed1(bekasiWeir.value) }} m³/s</span>
        </div>
      </div>

      <svg
        class="h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform duration-150"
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
      class="max-h-56 space-y-2.5 overflow-y-auto border-t border-slate-800/70 px-4 py-2.5 thin-scroll"
    >
      <div v-if="pamReadings.length">
        <div class="mb-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
          Intake Air Baku PAM DKI
        </div>
        <ul class="space-y-1">
          <li
            v-for="item in pamReadings"
            :key="item.id"
            class="flex items-center justify-between gap-2 text-xs"
          >
            <span class="truncate text-slate-300">{{ item.location }}</span>
            <span class="shrink-0 font-mono-num font-semibold text-sky-300">
              {{ formatNumberFixed1(item.value) }} {{ item.unit }}
            </span>
          </li>
        </ul>
      </div>

      <div v-if="weirReadings.length">
        <div class="mb-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
          Debit Bekasi &amp; Tarum Barat
        </div>
        <ul class="space-y-1">
          <li
            v-for="item in weirReadings"
            :key="item.id"
            class="flex items-center justify-between gap-2 text-xs"
          >
            <div class="min-w-0">
              <div class="truncate text-slate-300">{{ item.location }}</div>
              <div v-if="item.timestampLabel" class="truncate text-[10px] text-slate-500">
                {{ item.metric }} · {{ item.timestampLabel }}
              </div>
            </div>
            <span class="shrink-0 font-mono-num font-semibold text-slate-100">
              {{ formatNumberFixed1(item.value) }} {{ item.unit }}
            </span>
          </li>
        </ul>
      </div>
    </div>
  </section>
</template>
