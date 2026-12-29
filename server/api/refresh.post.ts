import { getAppContainer } from '../application/container'

export default defineEventHandler(async () => {
  const { riverMonitor, pumpMonitor } = getAppContainer()
  const [stations] = await Promise.all([
    riverMonitor.refresh(false),
    pumpMonitor.refresh(false)
  ])
  return stations
})
