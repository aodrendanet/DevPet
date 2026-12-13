import { describe, expect, it } from 'vitest'
import { AURAS, TRAILS, Trail, auraCells } from './ambient'
import { CATALOG } from '@game/shop'

describe('auras', () => {
  it('chaque aura du catalogue est dessinée, et toujours pareil au même instant', () => {
    for (const id of AURAS) {
      const a = auraCells(id, 1.234)
      expect(a.length, id).toBeGreaterThan(0)
      expect(auraCells(id, 1.234)).toEqual(a)
      // Pas de NaN, couleurs valides.
      for (const c of a) {
        expect(Number.isFinite(c.x) && Number.isFinite(c.y)).toBe(true)
        expect(c.color).toMatch(/^#[0-9a-f]{6}$/)
      }
    }
    expect(auraCells('inconnue', 1)).toEqual([])
  })

  it('le temps avance par crans (6 images par seconde)', () => {
    expect(auraCells('fireflies', 0.01)).toEqual(auraCells('fireflies', 0.15))
    expect(auraCells('fireflies', 0.01)).not.toEqual(auraCells('fireflies', 0.2))
  })

  it('les auras et traînées du catalogue sont toutes connues du dessin', () => {
    const aura = CATALOG.filter((i) => i.kind === 'cosmetic' && i.slot === 'aura').map((i) => i.id)
    const trail = CATALOG.filter((i) => i.kind === 'cosmetic' && i.slot === 'trail').map((i) => i.id)
    expect([...aura].sort()).toEqual([...AURAS].sort())
    expect([...trail].sort()).toEqual([...TRAILS].sort())
  })
})

describe('traînée', () => {
  const walk = (t: Trail, id: string, steps: number, walking = true, speed = 1): void => {
    for (let i = 0; i < steps; i++) t.update(1 / 12, id, walking, i * speed, 0)
  }

  it('apparaît en marchant, pour chaque traînée', () => {
    for (const id of TRAILS) {
      const t = new Trail(() => 0.5)
      walk(t, id, 24)
      expect(t.active, id).toBe(true)
      expect(t.cells(0, 0).length, id).toBeGreaterThan(0)
    }
  })

  it('rien à l’arrêt, ni sans traînée, ni après une téléportation', () => {
    const still = new Trail(() => 0.5)
    for (let i = 0; i < 24; i++) still.update(1 / 12, 'stardust', true, 10, 0)
    expect(still.active).toBe(false)
    const idle = new Trail(() => 0.5)
    walk(idle, 'stardust', 24, false)
    expect(idle.active).toBe(false)
    const none = new Trail(() => 0.5)
    for (let i = 0; i < 24; i++) none.update(1 / 12, null, true, i, 0)
    expect(none.active).toBe(false)
    const jump = new Trail(() => 0.5)
    jump.update(1 / 12, 'footprints', true, 0, 0)
    jump.update(1 / 12, 'footprints', true, 500, 0)
    expect(jump.active).toBe(false)
  })

  it('les particules meurent quand le pet s’arrête (la boucle peut se rendormir)', () => {
    const t = new Trail(() => 0.5)
    walk(t, 'leaf-trail', 24)
    expect(t.active).toBe(true)
    for (let i = 0; i < 40; i++) t.update(1 / 12, 'leaf-trail', false, 24, 0)
    expect(t.active).toBe(false)
  })

  it('clear() vide tout', () => {
    const t = new Trail(() => 0.5)
    walk(t, 'rainbow-trail', 12)
    t.clear()
    expect(t.active).toBe(false)
    expect(t.cells(0, 0)).toEqual([])
  })
})
