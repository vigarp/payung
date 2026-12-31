import { getAppContainer } from '../application/container'

export default defineNitroPlugin(() => {
  const config = useRuntimeConfig()
  const intervalMinutes = Math.max(5, Number(config.pollIntervalMinutes) || 10)
  const intervalMs = intervalMinutes * 60 * 1000
  const { riverMonitor, pumpMonitor, nowcastMonitor, pjt2Monitor, rainMonitor, floodMonitor } =
    getAppContainer()

  const pollAll = () => {
    riverMonitor.refresh(true).catch(err => {
      console.warn('[payung] river poll failed:', err)
    })
    pumpMonitor.refresh(true).catch(err => {
      console.warn('[payung] pump poll failed:', err)
    })
    nowcastMonitor.refresh(true).catch(err => {
      console.warn('[payung] nowcast poll failed:', err)
    })
    pjt2Monitor.refresh(true).catch(err => {
      console.warn('[payung] pjt2 poll failed:', err)
    })
    rainMonitor.refresh(true).catch(err => {
      console.warn('[payung] rain poll failed:', err)
    })
    floodMonitor.refresh(true).catch(err => {
      console.warn('[payung] flood poll failed:', err)
    })
  }

  const bootTimer = setTimeout(pollAll, 1500)
  bootTimer.unref?.()

  const pollTimer = setInterval(pollAll, intervalMs)
  pollTimer.unref?.()
})
