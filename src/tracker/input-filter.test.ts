import { describe, expect, it } from 'vitest'
import { FILTER_RULES, type InputEvent, InputFilter, type Verdict } from './input-filter'

/** Générateur pseudo-aléatoire déterministe (mulberry32) : tests reproductibles. */
function rng(seed: number): () => number {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Simule une frappe humaine : touches variées, intervalles de 60 à 400 ms. */
function humanTyping(count: number, seed = 1, start = 0): InputEvent[] {
  const r = rng(seed)
  const events: InputEvent[] = []
  let t = start
  for (let i = 0; i < count; i++) {
    const key = 30 + Math.floor(r() * 26)
    events.push({ kind: 'key', phase: 'down', key, t })
    events.push({ kind: 'key', phase: 'up', key, t: t + 40 })
    t += 60 + r() * 340
  }
  return events
}

const verdicts = (f: InputFilter, events: InputEvent[]): Verdict[] =>
  events.map((e) => f.judge(e)).filter((v): v is Verdict => v !== null)

const count = (vs: Verdict[], v: Verdict): number => vs.filter((x) => x === v).length

describe('InputFilter — frappe humaine', () => {
  it('compte toutes les frappes d’un humain', () => {
    const vs = verdicts(new InputFilter(), humanTyping(300))
    expect(vs).toHaveLength(300)
    expect(count(vs, 'counted')).toBe(300)
  })

  it('compte une même touche tapée plusieurs fois (avec relâchement)', () => {
    const f = new InputFilter()
    expect(f.judge({ kind: 'key', phase: 'down', key: 30, t: 0 })).toBe('counted')
    f.judge({ kind: 'key', phase: 'up', key: 30, t: 50 })
    expect(f.judge({ kind: 'key', phase: 'down', key: 30, t: 120 })).toBe('counted')
  })

  it('ne renvoie pas de verdict pour un relâchement', () => {
    expect(new InputFilter().judge({ kind: 'key', phase: 'up', key: 30, t: 0 })).toBeNull()
  })
})

describe('InputFilter — touche maintenue', () => {
  it('ne compte qu’une fois une touche maintenue (auto-répétition)', () => {
    const f = new InputFilter()
    const events: InputEvent[] = [{ kind: 'key', phase: 'down', key: 30, t: 0 }]
    // Délai initial 500 ms puis répétition toutes les 33 ms pendant 5 s.
    for (let t = 500; t < 5500; t += 33) events.push({ kind: 'key', phase: 'down', key: 30, t })
    events.push({ kind: 'key', phase: 'up', key: 30, t: 5500 })
    const vs = verdicts(f, events)
    expect(count(vs, 'counted')).toBe(1)
    expect(count(vs, 'repeat')).toBe(vs.length - 1)
  })

  it('une touche maintenue n’empêche pas de compter les autres', () => {
    const f = new InputFilter()
    f.judge({ kind: 'key', phase: 'down', key: 42, t: 0 }) // Maj maintenue
    expect(f.judge({ kind: 'key', phase: 'down', key: 30, t: 100 })).toBe('counted')
    expect(f.judge({ kind: 'key', phase: 'down', key: 42, t: 130 })).toBe('repeat')
  })

  it('keyup perdu : la touche est considérée relâchée après un silence', () => {
    const f = new InputFilter()
    f.judge({ kind: 'key', phase: 'down', key: 30, t: 0 })
    // pas de keyup (fenêtre changée pendant l'appui)…
    expect(f.judge({ kind: 'key', phase: 'down', key: 30, t: FILTER_RULES.staleKeyMs + 500 })).toBe('counted')
  })
})

describe('InputFilter — rythme robotique', () => {
  it('détecte un autoclicker parfaitement régulier', () => {
    const f = new InputFilter()
    const events: InputEvent[] = []
    for (let i = 0; i < 100; i++) events.push({ kind: 'click', t: i * 100 })
    const vs = verdicts(f, events)
    // Les premiers passent (pas encore assez d'historique pour juger), puis tout est rejeté.
    expect(count(vs, 'counted')).toBe(FILTER_RULES.rhythmWindow - 1)
    expect(vs.slice(FILTER_RULES.rhythmWindow - 1).every((v) => v === 'robotic')).toBe(true)
  })

  it('détecte aussi un autoclicker "humanisé" avec ±5 % de gigue', () => {
    const r = rng(7)
    const f = new InputFilter()
    const events: InputEvent[] = []
    let t = 0
    for (let i = 0; i < 100; i++) {
      events.push({ kind: 'click', t })
      t += 100 * (0.95 + r() * 0.1)
    }
    expect(count(verdicts(f, events).slice(40), 'robotic')).toBe(60)
  })

  it('détecte une macro clavier qui tape à cadence fixe (touches différentes)', () => {
    const f = new InputFilter()
    const events: InputEvent[] = []
    for (let i = 0; i < 80; i++) {
      events.push({ kind: 'key', phase: 'down', key: 30 + (i % 5), t: i * 50 })
      events.push({ kind: 'key', phase: 'up', key: 30 + (i % 5), t: i * 50 + 10 })
    }
    expect(count(verdicts(f, events), 'robotic')).toBeGreaterThan(40)
  })

  it('redevient "counted" quand un humain reprend la main', () => {
    const f = new InputFilter()
    for (let i = 0; i < 60; i++) f.judge({ kind: 'click', t: i * 100 })
    expect(f.judge({ kind: 'click', t: 6000 })).toBe('robotic')
    // Clics humains irréguliers ensuite.
    const r = rng(3)
    let t = 8000
    const later: Verdict[] = []
    for (let i = 0; i < 40; i++) {
      t += 150 + r() * 1500
      later.push(f.judge({ kind: 'click', t })!)
    }
    expect(later.slice(-10).every((v) => v === 'counted')).toBe(true)
  })

  it('les types d’entrée sont jugés séparément', () => {
    const f = new InputFilter()
    for (let i = 0; i < 60; i++) f.judge({ kind: 'click', t: i * 100 })
    // L'autoclicker ne pénalise pas le clavier humain.
    const vs = verdicts(f, humanTyping(50, 9, 10_000))
    expect(count(vs, 'counted')).toBe(50)
  })

  it('reset() oublie l’historique', () => {
    const f = new InputFilter()
    for (let i = 0; i < 60; i++) f.judge({ kind: 'click', t: i * 100 })
    f.reset()
    expect(f.judge({ kind: 'click', t: 7000 })).toBe('counted')
  })
})
