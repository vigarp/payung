import { getAppContainer } from '../application/container'

export default defineEventHandler(async () => {
  const {
    riverMonitor,
    pumpMonitor,
    nowcastMonitor,
    pjt2Monitor,
    rainMonitor,
    floodMonitor,
    radarMonitor,
    airQualityMonitor
  } = getAppContainer()
  const [stations] = await Promise.all([
    riverMonitor.refresh(false),
    pumpMonitor.refresh(false),
    nowcastMonitor.refresh(false),
    pjt2Monitor.refresh(false),
    rainMonitor.refresh(false),
    floodMonitor.refresh(false),
    radarMonitor.refresh(false),
    airQualityMonitor.refresh(false)
  ])
  return stations
})
