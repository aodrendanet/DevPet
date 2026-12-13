import { describe, expect, it } from 'vitest'
import { type Arena, type Body, DragTracker, GRAVITY, MAX_THROW_SPEED, clampSpeed, floorY, stepFalling } from './physics'

const arena: Arena = { width: 1000, height: 800, petWidth: 100, petHeight: 100 }
const DT = 1 / 120

/** Simule jusqu'à l'atterrissage ; renvoie la vitesse d'impact et le temps écoulé. */
function fall(body: Body, maxSteps = 10_000): { impact: number; time: number } {
  for (let i = 1; i <= maxSteps; i++) {
    const impact = stepFalling(body, DT, arena)
    if (impact !== null) return { impact, time: i * DT }
  }
  throw new Error('le pet n’a jamais atterri')
}

describe('stepFalling', () => {
  it('fait tomber le pet jusqu’au sol et le pose exactement dessus', () => {
    const body: Body = { x: 300, y: 0, vx: 0, vy: 0 }
    const h = floorY(arena)
    const { impact, time } = fall(body)
    expect(body.y).toBe(h)
    expect(body.vy).toBe(0)
    // Ordre de grandeur physique : t ≈ √(2h/g), v ≈ √(2gh) (intégration discrète → tolérance).
    expect(time).toBeCloseTo(Math.sqrt((2 * h) / GRAVITY), 1)
    expect(impact).toBeGreaterThan(Math.sqrt(2 * GRAVITY * h) * 0.95)
  })

  it('rebondit sur les murs en perdant de la vitesse', () => {
    const body: Body = { x: 890, y: 0, vx: 1000, vy: 0 }
    stepFalling(body, DT * 4, arena)
    expect(body.x).toBe(arena.width - arena.petWidth)
    expect(body.vx).toBeLessThan(0)
    expect(Math.abs(body.vx)).toBeLessThan(1000)
  })

  it('ne sort jamais par le haut', () => {
    const body: Body = { x: 300, y: 10, vx: 0, vy: -5000 }
    stepFalling(body, 0.1, arena)
    expect(body.y).toBe(0)
    expect(body.vy).toBeGreaterThanOrEqual(0)
  })
})

describe('clampSpeed', () => {
  it('borne la norme sans changer la direction', () => {
    const { vx, vy } = clampSpeed(3000, 4000)
    expect(Math.hypot(vx, vy)).toBeCloseTo(MAX_THROW_SPEED)
    expect(vx / vy).toBeCloseTo(3 / 4)
  })
  it('laisse passer une vitesse raisonnable', () => {
    expect(clampSpeed(100, -50)).toEqual({ vx: 100, vy: -50 })
  })
})

describe('DragTracker', () => {
  it('calcule la vitesse sur les échantillons récents', () => {
    const d = new DragTracker()
    for (let i = 0; i <= 5; i++) d.push(i * 0.01, i * 5, 0) // 5 px / 10 ms = 500 px/s
    const v = d.velocity(0.05)
    expect(v.vx).toBeCloseTo(500)
    expect(v.vy).toBeCloseTo(0)
  })

  it('ignore les vieux échantillons (fenêtre de 100 ms)', () => {
    const d = new DragTracker()
    d.push(0, 0, 0)
    d.push(0.5, 1000, 0) // gros mouvement il y a longtemps…
    d.push(0.55, 1000, 0) // …puis immobile
    d.push(0.6, 1000, 0)
    expect(d.velocity(0.6).vx).toBeCloseTo(0)
  })

  it('renvoie 0 si la souris est immobile depuis un moment avant le lâcher', () => {
    const d = new DragTracker()
    d.push(0, 0, 0)
    d.push(0.01, 50, 0)
    expect(d.velocity(1)).toEqual({ vx: 0, vy: 0 })
  })

  it('borne la vitesse d’un lancer violent', () => {
    const d = new DragTracker()
    d.push(0, 0, 0)
    d.push(0.001, 1000, 0)
    expect(Math.hypot(d.velocity(0.001).vx, 0)).toBeCloseTo(MAX_THROW_SPEED)
  })

  it('fonctionne après avoir fait le tour du tampon circulaire', () => {
    const d = new DragTracker(4)
    for (let i = 0; i < 11; i++) d.push(i * 0.01, i * 2, i * -1)
    const v = d.velocity(0.1)
    expect(v.vx).toBeCloseTo(200)
    expect(v.vy).toBeCloseTo(-100)
  })
})
