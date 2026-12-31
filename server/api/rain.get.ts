import { getAppContainer } from '../application/container'

export default defineEventHandler(async () => {
  const { rainMonitor } = getAppContainer()
  return await rainMonitor.getSnapshot()
})
