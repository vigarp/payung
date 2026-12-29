import { getAppContainer } from '../application/container'

export default defineEventHandler(async () => {
  const { pumpMonitor } = getAppContainer()
  return await pumpMonitor.getSnapshot()
})
