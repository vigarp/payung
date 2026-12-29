import type { PumpStation } from '../../../shared/types/river'
import { isInJabodetabek } from '../../domain/geoBounds'
import type { HttpClientPort, PumpSourcePort } from '../../domain/ports'

const JAKARTA_PUMPS_URL = 'https://sisteminformasibanjir.jakarta.go.id/map_master/rumah_pompa'

export interface RawPumpFeature {
  type?: string
  properties?: {
    id?: number | string
    jumlah_pompa_operasi?: number | null
    jumlah_pompa_idle?: number | null
    tanggal?: string | null
    jam?: string | null
    cuaca?: { nama?: string | null } | null
    pompa_air?: {
      id?: number | string
      nama?: string | null
      alamat?: string | null
      kewenangan?: string | null
      total_pompa?: number | null
      total_genset?: number | null
    } | null
  } | null
  geometry?: {
    type?: string
    coordinates?: [string | number, string | number]
  } | null
}

function toWibIso(tanggal: string | null | undefined, jam: string | null | undefined): string | null {
  if (!tanggal || !jam) return null
  return `${tanggal}T${jam}+07:00`
}

function toSafeInt(val: number | null | undefined): number {
  const n = Number(val)
  return Number.isFinite(n) && n >= 0 ? Math.round(n) : 0
}

export function normalizePumpGeoJson(raw: unknown): PumpStation[] {
  if (!raw || typeof raw !== 'object' || !Array.isArray((raw as { features?: unknown[] }).features)) {
    return []
  }

  const features = (raw as { features: RawPumpFeature[] }).features
  const pumps: PumpStation[] = []

  for (const ft of features) {
    const coords = ft.geometry?.coordinates
    if (!coords || coords.length < 2) continue
    const lng = Number(coords[0])
    const lat = Number(coords[1])
    if (!isInJabodetabek(lat, lng)) continue

    const props = ft.properties || {}
    const info = props.pompa_air || {}
    const activePumps = toSafeInt(props.jumlah_pompa_operasi)
    const idlePumps = toSafeInt(props.jumlah_pompa_idle)
    const totalPumps = Math.max(toSafeInt(info.total_pompa), activePumps + idlePumps)

    const rawId = info.id ?? props.id ?? `${lat.toFixed(4)}-${lng.toFixed(4)}`

    pumps.push({
      id: `pump-${rawId}`,
      name: (info.nama || 'Rumah Pompa').trim(),
      address: info.alamat ? info.alamat.trim() : null,
      authority: info.kewenangan ? info.kewenangan.trim() : null,
      lat,
      lng,
      activePumps,
      idlePumps,
      totalPumps,
      totalGenset: toSafeInt(info.total_genset),
      weather: props.cuaca?.nama ? props.cuaca.nama.trim() : null,
      isActive: activePumps > 0,
      updatedAt: toWibIso(props.tanggal, props.jam)
    })
  }

  // Sort: active pumping stations first (most active units), then alphabetical
  pumps.sort((a, b) => {
    if (a.isActive !== b.isActive) return a.isActive ? -1 : 1
    if (b.activePumps !== a.activePumps) return b.activePumps - a.activePumps
    return a.name.localeCompare(b.name, 'id')
  })

  return pumps
}

export class JakartaPumpAdapter implements PumpSourcePort {
  constructor(private readonly http: HttpClientPort) {}

  async fetchPumps(): Promise<PumpStation[]> {
    const payload = await this.http.getJson<unknown>(JAKARTA_PUMPS_URL)
    return normalizePumpGeoJson(payload)
  }
}
