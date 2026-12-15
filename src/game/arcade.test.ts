import { describe, expect, it } from 'vitest'
import { type ArcadeGame, CATCH, type DropKind, FIELD, HEARTS, MAX_SCORE, multiplier, newArcade, newArcadeState, normalizeArcade, recordScore, stepArcade } from './arcade'

/** Une partie où tombe seulement ce qu'on y met. */
const quiet = (): ArcadeGame => ({ ...newArcade(), next: Infinity })
const drop = (g: ArcadeGame, kind: DropKind, x = g.x): void => void g.drops.push({ kind, x, y: FIELD.floor - 5, vy: 10, phase: 0, sway: 0 })
const half = (): number => 0.5

describe('Hotfix', () => {
  it('attraper rapporte, et la série augmente le multiplicateur', () => {
    const g = quiet()
    drop(g, 'brace')
    expect(stepArcade(g, 0.01, 0, null, half)).toMatchObject([{ kind: 'brace', points: 10 }])
    for (let i = 0; i < 7; i++) {
      drop(g, 'semicolon')
      stepArcade(g, 0.01, 0, null, half)
    }
    expect(g.score).toBe(10 + 6 * 5 + 10) // la 8e prise compte double
    expect([0, 7, 8, 16, 100].map(multiplier)).toEqual([1, 1, 2, 3, 5])
  })

  it('un bug coûte un cœur, laisse un répit, et la partie finit au troisième', () => {
    const g = quiet()
    for (let i = 0; i < HEARTS; i++) {
      g.blink = 0
      drop(g, 'bug')
      stepArcade(g, 0.01, 0, null, half)
    }
    expect(g).toMatchObject({ hearts: 0, over: true })
    expect(stepArcade(g, 1, 1, null, half)).toEqual([])
    const safe = quiet()
    safe.blink = 1
    drop(safe, 'bug')
    stepArcade(safe, 0.01, 0, null, half)
    expect(safe.hearts).toBe(HEARTS)
  })

  it('laisser tomber du code casse la série, éviter un bug non', () => {
    const g = quiet()
    g.combo = 10
    g.drops.push({ kind: 'bug', x: 5, y: FIELD.floor + 2, vy: 50, phase: 0, sway: 0 })
    stepArcade(g, 0.05, 0, null, half)
    expect(g).toMatchObject({ combo: 10, drops: [] })
    g.drops.push({ kind: 'brace', x: 5, y: FIELD.floor + 2, vy: 50, phase: 0, sway: 0 })
    stepArcade(g, 0.05, 0, null, half)
    expect(g.combo).toBe(0)
  })

  it('se déplace au clavier et à la souris, sans sortir du terrain', () => {
    const g = quiet()
    for (let i = 0; i < 100; i++) stepArcade(g, 0.05, -1, null, half)
    expect(g.x).toBe(CATCH.half)
    expect(g.dir).toBe(-1)
    for (let i = 0; i < 100; i++) stepArcade(g, 0.05, 0, 100, half)
    expect(g.x).toBeCloseTo(100)
    expect(g.moving).toBe(false)
  })

  it('une partie sans bouger se termine toujours', () => {
    let n = 0
    const rng = (): number => (n = (n + 0.618034) % 1)
    const g = newArcade()
    let t = 0
    while (!g.over && t < 1200) {
      stepArcade(g, 0.05, 0, null, rng)
      t += 0.05
    }
    expect(g.over).toBe(true)
  })

  it('records : meilleur score, semaine remise à zéro, valeurs folles refusées', () => {
    const a = newArcadeState()
    expect(recordScore(a, 300.9, '2026-12-07')).toBe(true)
    expect(recordScore(a, 200, '2026-12-14')).toBe(false)
    expect(a).toEqual({ best: 300, plays: 2, week: '2026-12-14', weekBest: 200 })
    expect([recordScore(a, NaN, 'x'), recordScore(a, -1, 'x')]).toEqual([false, false])
    expect(a.plays).toBe(2)
    recordScore(a, 1e12, '2026-12-14')
    expect(a.best).toBe(MAX_SCORE)
    expect(normalizeArcade({ best: -4, plays: 'x', week: '<b>', weekBest: 12.5 })).toEqual({ best: 0, plays: 0, week: '', weekBest: 12 })
  })
})
