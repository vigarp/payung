import { getAppContainer } from '../application/container'

export default defineEventHandler(async () => {
  const { riverMonitor } = getAppContainer()
  return await riverMonitor.getSnapshot()
})
