import { describe, expect, it } from 'vitest'
import { Animator, type AnimationDef, frameAt } from './animator'

const loop4: AnimationDef = { row: 0, frames: 4, fps: 4, loop: true }
const once2: AnimationDef = { row: 1, frames: 2, fps: 8, loop: false }

describe('frameAt', () => {
  it('boucle sur les frames', () => {
    expect([0, 0.25, 0.5, 0.75, 1, 1.25].map((t) => frameAt(loop4, t))).toEqual([0, 1, 2, 3, 0, 1])
  })
  it('reste sur la dernière frame si l’animation ne boucle pas', () => {
    expect([0, 0.125, 1, 10].map((t) => frameAt(once2, t))).toEqual([0, 1, 1, 1])
  })
})

describe('Animator', () => {
  const anims = { a: loop4, b: once2 }

  it('ne redémarre pas si on rejoue la même animation', () => {
    const an = new Animator(anims, 'a')
    an.update(0.5)
    an.play('a')
    expect(an.frame).toBe(2)
    an.play('a', true)
    expect(an.frame).toBe(0)
  })

  it('redémarre à 0 quand on change d’animation', () => {
    const an = new Animator(anims, 'a')
    an.update(0.6)
    an.play('b')
    expect(an.frame).toBe(0)
    expect(an.finished).toBe(false)
    an.update(0.2)
    expect(an.finished).toBe(true)
  })

  it('calcule le temps avant la prochaine frame (pour faire dormir la boucle)', () => {
    const an = new Animator(anims, 'a')
    an.update(0.1)
    expect(an.msUntilNextFrame()).toBeCloseTo(150)
    an.play('b')
    an.update(1)
    expect(an.msUntilNextFrame()).toBe(Infinity)
  })
})
