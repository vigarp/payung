import { getAppContainer } from '../application/container'

export default defineEventHandler(async () => {
  const { radarMonitor } = getAppContainer()
  return radarMonitor.getSnapshot()
})
