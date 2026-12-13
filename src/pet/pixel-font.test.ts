import { describe, expect, it } from 'vitest'
import { GLYPH_H, GLYPH_W, glyph, knownGlyphs, textWidth } from './pixel-font'

describe('pixel-font', () => {
  it('chaque glyphe fait exactement 3×5', () => {
    for (const ch of knownGlyphs()) {
      const g = glyph(ch)
      expect(g, ch).toHaveLength(GLYPH_W * GLYPH_H)
      expect(g.some(Boolean), ch).toBe(true)
    }
  })
  it('minuscules = majuscules ; inconnu = vide', () => {
    expect(glyph('l')).toEqual(glyph('L'))
    expect(glyph('?').some(Boolean)).toBe(false)
  })
  it('largeur', () => {
    expect(textWidth('')).toBe(0)
    expect(textWidth('+12')).toBe(11)
  })
})
