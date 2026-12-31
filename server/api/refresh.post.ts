import { getAppContainer } from '../application/container'

export default defineEventHandler(async () => {
  const { riverMonitor, pumpMonitor, nowcastMonitor } = getAppContainer()
  const [stations] = await Promise.all([
    riverMonitor.refresh(false),
    pumpMonitor.refresh(false),
    nowcastMonitor.refresh(false)
  ])
  return stations
})
