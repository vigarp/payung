<script setup lang="ts">
import type maplibregl from 'maplibre-gl'
import { JABODETABEK_MAP_DEFAULT } from '~/shared/constants/jabodetabek'
import type {
  AirQualityStation,
  AqiCategory,
  FloodArea,
  NowcastAlert,
  PumpStation,
  RadarFrame,
  RainIntensity,
  RainStation,
  RiverStation
} from '~/shared/types/river'
import {
  formatNumberFixed1,
  formatTimeWib,
  formatWaterValueFixed1,
  getFillRatio,
  getStatusHexColor
} from '~/utils/riverFormat'

const props = defineProps<{
  mode: 'river' | 'rain' | 'air'
  stations: RiverStation[]
  rainStations: RainStation[]
  airStations: AirQualityStation[]
  pumps: PumpStation[]
  nowcastAlerts: NowcastAlert[]
  floodAreas: FloodArea[]
  radarFrames: RadarFrame[]
  selectedId: string | null
  selectedPumpId: string | null
  selectedRainId: string | null
  selectedAirId: string | null
}>()

const emit = defineEmits<{
  select: [station: RiverStation]
  selectPump: [pump: PumpStation]
  selectRain: [station: RainStation]
  selectAir: [station: AirQualityStation]
}>()

const mapContainer = ref<HTMLDivElement | null>(null)
let mapLib: typeof maplibregl | null = null
let map: maplibregl.Map | null = null
const markers = new Map<string, maplibregl.Marker>()
const pumpMarkers = new Map<string, maplibregl.Marker>()
const rainMarkers = new Map<string, maplibregl.Marker>()
const airMarkers = new Map<string, maplibregl.Marker>()

const radarIndex = ref(0)
const isRadarPlaying = ref(false)
let radarTimer: ReturnType<typeof setInterval> | null = null
let currentRadarUrl: string | null = null

const activeRadarFrame = computed<RadarFrame | null>(() => {
  if (props.radarFrames.length === 0) return null
  const clamped = Math.min(Math.max(0, radarIndex.value), props.radarFrames.length - 1)
  return props.radarFrames[clamped] || null
})

const activeRadarTimeLabel = computed(() => {
  if (!activeRadarFrame.value) return ''
  return formatTimeWib(new Date(activeRadarFrame.value.time * 1000).toISOString())
})

function stopRadarPlayback() {
  isRadarPlaying.value = false
  if (radarTimer) {
    clearInterval(radarTimer)
    radarTimer = null
  }
}

function toggleRadarPlayback() {
  if (isRadarPlaying.value) {
    stopRadarPlayback()
    return
  }
  if (props.radarFrames.length <= 1) return
  isRadarPlaying.value = true
  radarTimer = setInterval(() => {
    if (props.mode !== 'rain' || props.radarFrames.length <= 1) {
      stopRadarPlayback()
      return
    }
    radarIndex.value = (radarIndex.value + 1) % props.radarFrames.length
  }, 750)
}

function onRadarSliderInput(event: Event) {
  stopRadarPlayback()
  const target = event.target as HTMLInputElement
  const next = Number(target.value)
  if (Number.isFinite(next)) {
    radarIndex.value = next
  }
}

function syncRadarLayer() {
  if (!map || !map.isStyleLoaded()) return

  const showRadar = props.mode === 'rain' && activeRadarFrame.value !== null
  if (!showRadar) {
    stopRadarPlayback()
    if (map.getLayer('rainviewer-radar-layer')) {
      map.setLayoutProperty('rainviewer-radar-layer', 'visibility', 'none')
    }
    return
  }

  const tileUrl = activeRadarFrame.value!.tileUrl
  if (currentRadarUrl === tileUrl && map.getLayer('rainviewer-radar-layer')) {
    map.setLayoutProperty('rainviewer-radar-layer', 'visibility', 'visible')
    return
  }

  if (map.getLayer('rainviewer-radar-layer')) {
    map.removeLayer('rainviewer-radar-layer')
  }
  if (map.getSource('rainviewer-radar')) {
    map.removeSource('rainviewer-radar')
  }

  const beforeId = map.getLayer('bmkg-nowcast-fill')
    ? 'bmkg-nowcast-fill'
    : map.getLayer('place-village-kelurahan')
      ? 'place-village-kelurahan'
      : undefined

  map.addSource('rainviewer-radar', {
    type: 'raster',
    tiles: [tileUrl],
    tileSize: 512,
    maxzoom: 7,
    attribution: '© RainViewer'
  })

  map.addLayer(
    {
      id: 'rainviewer-radar-layer',
      type: 'raster',
      source: 'rainviewer-radar',
      paint: {
        'raster-opacity': 0.52,
        'raster-fade-duration': 150
      }
    },
    beforeId
  )
  currentRadarUrl = tileUrl
}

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

  if (props.mode !== 'river') return

  for (const station of props.stations) {
    const isSelected = station.id === props.selectedId
    const el = buildSafeMarkerElement(station, isSelected)
    const marker = new mapLib.Marker({ element: el, anchor: 'center' })
      .setLngLat([station.lng, station.lat])
      .addTo(map)
    markers.set(station.id, marker)
  }
}

function getRainColor(intensity: RainIntensity): string {
  switch (intensity) {
    case 'extreme':
      return '#ef4444'
    case 'heavy':
      return '#f97316'
    case 'moderate':
      return '#fbbf24'
    case 'light':
      return '#38bdf8'
    default:
      return '#475569'
  }
}

function buildSafeRainElement(station: RainStation, isSelected: boolean): HTMLButtonElement {
  const btn = document.createElement('button')
  btn.type = 'button'
  btn.className = 'rain-marker-btn'
  btn.setAttribute(
    'aria-label',
    `${station.name}: ${formatNumberFixed1(station.rainfall1h)} mm/jam (${station.intensityLabel})`
  )

  const color = getRainColor(station.intensity)
  const isRaining = station.intensity !== 'dry'

  const wrap = document.createElement('span')
  wrap.className = `rain-marker-wrap${isSelected ? ' is-selected' : ''}`

  const dot = document.createElement('span')
  dot.className = `rain-dot${isRaining ? ' is-active' : ''}`
  dot.style.backgroundColor = color
  dot.style.borderColor = isSelected ? '#f8fafc' : '#0f172a'
  wrap.appendChild(dot)

  if (isRaining || isSelected) {
    const pill = document.createElement('span')
    pill.className = 'rain-pill'
    pill.style.borderColor = isRaining ? color : '#475569'
    pill.textContent = `${formatNumberFixed1(station.rainfall1h)} mm`
    wrap.appendChild(pill)
  }

  btn.appendChild(wrap)

  btn.addEventListener('click', e => {
    e.stopPropagation()
    emit('selectRain', station)
  })

  return btn
}

function getAqiHexColor(category: AqiCategory): string {
  switch (category) {
    case 'good':
      return '#10b981'
    case 'moderate':
      return '#eab308'
    case 'sensitive':
      return '#f97316'
    case 'unhealthy':
      return '#ef4444'
    case 'very_unhealthy':
      return '#a855f7'
    case 'hazardous':
      return '#e11d48'
    default:
      return '#64748b'
  }
}

function buildSafeAirElement(station: AirQualityStation, isSelected: boolean): HTMLButtonElement {
  const btn = document.createElement('button')
  btn.type = 'button'
  btn.className = 'air-marker-btn'
  btn.setAttribute(
    'aria-label',
    `${station.name}: AQI ${station.aqi !== null ? station.aqi : 'offline'} (${station.categoryLabel})`
  )

  const color = getAqiHexColor(station.category)
  const pill = document.createElement('span')
  pill.className = `air-marker-pill${isSelected ? ' is-selected' : ''}`
  pill.style.borderColor = `${color}99`

  const dot = document.createElement('span')
  dot.className = 'air-marker-dot'
  dot.style.backgroundColor = color

  const val = document.createElement('span')
  val.className = 'air-marker-val'
  val.textContent = station.aqi !== null ? String(station.aqi) : '—'

  pill.append(dot, val)
  btn.appendChild(pill)

  btn.addEventListener('click', e => {
    e.stopPropagation()
    emit('selectAir', station)
  })

  return btn
}

function syncAirMarkers() {
  if (!map || !mapLib) return

  for (const marker of airMarkers.values()) {
    marker.remove()
  }
  airMarkers.clear()

  if (props.mode !== 'air') return

  for (const station of props.airStations) {
    const isSelected = station.id === props.selectedAirId
    const el = buildSafeAirElement(station, isSelected)
    const marker = new mapLib.Marker({ element: el, anchor: 'center' })
      .setLngLat([station.lng, station.lat])
      .addTo(map)
    airMarkers.set(station.id, marker)
  }
}

function syncRainMarkers() {
  if (!map || !mapLib) return

  for (const marker of rainMarkers.values()) {
    marker.remove()
  }
  rainMarkers.clear()

  if (props.mode !== 'rain') return

  for (const station of props.rainStations) {
    const isSelected = station.id === props.selectedRainId
    const el = buildSafeRainElement(station, isSelected)
    const marker = new mapLib.Marker({ element: el, anchor: 'center' })
      .setLngLat([station.lng, station.lat])
      .addTo(map)
    rainMarkers.set(station.id, marker)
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

  if (props.mode !== 'river') return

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

function buildFloodGeoJson(areas: readonly FloodArea[]): GeoJSON.FeatureCollection {
  const features: GeoJSON.Feature[] = []
  for (const area of areas) {
    for (const ring of area.coordinates) {
      if (ring.length < 3) continue
      const closed =
        ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1]
          ? ring
          : [...ring, ring[0]]
      features.push({
        type: 'Feature',
        properties: { id: area.id, name: area.areaName, state: area.state },
        geometry: {
          type: 'Polygon',
          coordinates: [closed]
        }
      })
    }
  }
  return { type: 'FeatureCollection', features }
}

function syncFloodLayer() {
  if (!map) return
  const geo = buildFloodGeoJson(props.floodAreas)
  const existing = map.getSource('petabencana-floods') as maplibregl.GeoJSONSource | undefined
  if (existing) {
    existing.setData(geo)
    return
  }

  const beforeLabelId = map.getLayer('place-village-kelurahan') ? 'place-village-kelurahan' : undefined
  map.addSource('petabencana-floods', {
    type: 'geojson',
    data: geo
  })
  map.addLayer(
    {
      id: 'petabencana-floods-fill',
      type: 'fill',
      source: 'petabencana-floods',
      paint: {
        'fill-color': [
          'match',
          ['get', 'state'],
          4,
          '#dc2626',
          3,
          '#ea580c',
          2,
          '#f59e0b',
          '#38bdf8'
        ],
        'fill-opacity': 0.35
      }
    },
    beforeLabelId
  )
  map.addLayer(
    {
      id: 'petabencana-floods-outline',
      type: 'line',
      source: 'petabencana-floods',
      paint: {
        'line-color': '#fca5a5',
        'line-width': 1.2,
        'line-opacity': 0.8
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
    syncFloodLayer()
    syncRadarLayer()
    syncMarkers()
    syncPumpMarkers()
    syncRainMarkers()
    syncAirMarkers()
  })
})

onBeforeUnmount(() => {
  stopRadarPlayback()
  for (const marker of markers.values()) marker.remove()
  markers.clear()
  for (const marker of pumpMarkers.values()) marker.remove()
  pumpMarkers.clear()
  for (const marker of rainMarkers.values()) marker.remove()
  rainMarkers.clear()
  for (const marker of airMarkers.values()) marker.remove()
  airMarkers.clear()
  map?.remove()
  map = null
})

watch(
  () => props.radarFrames,
  frames => {
    if (frames.length > 0 && !isRadarPlaying.value) {
      radarIndex.value = frames.length - 1
    }
    syncRadarLayer()
  },
  { immediate: true }
)

watch(
  () => [props.mode, radarIndex.value],
  () => {
    syncRadarLayer()
  }
)

watch(
  () => [props.mode, props.stations, props.selectedId],
  () => {
    syncMarkers()
  },
  { deep: false }
)

watch(
  () => [props.mode, props.pumps, props.selectedPumpId],
  () => {
    syncPumpMarkers()
  },
  { deep: false }
)

watch(
  () => [props.mode, props.rainStations, props.selectedRainId],
  () => {
    syncRainMarkers()
  },
  { deep: false }
)

watch(
  () => [props.mode, props.airStations, props.selectedAirId],
  () => {
    syncAirMarkers()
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

watch(
  () => props.floodAreas,
  () => {
    syncFloodLayer()
  },
  { deep: false }
)
</script>

<template>
  <div class="relative h-full w-full">
    <div ref="mapContainer" class="h-full w-full" role="region" aria-label="Peta interaktif sungai Jabodetabek" />

    <!-- RainViewer Radar Controls & Legend (auto-shown only in Hujan mode) -->
    <div
      v-if="mode === 'rain' && radarFrames.length > 0"
      class="pointer-events-auto fixed bottom-20 right-3 z-20 flex flex-col gap-1.5 rounded-xl border border-slate-700/80 bg-slate-900/90 px-3 py-2 text-xs text-slate-200 shadow-lg backdrop-blur-md md:bottom-4 md:right-4"
      role="group"
      aria-label="Kontrol radar hujan"
    >
      <div class="flex items-center justify-between gap-2 text-[10px] text-slate-400">
        <span>Ringan</span>
        <span
          class="h-1.5 flex-1 rounded-full"
          aria-hidden="true"
          style="background: linear-gradient(90deg, #64748b 0%, #38bdf8 30%, #0284c7 52%, #facc15 74%, #f97316 88%, #ef4444 100%)"
        />
        <span>Lebat</span>
      </div>

      <div class="flex items-center gap-2">
        <button
          type="button"
          class="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-slate-700/80 bg-slate-800/90 text-sky-300 transition hover:bg-slate-700 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
          :aria-label="isRadarPlaying ? 'Jeda animasi radar hujan' : 'Putar animasi radar hujan'"
          @click="toggleRadarPlayback"
        >
          <svg v-if="isRadarPlaying" class="h-3.5 w-3.5" aria-hidden="true" viewBox="0 0 24 24" fill="currentColor">
            <rect x="6" y="5" width="4" height="14" rx="1" />
            <rect x="14" y="5" width="4" height="14" rx="1" />
          </svg>
          <svg v-else class="h-3.5 w-3.5" aria-hidden="true" viewBox="0 0 24 24" fill="currentColor">
            <path d="M8 5.14v14l11-7-11-7z" />
          </svg>
        </button>

        <span class="shrink-0 text-[11px] font-medium text-slate-400">Radar</span>
        <input
          type="range"
          min="0"
          :max="Math.max(0, radarFrames.length - 1)"
          :value="radarIndex"
          aria-label="Pilih waktu frame radar hujan"
          class="h-1 w-20 cursor-pointer accent-sky-400"
          @input="onRadarSliderInput"
        >
        <span class="shrink-0 whitespace-nowrap font-mono-num text-[11px] font-semibold text-sky-300">
          {{ activeRadarTimeLabel }}
        </span>
      </div>
    </div>
  </div>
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

.rain-marker-btn {
  background: transparent;
  border: none;
  padding: 0;
  cursor: pointer;
}

.rain-marker-wrap {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.rain-dot {
  width: 9px;
  height: 9px;
  border-radius: 9999px;
  border: 1.5px solid #0f172a;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.5);
  transition: transform 0.15s ease;
}

.rain-dot.is-active {
  width: 12px;
  height: 12px;
}

.rain-marker-btn:hover .rain-dot,
.rain-marker-wrap.is-selected .rain-dot {
  transform: scale(1.3);
}

.rain-pill {
  padding: 1px 6px;
  border-radius: 6px;
  background: rgba(15, 23, 42, 0.92);
  border: 1px solid #38bdf8;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 10px;
  font-weight: 600;
  color: #f8fafc;
  white-space: nowrap;
  pointer-events: none;
}

.air-marker-btn {
  background: transparent;
  border: none;
  padding: 0;
  cursor: pointer;
}

.air-marker-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 7px;
  border-radius: 8px;
  background: rgba(15, 23, 42, 0.92);
  border: 1.5px solid #475569;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.5);
  transition: transform 0.15s ease;
}

.air-marker-btn:hover .air-marker-pill,
.air-marker-pill.is-selected {
  transform: scale(1.14);
}

.air-marker-dot {
  width: 7px;
  height: 7px;
  border-radius: 9999px;
}

.air-marker-val {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 11px;
  font-weight: 700;
  color: #f8fafc;
  white-space: nowrap;
}
</style>
