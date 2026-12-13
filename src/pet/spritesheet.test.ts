import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { validateManifest } from './spritesheet'

const valid = () => JSON.parse(readFileSync('assets/pets/default/spritesheet.json', 'utf8'))

describe('validateManifest', () => {
  it('accepte le manifeste livré avec le pet par défaut', () => {
    expect(() => validateManifest(valid())).not.toThrow()
  })

  it('signale une animation manquante en la nommant', () => {
    const m = valid()
    delete m.animations.sit
    expect(() => validateManifest(m)).toThrow(/"sit" manquante/)
  })

  it('signale un champ invalide en le nommant', () => {
    const m = valid()
    m.animations.walk.fps = 0
    expect(() => validateManifest(m)).toThrow(/walk\.fps/)
    const m2 = valid()
    m2.frameWidth = 31.5
    expect(() => validateManifest(m2)).toThrow(/frameWidth/)
  })

  it('les animations d’humeur sont facultatives : repli sur une animation de base', () => {
    const m = valid()
    for (const name of ['type', 'sleep', 'happy', 'sad', 'panic']) delete m.animations[name]
    const out = validateManifest(m)
    expect(out.animations.type).toEqual(out.animations.sit)
    expect(out.animations.panic).toEqual(out.animations.walk)
    expect(out.animations.happy).toEqual(out.animations.idle)
  })

  it('une animation facultative présente mais invalide est signalée', () => {
    const m = valid()
    m.animations.sleep = { row: 7, frames: 0, fps: 2, loop: true }
    expect(() => validateManifest(m)).toThrow(/sleep\.frames/)
  })
})
