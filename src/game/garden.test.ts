import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { PNG } from 'pngjs'
import { describe, expect, it } from 'vitest'
import { MAX_SEEDS, POTS, SPECIES, gardenView, giveSeed, grow, harvest, newGarden, normalizeGarden, plant, stepOf } from './garden'

describe('jardin', () => {
  it('une graine se plante, pousse avec le temps de code, éclot une seule fois, se cueille', () => {
    const g = newGarden()
    expect(plant(g, 0, 'daisy')).toEqual({ ok: true })
    expect(g.seeds).toEqual({ tulip: 1 })
    expect(grow(g, 44 * 60)).toEqual([])
    expect(harvest(g, 0)).toBeNull()
    expect(grow(g, 120).map((s) => s.id)).toEqual(['daisy'])
    expect(grow(g, 3600)).toEqual([])
    expect(harvest(g, 0)).toMatchObject({ first: true, species: { id: 'daisy' } })
    expect(g.pots[0]).toBeNull()
    expect(g.grown).toEqual({ daisy: 1 })
  })

  it('refuse un pot pris, un pot qui n’existe pas, une graine qu’on n’a pas', () => {
    const g = newGarden()
    plant(g, 0, 'daisy')
    expect(plant(g, 0, 'tulip')).toMatchObject({ ok: false, reason: 'This pot is taken' })
    expect(plant(g, POTS, 'tulip').ok).toBe(false)
    expect(plant(g, 1.5, 'tulip').ok).toBe(false)
    expect(plant(g, 1, 'daisy')).toMatchObject({ ok: false, reason: expect.stringMatching(/no seed/) })
    expect(plant(g, 1, 'hack').ok).toBe(false)
    expect(harvest(g, 9)).toBeNull()
  })

  it('graines : toutes les raretés sortent, les rares moins souvent ; la réserve est limitée', () => {
    const counts: Record<string, number> = {}
    let n = 0
    for (let i = 0; i < 4000; i++) {
      const s = giveSeed(newGarden(), () => (n = (n + 0.618034) % 1))!
      counts[s.rarity] = (counts[s.rarity] ?? 0) + 1
    }
    expect(counts.common).toBeGreaterThan(counts.rare!)
    expect(counts.rare).toBeGreaterThan(counts.epic!)
    expect(counts.epic).toBeGreaterThan(counts.legendary!)
    expect(counts.legendary).toBeGreaterThan(0)
    const full = newGarden()
    full.seeds = { daisy: MAX_SEEDS }
    expect(giveSeed(full, () => 0)).toBeNull()
  })

  it('étapes dessinées et vue', () => {
    expect([0, 0.11, 0.2, 0.5, 0.8, 1].map(stepOf)).toEqual([0, 0, 1, 2, 3, 4])
    const g = newGarden()
    plant(g, 1, 'tulip')
    grow(g, 1800)
    expect(gardenView(g).pots).toEqual([null, { id: 'tulip', name: 'Tulip', rarity: 'common', step: 2, progress: 0.5, left: 1800 }, null])
  })

  it('sauvegarde absente ou abîmée : valeurs sûres', () => {
    expect(normalizeGarden(undefined)).toEqual(newGarden())
    const g = normalizeGarden({ pots: [{ id: 'hack', seconds: 1 }, { id: 'daisy', seconds: 1e9 }, 'x', {}], seeds: { tulip: -3, hack: 4, daisy: 2.7 }, grown: 'x' })
    expect(g).toEqual({ pots: [null, { id: 'daisy', seconds: 45 * 60 }, null], seeds: { daisy: 2 }, grown: {} })
  })

  it('chaque espèce a ses cinq images', () => {
    for (const s of SPECIES)
      for (let step = 0; step < 5; step++) {
        const png = PNG.sync.read(readFileSync(resolve(import.meta.dirname, `../../assets/garden/${s.id}-${step}.png`)))
        expect([png.width, png.height], `${s.id}-${step}`).toEqual([16, 24])
      }
  })
})
