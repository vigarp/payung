import { getAppContainer } from '../application/container'

export default defineEventHandler(async () => {
  const { pjt2Monitor } = getAppContainer()
  return await pjt2Monitor.getSnapshot()
})
