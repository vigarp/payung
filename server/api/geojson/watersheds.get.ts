import { getAppContainer } from '../../application/container'

export default defineEventHandler(async event => {
  setHeader(event, 'Cache-Control', 'public, max-age=3600')
  const { geoLayers } = getAppContainer()
  return await geoLayers.getLayer('watersheds')
})
