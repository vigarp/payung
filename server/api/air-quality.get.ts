import { getAppContainer } from '../application/container'

export default defineEventHandler(async () => {
  const { airQualityMonitor } = getAppContainer()
  return airQualityMonitor.getSnapshot()
})
