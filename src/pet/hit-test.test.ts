import { describe, expect, it } from 'vitest'
import { type DrawnRect, hitTestPet } from './hit-test'

// Sprite 4×4 dont seule la colonne 0 est opaque.
const leftColumnOpaque = (fx: number): boolean => fx === 0
const rect: DrawnRect = { x: 100, y: 200, width: 40, height: 40, frameWidth: 4, frameHeight: 4, flipX: false }

describe('hitTestPet', () => {
  it('rejette un point hors du rectangle', () => {
    expect(hitTestPet(99, 210, rect, () => true)).toBe(false)
    expect(hitTestPet(140, 210, rect, () => true)).toBe(false) // bord droit exclu
    expect(hitTestPet(110, 240, rect, () => true)).toBe(false)
  })

  it('touche un pixel opaque, pas un pixel transparent', () => {
    expect(hitTestPet(105, 210, rect, leftColumnOpaque)).toBe(true)
    expect(hitTestPet(135, 210, rect, leftColumnOpaque)).toBe(false)
  })

  it('tient compte du retournement horizontal', () => {
    const flipped = { ...rect, flipX: true }
    expect(hitTestPet(135, 210, flipped, leftColumnOpaque)).toBe(true)
    expect(hitTestPet(105, 210, flipped, leftColumnOpaque)).toBe(false)
  })

  it('passe les bonnes coordonnées de frame', () => {
    const calls: Array<[number, number]> = []
    hitTestPet(125, 235, rect, (fx, fy) => {
      calls.push([fx, fy])
      return true
    })
    expect(calls).toEqual([[2, 3]])
  })
})
