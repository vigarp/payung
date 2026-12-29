import { describe, expect, it } from 'vitest'
import { haversineMeters, isInJabodetabek } from '../../server/domain/geoBounds'

describe('geoBounds domain logic', () => {
  it('validates coordinates inside and outside Jabodetabek', () => {
    expect(isInJabodetabek(-6.2078, 106.8485)).toBe(true) // Manggarai
    expect(isInJabodetabek(-6.6331, 106.8368)).toBe(true) // Katulampa
    expect(isInJabodetabek(-7.25, 112.75)).toBe(false) // Surabaya
    expect(isInJabodetabek(Number.NaN, 106.8)).toBe(false)
    expect(isInJabodetabek(-6.2, Number.POSITIVE_INFINITY)).toBe(false)
  })

  it('computes Haversine distance accurately', () => {
    expect(haversineMeters(-6.2, 106.8, -6.2, 106.8)).toBe(0)
    const dist = haversineMeters(-6.653375, 106.869567, -6.653408, 106.869572)
    expect(dist).toBeGreaterThan(2)
    expect(dist).toBeLessThan(10)
  })
})
