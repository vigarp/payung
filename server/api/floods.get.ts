import { getAppContainer } from '../application/container'

export default defineEventHandler(async () => {
  const { floodMonitor } = getAppContainer()
  return await floodMonitor.getSnapshot()
})
