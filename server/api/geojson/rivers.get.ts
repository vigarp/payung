import { getAppContainer } from '../../application/container'
import { filterMajorStationRivers } from '../../domain/riverGeoFilter'

export default defineEventHandler(async event => {
  setHeader(event, 'Cache-Control', 'public, max-age=1800')
  const { geoLayers, riverMonitor } = getAppContainer()
  const [rawRivers, snapshot] = await Promise.all([
    geoLayers.getLayer('rivers'),
    riverMonitor.getSnapshot().catch(() => null)
  ])
  const stations = snapshot?.stations ?? []
  return filterMajorStationRivers(rawRivers, stations)
})
