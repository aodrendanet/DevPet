import { describe, expect, it } from 'vitest'
import { PROGRESS_RULES, ProgressLedger } from './progress'

const at = (h: number, m = 0): Date => new Date(2026, 11, 14, h, m)

describe('ProgressLedger', () => {
  it('donne 1 point par minute de code validée', () => {
    const l = new ProgressLedger()
    expect(l.award('time', 30 * 60, at(10))).toBeCloseTo(30)
  })

  it('le progrès réel rapporte plus que le temps brut', () => {
    const typingOnly = new ProgressLedger()
    const realWork = new ProgressLedger()
    const a = typingOnly.award('time', 3600, at(10))
    let b = realWork.award('time', 3600, at(10))
    b += realWork.award('save', 12, at(10, 30))
    b += realWork.award('lines', 250, at(10, 40))
    b += realWork.award('commit', 2, at(10, 50))
    expect(a).toBeCloseTo(60)
    expect(b).toBeGreaterThan(2 * a)
  })

  it('plafonne chaque source par heure (sauvegardes en boucle)', () => {
    const l = new ProgressLedger()
    let total = 0
    for (let i = 0; i < 1000; i++) total += l.award('save', 1, at(10, i % 60))
    expect(total).toBe(PROGRESS_RULES.maxPerHour.save)
  })

  it('plafonne les commits (100 commits vides ≠ 1500 points)', () => {
    const l = new ProgressLedger()
    expect(l.award('commit', 100, at(10))).toBe(PROGRESS_RULES.maxPerHour.commit)
  })

  it('plafonne le total de l’heure, toutes sources confondues', () => {
    const l = new ProgressLedger()
    let total = 0
    total += l.award('time', 3600, at(10))
    total += l.award('save', 100, at(10))
    total += l.award('lines', 10_000, at(10))
    total += l.award('commit', 10, at(10))
    expect(total).toBe(PROGRESS_RULES.maxTotalPerHour)
  })

  it('les plafonds repartent à zéro à l’heure suivante', () => {
    const l = new ProgressLedger()
    l.award('save', 1000, at(10, 59))
    expect(l.award('save', 1, at(11, 0))).toBe(PROGRESS_RULES.perSave)
  })

  it('l’état persisté conserve les plafonds après un redémarrage', () => {
    const l = new ProgressLedger()
    l.award('save', 1000, at(10, 5))
    const restarted = new ProgressLedger(l.state)
    expect(restarted.award('save', 5, at(10, 30))).toBe(0)
  })

  it('ignore les quantités nulles, négatives ou invalides', () => {
    const l = new ProgressLedger()
    expect(l.award('lines', 0, at(10))).toBe(0)
    expect(l.award('lines', -50, at(10))).toBe(0)
    expect(l.award('lines', Number.NaN, at(10))).toBe(0)
  })
})
