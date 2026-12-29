import { getAppContainer } from '../application/container'

export default defineNitroPlugin(() => {
  const config = useRuntimeConfig()
  const intervalMinutes = Math.max(5, Number(config.pollIntervalMinutes) || 10)
  const intervalMs = intervalMinutes * 60 * 1000
  const { riverMonitor } = getAppContainer()

  const bootTimer = setTimeout(() => {
    riverMonitor.refresh(true).catch(err => {
      console.warn('[payung] initial poll failed:', err)
    })
  }, 1500)
  bootTimer.unref?.()

  const pollTimer = setInterval(() => {
    riverMonitor.refresh(true).catch(err => {
      console.warn('[payung] scheduled poll failed:', err)
    })
  }, intervalMs)
  pollTimer.unref?.()
})
