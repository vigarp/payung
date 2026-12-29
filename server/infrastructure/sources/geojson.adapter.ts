import type { GeoJsonSourcePort, GeoLayerKind, HttpClientPort } from '../../domain/ports'

const GEOJSON_URLS: Readonly<Record<GeoLayerKind, string>> = Object.freeze({
  rivers: 'https://ewscilicis.id/data/sungai_ciliwung_cisadane.json',
  watersheds: 'https://ewscilicis.id/data/das_ciliwung_cisadane.json'
})

export class EwsGeoJsonAdapter implements GeoJsonSourcePort {
  constructor(private readonly http: HttpClientPort) {}

  async fetchLayer(kind: GeoLayerKind): Promise<unknown> {
    return this.http.getJson<unknown>(GEOJSON_URLS[kind])
  }
}
