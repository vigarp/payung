import type { RiverSourceId, RiverStation } from '../shared/types/river'

export type SourceFilterOption = 'all' | RiverSourceId
export type StatusFilterOption = 'all' | 'alert' | 'siaga12' | 'siaga3' | 'online'

export interface StationFilterCriteria {
  search: string
  source: SourceFilterOption
  status: StatusFilterOption
}

export function filterStations(
  stations: readonly RiverStation[],
  criteria: StationFilterCriteria
): RiverStation[] {
  const query = criteria.search.trim().toLowerCase()

  return stations.filter(station => {
    if (criteria.source !== 'all' && !station.mergedSources.includes(criteria.source)) {
      return false
    }
    if (criteria.status === 'alert' && !['siaga1', 'siaga2', 'siaga3'].includes(station.status)) {
      return false
    }
    if (criteria.status === 'siaga12' && !['siaga1', 'siaga2'].includes(station.status)) {
      return false
    }
    if (criteria.status === 'siaga3' && station.status !== 'siaga3') {
      return false
    }
    if (criteria.status === 'online' && !station.online) {
      return false
    }
    if (query) {
      const hay = `${station.name} ${station.watershed || ''} ${station.region || ''} ${station.sourceLabel}`.toLowerCase()
      if (!hay.includes(query)) return false
    }
    return true
  })
}
