<script setup lang="ts">
import type { RiverThresholds, WaterUnit } from '~/shared/types/river'
import { computeSparklineGeometry, formatNumberId, formatTimeWib } from '~/utils/riverFormat'

const props = defineProps<{
  history: Array<[string, number]>
  thresholds: RiverThresholds
  unit: WaterUnit
}>()

const WIDTH = 308
const HEIGHT = 124
const PAD_LEFT = 38
const PAD_RIGHT = 24

const points = computed(() =>
  computeSparklineGeometry(props.history, props.thresholds, WIDTH, HEIGHT, PAD_LEFT, PAD_RIGHT)
)
</script>

<template>
  <div class="rounded-xl border border-slate-800 bg-slate-950/70 p-2.5">
    <div class="mb-1.5 flex items-center justify-between text-[11px] text-slate-400">
      <span class="font-medium text-slate-300">Tinggi Muka Air</span>
      <span v-if="points" class="font-mono-num">
        {{ formatNumberId(points.min) }}–{{ formatNumberId(points.max) }} {{ unit }}
      </span>
    </div>

    <div v-if="points">
      <svg
        :viewBox="`0 0 ${WIDTH} ${HEIGHT}`"
        class="h-32 w-full overflow-visible"
        role="img"
        :aria-label="`Grafik Tinggi Muka Air antara ${formatNumberId(points.min)} sampai ${formatNumberId(points.max)} ${unit}`"
      >
        <defs>
          <linearGradient id="riverFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#38bdf8" stop-opacity="0.26" />
            <stop offset="100%" stop-color="#38bdf8" stop-opacity="0.02" />
          </linearGradient>
        </defs>

        <!-- Transparent colored Siaga background zones -->
        <g v-for="zone in points.zones" :key="zone.id">
          <rect
            :x="points.padLeft"
            :y="zone.y"
            :width="WIDTH - points.padLeft - points.padRight"
            :height="zone.height"
            :fill="zone.color"
            :fill-opacity="zone.opacity"
          />
          <text
            v-if="zone.id !== 'normal' && zone.height >= 10"
            :x="WIDTH - points.padRight + 4"
            :y="zone.y + zone.height / 2 + 3"
            text-anchor="start"
            :fill="zone.color"
            font-size="8"
            font-weight="600"
            font-family="ui-monospace, SFMono-Regular, Menlo, monospace"
            opacity="0.9"
          >
            {{ zone.label }}
          </text>
        </g>

        <!-- Horizontal Y-axis dashed gridlines & tick labels -->
        <g v-for="(tick, idx) in points.yTicks" :key="idx">
          <line
            :x1="points.padLeft"
            :x2="WIDTH - points.padRight"
            :y1="tick.y"
            :y2="tick.y"
            :stroke="tick.color || '#334155'"
            stroke-width="0.85"
            stroke-dasharray="2 3"
            opacity="0.55"
          />
          <text
            :x="points.padLeft - 5"
            :y="tick.y + 3"
            text-anchor="end"
            :fill="tick.color || '#94a3b8'"
            font-size="8.5"
            font-family="ui-monospace, SFMono-Regular, Menlo, monospace"
          >
            {{ tick.label }}
          </text>
        </g>

        <!-- Water level series -->
        <polygon :points="points.area" fill="url(#riverFill)" />
        <polyline
          :points="points.polyline"
          fill="none"
          stroke="#38bdf8"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
        />

        <circle
          :cx="points.coords[points.coords.length - 1].x"
          :cy="points.coords[points.coords.length - 1].y"
          r="3.4"
          fill="#38bdf8"
          stroke="#0f172a"
          stroke-width="1.5"
        />
      </svg>

      <div class="mt-1 flex items-center justify-between pl-9 pr-5 text-[10px] text-slate-400 font-mono-num">
        <span>{{ formatTimeWib(points.firstTs) }}</span>
        <span>{{ points.coords.length }} titik</span>
        <span>{{ formatTimeWib(points.lastTs) }}</span>
      </div>
    </div>

    <div v-else class="py-5 text-center text-xs text-slate-400">
      Belum ada data riwayat untuk pos ini.
    </div>
  </div>
</template>
