import { describe, expect, it } from 'vitest'
import { type DayStats, emptyDay } from '@shared/activity'
import { type MoodInput, computeMood, crossedHappyMilestone, previousDayKey } from './mood'

const day = (activeSeconds: number): DayStats => ({ ...emptyDay(), activeSeconds })

const input = (patch: Partial<MoodInput> = {}): MoodInput => ({
  state: 'not-coding',
  sessionSeconds: 0,
  systemIdleSeconds: 0,
  todayKey: '2026-06-10',
  days: { '2026-06-09': day(3600) },
  ...patch
})

describe('computeMood', () => {
  it('normal par défaut', () => {
    expect(computeMood(input())).toBe('normal')
  })

  it('coding, puis focus après 20 min de session', () => {
    expect(computeMood(input({ state: 'coding', sessionSeconds: 60 }))).toBe('coding')
    expect(computeMood(input({ state: 'coding', sessionSeconds: 20 * 60 }))).toBe('focus')
  })

  it('sleep quand plus rien ne bouge sur le PC depuis 5 min (prioritaire)', () => {
    expect(computeMood(input({ systemIdleSeconds: 299 }))).toBe('normal')
    expect(computeMood(input({ systemIdleSeconds: 300 }))).toBe('sleep')
    expect(computeMood(input({ state: 'coding', systemIdleSeconds: 600 }))).toBe('sleep')
  })

  it('sad : rien hier ni aujourd’hui', () => {
    const days = { '2026-06-07': day(7200), '2026-06-09': day(0) }
    expect(computeMood(input({ days }))).toBe('sad')
    // Coder aujourd'hui le console…
    expect(computeMood(input({ days: { ...days, '2026-06-10': day(600) } }))).toBe('normal')
    // …mais 1 min ne suffit pas.
    expect(computeMood(input({ days: { ...days, '2026-06-10': day(60) } }))).toBe('sad')
    // Pendant qu'on code, il tape (pas triste).
    expect(computeMood(input({ days, state: 'coding' }))).toBe('coding')
  })

  it('un pet tout neuf (aucun historique) n’est pas triste', () => {
    expect(computeMood(input({ days: {} }))).toBe('normal')
  })

  it('a codé hier : pas triste', () => {
    expect(computeMood(input({ days: { '2026-06-09': day(1200) } }))).toBe('normal')
  })
})

describe('previousDayKey', () => {
  it('gère les changements de mois/année et le passage à l’heure d’été', () => {
    expect(previousDayKey('2026-03-01')).toBe('2026-02-28')
    expect(previousDayKey('2027-01-01')).toBe('2026-12-31')
    expect(previousDayKey('2026-03-30')).toBe('2026-03-29')
  })
})

describe('crossedHappyMilestone', () => {
  it('toutes les 30 min de code dans la journée', () => {
    expect(crossedHappyMilestone(1799, 1800)).toBe(true)
    expect(crossedHappyMilestone(1800, 1801)).toBe(false)
    expect(crossedHappyMilestone(3500, 3700)).toBe(true)
  })
})
