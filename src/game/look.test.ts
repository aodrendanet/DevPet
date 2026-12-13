import { describe, expect, it } from 'vitest'
import { assetKey, planLayers } from './look'
import { CATALOG } from './shop'

const ALL = new Set([
  'spritesheet',
  'evolutions/stage2',
  'evolutions/stage3',
  'skins/mint-1',
  'skins/mint-2',
  ...CATALOG.filter((i) => i.kind === 'cosmetic').map((i) => `cosmetics/${i.id}`)
])
const has = (k: string): boolean => ALL.has(k)

describe('planLayers', () => {
  it('ordre de dessin : dos, corps, cou, visage, tête — quel que soit l’ordre reçu', () => {
    const p = planLayers(1, ['cap', 'scarf', 'cape', 'shades'], has)
    expect(p.keys).toEqual(['cosmetics/cape', 'spritesheet', 'cosmetics/scarf', 'cosmetics/shades', 'cosmetics/cap'])
    expect(p.bodyIndex).toBe(1)
  })

  it('évolution : plus haut stade dessiné, sans dépasser le stade', () => {
    expect(planLayers(4, [], has).keys).toEqual(['evolutions/stage3'])
    expect(planLayers(2, [], has).keys).toEqual(['evolutions/stage2'])
    expect(planLayers(1, [], has).keys).toEqual(['spritesheet'])
  })

  it('skin : remplace le corps (stade le plus proche), sinon corps normal', () => {
    expect(planLayers(3, ['mint'], has).keys).toEqual(['skins/mint-2'])
    expect(planLayers(3, ['ocean'], has).keys).toEqual(['evolutions/stage3']) // pas d'image
  })

  it('ignore les objets inconnus, sans image, ou en double sur un emplacement', () => {
    const p = planLayers(1, ['from-the-future', 'cap', 'crown'], has)
    expect(p.keys).toEqual(['spritesheet', 'cosmetics/cap'])
    expect(planLayers(1, ['cap'], (k) => k !== 'cosmetics/cap').keys).toEqual(['spritesheet'])
  })
})

describe('assetKey', () => {
  it('chemin → clé', () => {
    expect(assetKey('/assets/pets/default/skins/mint-2.png')).toBe('skins/mint-2')
    expect(assetKey('../../assets/pets/default/spritesheet.png')).toBe('spritesheet')
  })
})

describe('catalogue', () => {
  it('ids uniques et valides pour le serveur ; chaque cosmétique a son image', async () => {
    const ids = CATALOG.map((i) => i.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const id of ids) expect(id).toMatch(/^[a-z0-9-]{1,32}$/)
    const { existsSync } = await import('node:fs')
    for (const item of CATALOG) {
      // Auras et traînées sont dessinées par le code (pet/ambient.ts), sans image.
      if (item.kind !== 'cosmetic' || item.slot === 'aura' || item.slot === 'trail') continue
      const file = item.slot === 'skin' ? `skins/${item.id}-1.png` : `cosmetics/${item.id}.png`
      expect(existsSync(`assets/pets/default/${file}`), file).toBe(true)
    }
  })
})
