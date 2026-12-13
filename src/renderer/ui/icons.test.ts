import { describe, expect, it } from 'vitest'
import { ICONS, ICON_PALETTE, type IconName, iconPaths } from './icons'

describe('icônes pixel', () => {
  const names = Object.keys(ICONS) as IconName[]

  it('sont toutes des grilles 9×9 rectangulaires', () => {
    for (const name of names) {
      expect(ICONS[name], name).toHaveLength(9)
      for (const row of ICONS[name]) expect(row, name).toHaveLength(9)
    }
  })

  it("n'utilisent que des couleurs de la palette", () => {
    for (const name of names)
      for (const ch of ICONS[name].join('')) if (ch !== '.') expect(ICON_PALETTE[ch], `${name}: "${ch}"`).toBeDefined()
  })

  it('fusionnent les pixels voisins de même couleur en un seul rectangle', () => {
    const { width, height, paths } = iconPaths('check')
    expect([width, height]).toEqual([9, 9])
    const ink = paths.find((p) => p.color === ICON_PALETTE.k)!
    // Ligne 1 : ".......kk" → un seul rectangle de 2 de large.
    expect(ink.d).toContain('M7 1h2v1h-2z')
    expect(iconPaths('check')).toBe(iconPaths('check')) // mis en cache
  })
})
