<script setup lang="ts">
import type maplibregl from 'maplibre-gl'
import { JABODETABEK_MAP_DEFAULT } from '~/shared/constants/jabodetabek'
import type { NowcastAlert, PumpStation, RiverStation } from '~/shared/types/river'
import { formatWaterValueFixed1, getFillRatio, getStatusHexColor } from '~/utils/riverFormat'

const props = defineProps<{
  stations: RiverStation[]
  pumps: PumpStation[]
  nowcastAlerts: NowcastAlert[]
  selectedId: string | null
  selectedPumpId: string | null
}>()

const emit = defineEmits<{
  select: [station: RiverStation]
  selectPump: [pump: PumpStation]
}>()

const mapContainer = ref<HTMLDivElement | null>(null)
let mapLib: typeof maplibregl | null = null
let map: maplibregl.Map | null = null
const markers = new Map<string, maplibregl.Marker>()
const pumpMarkers = new Map<string, maplibregl.Marker>()

/**
 * Minimalist dark administrative vector style powered by OpenFreeMap (zero API key).
 * Shows only land/sea, administrative boundaries, and city/district/kelurahan labels.
 */
function buildMinimalDarkAdminStyle(): maplibregl.StyleSpecification {
  return {
    version: 8,
    glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
    sources: {
      openmaptiles: {
        type: 'vector',
        url: 'https://tiles.openfreemap.org/planet',
        attribution: '© OpenStreetMap · OpenFreeMap'
      }
    },
    layers: [
      {
        id: 'background',
        type: 'background',
        paint: {
          'background-color': '#0f172a'
        }
      },
      {
        id: 'water',
        type: 'fill',
        source: 'openmaptiles',
        'source-layer': 'water',
        paint: {
          'fill-color': '#070b14'
        }
      },
      {
        id: 'boundary-admin-minor',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'boundary',
        filter: ['all', ['==', ['get', 'maritime'], 0], ['>=', ['get', 'admin_level'], 5]],
        paint: {
          'line-color': '#334155',
          'line-width': 0.9,
          'line-dasharray': [3, 3],
          'line-opacity': 0.85
        }
      },
      {
        id: 'boundary-admin-major',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'boundary',
        filter: ['all', ['==', ['get', 'maritime'], 0], ['<=', ['get', 'admin_level'], 4]],
        paint: {
          'line-color': '#475569',
          'line-width': 1.35,
          'line-opacity': 0.95
        }
      },
      {
        id: 'place-village-kelurahan',
        type: 'symbol',
        source: 'openmaptiles',
        'source-layer': 'place',
        minzoom: 11.5,
        filter: ['match', ['get', 'class'], ['village', 'neighbourhood', 'quarter'], true, false],
        layout: {
          'text-field': ['coalesce', ['get', 'name:id'], ['get', 'name']],
          'text-font': ['Noto Sans Regular'],
          'text-size': ['interpolate', ['linear'], ['zoom'], 11.5, 10, 14, 12],
          'text-max-width': 8
        },
        paint: {
          'text-color': '#94a3b8',
          'text-halo-color': '#0f172a',
          'text-halo-width': 1.5
        }
      },
      {
        id: 'place-suburb-kecamatan',
        type: 'symbol',
        source: 'openmaptiles',
        'source-layer': 'place',
        minzoom: 10,
        filter: ['match', ['get', 'class'], ['suburb', 'town'], true, false],
        layout: {
          'text-field': ['coalesce', ['get', 'name:id'], ['get', 'name']],
          'text-font': ['Noto Sans Regular'],
          'text-size': ['interpolate', ['linear'], ['zoom'], 10, 10.5, 13, 13],
          'text-max-width': 9
        },
        paint: {
          'text-color': '#cbd5e1',
          'text-halo-color': '#0f172a',
          'text-halo-width': 1.8
        }
      },
      {
        id: 'place-city',
        type: 'symbol',
        source: 'openmaptiles',
        'source-layer': 'place',
        filter: ['==', ['get', 'class'], 'city'],
        layout: {
          'text-field': ['coalesce', ['get', 'name:id'], ['get', 'name']],
          'text-font': ['Noto Sans Regular'],
          'text-size': ['interpolate', ['linear'], ['zoom'], 9, 13, 13, 16],
          'text-letter-spacing': 0.04,
          'text-max-width': 10
        },
        paint: {
          'text-color': '#f1f5f9',
          'text-halo-color': '#0f172a',
          'text-halo-width': 2.2
        }
      }
    ]
  }
}

/**
 * Build marker DOM purely with createElement/textContent (zero innerHTML)
 * to eliminate DOM XSS surface for SonarQube & Aikido Security audits.
 */
function buildSafeMarkerElement(station: RiverStation, isSelected: boolean): HTMLButtonElement {
  const btn = document.createElement('button')
  btn.type = 'button'
  btn.className = 'river-marker-btn'

  const readingText = formatWaterValueFixed1(station.value, station.unit)
  btn.setAttribute('aria-label', `${station.name} ${readingText} (${station.statusLabel})`)

  const color = getStatusHexColor(station.status)
  const ratio = getFillRatio(station)
  const isAlert = station.status === 'siaga1' || station.status === 'siaga2' || station.status === 'siaga3'
  const showLabel = station.online || isSelected

  const wrap = document.createElement('span')
  wrap.className = `river-marker-wrap${isSelected ? ' is-selected' : ''}${isAlert ? ' is-alert' : ''}`

  if (isAlert) {
    const pulse = document.createElement('span')
    pulse.className = 'river-marker-pulse'
    pulse.style.backgroundColor = color
    wrap.appendChild(pulse)
  }

  const tube = document.createElement('span')
  tube.className = 'river-tube'
  tube.style.borderColor = isSelected ? '#f8fafc' : '#334155'

  const fill = document.createElement('span')
  fill.className = 'river-tube-fill'
  fill.style.height = `${Math.round(ratio * 100)}%`
  fill.style.backgroundColor = color
  tube.appendChild(fill)
  wrap.appendChild(tube)

  const pill = document.createElement('span')
  pill.className = `river-pill-label${showLabel ? ' always-visible' : ''}${!isAlert && !isSelected ? ' is-subtle' : ''}`
  if (isAlert) {
    pill.style.borderColor = color
    const dot = document.createElement('span')
    dot.className = 'dot'
    dot.style.backgroundColor = color
    pill.appendChild(dot)
  }

  const textNode = document.createElement('span')
  textNode.textContent = readingText
  pill.appendChild(textNode)
  wrap.appendChild(pill)

  btn.appendChild(wrap)

  btn.addEventListener('click', e => {
    e.stopPropagation()
    emit('select', station)
  })

  return btn
}

function syncMarkers() {
  if (!map || !mapLib) return

  for (const marker of markers.values()) {
    marker.remove()
  }
  markers.clear()

  for (const station of props.stations) {
    const isSelected = station.id === props.selectedId
    const el = buildSafeMarkerElement(station, isSelected)
    const marker = new mapLib.Marker({ element: el, anchor: 'center' })
      .setLngLat([station.lng, station.lat])
      .addTo(map)
    markers.set(station.id, marker)
  }
}

/**
 * Build spinning 3-blade pump turbine marker via safe SVG DOM API (zero innerHTML).
 */
function buildSafePumpElement(pump: PumpStation, isSelected: boolean): HTMLButtonElement {
  const btn = document.createElement('button')
  btn.type = 'button'
  btn.className = 'pump-marker-btn'
  btn.setAttribute(
    'aria-label',
    `Rumah Pompa ${pump.name}: ${pump.activePumps} dari ${pump.totalPumps} pompa aktif`
  )

  const badge = document.createElement('span')
  badge.className = `pump-badge${isSelected ? ' is-selected' : ''}`

  const svgNs = 'http://www.w3.org/2000/svg'
  const svg = document.createElementNS(svgNs, 'svg')
  svg.setAttribute('viewBox', '0 0 24 24')
  svg.setAttribute('class', 'pump-turbine-svg')
  svg.setAttribute('aria-hidden', 'true')

  const g = document.createElementNS(svgNs, 'g')
  g.setAttribute('fill', '#5b8ec2')

  const hub = document.createElementNS(svgNs, 'circle')
  hub.setAttribute('cx', '12')
  hub.setAttribute('cy', '12')
  hub.setAttribute('r', '2.2')
  g.appendChild(hub)

  for (const angle of [0, 120, 240]) {
    const blade = document.createElementNS(svgNs, 'path')
    blade.setAttribute('d', 'M12 10.2 C10.4 7.5 10.8 4.4 12.6 4.2 C14.5 4.0 15.1 7.2 13.1 10.2 Z')
    blade.setAttribute('transform', `rotate(${angle} 12 12)`)
    g.appendChild(blade)
  }

  svg.appendChild(g)
  badge.appendChild(svg)
  btn.appendChild(badge)

  btn.addEventListener('click', e => {
    e.stopPropagation()
    emit('selectPump', pump)
  })

  return btn
}

function syncPumpMarkers() {
  if (!map || !mapLib) return

  for (const marker of pumpMarkers.values()) {
    marker.remove()
  }
  pumpMarkers.clear()

  for (const pump of props.pumps) {
    if (!pump.isActive) continue
    const isSelected = pump.id === props.selectedPumpId
    const el = buildSafePumpElement(pump, isSelected)
    const marker = new mapLib.Marker({ element: el, anchor: 'center' })
      .setLngLat([pump.lng, pump.lat])
      .addTo(map)
    pumpMarkers.set(pump.id, marker)
  }
}

async function loadGeoLayers() {
  if (!map) return

  const [watersheds, rivers] = await Promise.all([
    $fetch('/api/geojson/watersheds').catch(() => null),
    $fetch('/api/geojson/rivers').catch(() => null)
  ])

  const beforeLabelId = map.getLayer('place-village-kelurahan') ? 'place-village-kelurahan' : undefined

  if (watersheds && map && !map.getSource('watersheds')) {
    map.addSource('watersheds', {
      type: 'geojson',
      data: watersheds as GeoJSON.GeoJSON
    })
    map.addLayer(
      {
        id: 'watersheds-fill',
        type: 'fill',
        source: 'watersheds',
        paint: {
          'fill-color': '#38bdf8',
          'fill-opacity': 0.06
        }
      },
      beforeLabelId
    )
    map.addLayer(
      {
        id: 'watersheds-outline',
        type: 'line',
        source: 'watersheds',
        paint: {
          'line-color': '#38bdf8',
          'line-width': 1,
          'line-dasharray': [4, 3],
          'line-opacity': 0.35
        }
      },
      beforeLabelId
    )
  }

  if (rivers && map && !map.getSource('rivers')) {
    map.addSource('rivers', {
      type: 'geojson',
      data: rivers as GeoJSON.GeoJSON
    })
    map.addLayer(
      {
        id: 'rivers-glow',
        type: 'line',
        source: 'rivers',
        layout: {
          'line-cap': 'round',
          'line-join': 'round'
        },
        paint: {
          'line-color': '#1e3a5f',
          'line-width': ['interpolate', ['linear'], ['zoom'], 9, 2.4, 13, 4.2],
          'line-opacity': 0.16
        }
      },
      beforeLabelId
    )
    map.addLayer(
      {
        id: 'rivers-line',
        type: 'line',
        source: 'rivers',
        layout: {
          'line-cap': 'round',
          'line-join': 'round'
        },
        paint: {
          'line-color': '#2b6cb0',
          'line-width': ['interpolate', ['linear'], ['zoom'], 9, 1.05, 13, 2.0],
          'line-opacity': 0.48
        }
      },
      beforeLabelId
    )
  }
}

function buildNowcastGeoJson(alerts: readonly NowcastAlert[]): GeoJSON.FeatureCollection {
  const features: GeoJSON.Feature[] = []
  for (const alert of alerts) {
    for (const ring of alert.polygons) {
      if (ring.length < 3) continue
      const closed =
        ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1]
          ? ring
          : [...ring, ring[0]]
      features.push({
        type: 'Feature',
        properties: { id: alert.id, headline: alert.headline },
        geometry: {
          type: 'Polygon',
          coordinates: [closed]
        }
      })
    }
  }
  return { type: 'FeatureCollection', features }
}

function syncNowcastLayer() {
  if (!map) return
  const geo = buildNowcastGeoJson(props.nowcastAlerts)
  const existing = map.getSource('bmkg-nowcast') as maplibregl.GeoJSONSource | undefined
  if (existing) {
    existing.setData(geo)
    return
  }

  const beforeLabelId = map.getLayer('place-village-kelurahan') ? 'place-village-kelurahan' : undefined
  map.addSource('bmkg-nowcast', {
    type: 'geojson',
    data: geo
  })
  map.addLayer(
    {
      id: 'bmkg-nowcast-fill',
      type: 'fill',
      source: 'bmkg-nowcast',
      paint: {
        'fill-color': '#f59e0b',
        'fill-opacity': 0.14
      }
    },
    beforeLabelId
  )
  map.addLayer(
    {
      id: 'bmkg-nowcast-outline',
      type: 'line',
      source: 'bmkg-nowcast',
      paint: {
        'line-color': '#fbbf24',
        'line-width': 1.2,
        'line-dasharray': [3, 2],
        'line-opacity': 0.65
      }
    },
    beforeLabelId
  )
}

function flyToCoords(lat: number, lng: number) {
  if (!map) return
  map.flyTo({
    center: [lng, lat],
    zoom: Math.max(map.getZoom(), 12.6),
    duration: 700,
    essential: true
  })
}

function flyToStation(station: RiverStation) {
  flyToCoords(station.lat, station.lng)
}

function resetView() {
  if (!map) return
  map.flyTo({
    center: [...JABODETABEK_MAP_DEFAULT.center] as [number, number],
    zoom: JABODETABEK_MAP_DEFAULT.zoom,
    duration: 650
  })
}

defineExpose({ flyToStation, flyToCoords, resetView })

onMounted(async () => {
  if (!mapContainer.value) return

  const mod = await import('maplibre-gl')
  mapLib = mod.default

  map = new mapLib.Map({
    container: mapContainer.value,
    style: buildMinimalDarkAdminStyle(),
    center: [...JABODETABEK_MAP_DEFAULT.center] as [number, number],
    zoom: JABODETABEK_MAP_DEFAULT.zoom,
    minZoom: JABODETABEK_MAP_DEFAULT.minZoom,
    maxZoom: JABODETABEK_MAP_DEFAULT.maxZoom,
    maxBounds: [
      [...JABODETABEK_MAP_DEFAULT.maxBounds[0]] as [number, number],
      [...JABODETABEK_MAP_DEFAULT.maxBounds[1]] as [number, number]
    ]
  })

  map.addControl(new mapLib.NavigationControl({ showCompass: false }), 'top-right')

  map.on('load', async () => {
    await loadGeoLayers()
    syncNowcastLayer()
    syncMarkers()
    syncPumpMarkers()
  })
})

onBeforeUnmount(() => {
  for (const marker of markers.values()) {
    marker.remove()
  }
  markers.clear()
  for (const marker of pumpMarkers.values()) {
    marker.remove()
  }
  pumpMarkers.clear()
  map?.remove()
  map = null
})

watch(
  () => [props.stations, props.selectedId],
  () => {
    syncMarkers()
  },
  { deep: false }
)

watch(
  () => [props.pumps, props.selectedPumpId],
  () => {
    syncPumpMarkers()
  },
  { deep: false }
)

watch(
  () => props.nowcastAlerts,
  () => {
    syncNowcastLayer()
  },
  { deep: false }
)
</script>

<template>
  <div ref="mapContainer" class="h-full w-full" role="region" aria-label="Peta interaktif sungai Jabodetabek" />
</template>

<style>
.river-marker-btn {
  background: transparent;
  border: none;
  padding: 0;
  cursor: pointer;
}

.river-marker-btn:focus-visible .river-tube {
  outline: 2px solid #38bdf8;
  outline-offset: 2px;
}

.river-marker-wrap {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  transform: translateZ(0);
}

.river-tube {
  position: relative;
  display: flex;
  align-items: flex-end;
  width: 11px;
  height: 24px;
  border-radius: 9999px;
  background: #1e293b;
  border: 1.5px solid #334155;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.55);
  overflow: hidden;
  transition: transform 0.15s ease;
}

.river-marker-btn:hover .river-tube,
.river-marker-wrap.is-selected .river-tube {
  transform: scale(1.24);
}

.river-tube-fill {
  width: 100%;
  border-radius: 0 0 9999px 9999px;
  transition: height 0.25s ease;
}

.river-marker-pulse {
  position: absolute;
  left: -4px;
  top: 2px;
  width: 19px;
  height: 20px;
  border-radius: 9999px;
  opacity: 0.4;
  animation: payungPulse 2s ease-out infinite;
  pointer-events: none;
}

@keyframes payungPulse {
  0% {
    transform: scale(0.9);
    opacity: 0.5;
  }
  70% {
    transform: scale(1.9);
    opacity: 0;
  }
  100% {
    transform: scale(1.9);
    opacity: 0;
  }
}

.river-pill-label {
  display: none;
  align-items: center;
  gap: 4px;
  padding: 2px 6px;
  border-radius: 6px;
  background: rgba(15, 23, 42, 0.92);
  border: 1px solid rgba(71, 85, 105, 0.9);
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.45);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 10.5px;
  font-weight: 600;
  color: #f8fafc;
  white-space: nowrap;
  pointer-events: none;
}

.river-pill-label.is-subtle {
  padding: 1px 5px;
  background: rgba(15, 23, 42, 0.78);
  border-color: rgba(51, 65, 85, 0.75);
  font-size: 10px;
  font-weight: 500;
  color: #cbd5e1;
}

.river-pill-label .dot {
  width: 6px;
  height: 6px;
  border-radius: 9999px;
}

.river-pill-label.always-visible,
.river-marker-btn:hover .river-pill-label {
  display: inline-flex;
}

.pump-marker-btn {
  background: transparent;
  border: none;
  padding: 0;
  cursor: pointer;
}

.pump-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  padding: 2px;
  border-radius: 9999px;
  background: rgba(15, 23, 42, 0.9);
  border: 1.5px solid #2c5282;
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.45);
  transition: transform 0.15s ease, border-color 0.15s ease;
}

.pump-marker-btn:hover .pump-badge,
.pump-badge.is-selected {
  transform: scale(1.2);
  border-color: #93c5fd;
}

.pump-turbine-svg {
  width: 14px;
  height: 14px;
  animation: payungSpin 2.4s linear infinite;
}

@keyframes payungSpin {
  from {
    transform: rotate(0deg);
  }
  to {
    transform: rotate(360deg);
  }
}
</style>
