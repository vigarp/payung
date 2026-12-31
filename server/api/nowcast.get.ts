import { getAppContainer } from '../application/container'

export default defineEventHandler(async () => {
  const { nowcastMonitor } = getAppContainer()
  return await nowcastMonitor.getSnapshot()
})
