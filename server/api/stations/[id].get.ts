import { getAppContainer } from '../../application/container'

const STATION_ID_RE = /^[a-z0-9_-]{2,80}$/i

export default defineEventHandler(async event => {
  const id = getRouterParam(event, 'id')
  if (!id || !STATION_ID_RE.test(id)) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid station ID format' })
  }

  const { riverMonitor } = getAppContainer()
  const station = await riverMonitor.getStationById(id)
  if (!station) {
    throw createError({ statusCode: 404, statusMessage: 'Station not found' })
  }
  return station
})
