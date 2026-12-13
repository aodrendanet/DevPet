import { describe, expect, it } from 'vitest'
import { DEFAULT_CONFIG, LIMITS, normalizeConfig } from './config'

describe('normalizeConfig', () => {
  it('renvoie les valeurs par défaut pour une entrée absente ou invalide', () => {
    for (const raw of [undefined, null, 42, 'texte', [], [1, 2]]) {
      expect(normalizeConfig(raw)).toEqual(DEFAULT_CONFIG)
    }
  })

  it('conserve les valeurs valides', () => {
    const cfg = normalizeConfig({ petVisible: false, trackingPaused: true, pet: { scale: 4, walkSpeed: 60 } })
    expect(cfg).toEqual({ version: 1, petVisible: false, trackingPaused: true, pet: { scale: 4, walkSpeed: 60 } })
  })

  it('remplace champ par champ ce qui a un mauvais type, sans toucher au reste', () => {
    const cfg = normalizeConfig({ petVisible: 'oui', trackingPaused: true, pet: { scale: '3', walkSpeed: 80 } })
    expect(cfg.petVisible).toBe(DEFAULT_CONFIG.petVisible)
    expect(cfg.trackingPaused).toBe(true)
    expect(cfg.pet.scale).toBe(DEFAULT_CONFIG.pet.scale)
    expect(cfg.pet.walkSpeed).toBe(80)
  })

  it('borne les nombres et arrondit l’échelle à un entier', () => {
    expect(normalizeConfig({ pet: { scale: 100 } }).pet.scale).toBe(LIMITS.scale.max)
    expect(normalizeConfig({ pet: { scale: 0 } }).pet.scale).toBe(LIMITS.scale.min)
    expect(normalizeConfig({ pet: { scale: 2.6 } }).pet.scale).toBe(3)
    expect(normalizeConfig({ pet: { walkSpeed: Number.NaN } }).pet.walkSpeed).toBe(DEFAULT_CONFIG.pet.walkSpeed)
    expect(normalizeConfig({ pet: { walkSpeed: 1e9 } }).pet.walkSpeed).toBe(LIMITS.walkSpeed.max)
  })

  it('ignore les champs inconnus', () => {
    expect(normalizeConfig({ hacked: true })).not.toHaveProperty('hacked')
  })
})
