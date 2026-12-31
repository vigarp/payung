import { getAppContainer } from '../application/container'

export default defineEventHandler(async () => {
  const { riverMonitor, pumpMonitor, nowcastMonitor, pjt2Monitor } = getAppContainer()
  const [stations] = await Promise.all([
    riverMonitor.refresh(false),
    pumpMonitor.refresh(false),
    nowcastMonitor.refresh(false),
    pjt2Monitor.refresh(false)
  ])
  return stations
})
