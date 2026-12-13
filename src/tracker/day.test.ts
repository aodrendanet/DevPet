import { describe, expect, it } from 'vitest'
import { dayKey, hourKey } from './day'

// Dates construites en heure LOCALE (comme dans l'app).
const at = (y: number, mo: number, d: number, h: number, mi = 0): Date => new Date(y, mo - 1, d, h, mi)

describe('dayKey (la journée commence à 4 h)', () => {
  it('avant 4 h : appartient à la veille', () => {
    expect(dayKey(at(2026, 12, 14, 3, 59))).toBe('2026-12-13')
    expect(dayKey(at(2026, 12, 14, 0, 0))).toBe('2026-12-13')
  })

  it('à partir de 4 h : le jour même', () => {
    expect(dayKey(at(2026, 12, 14, 4, 0))).toBe('2026-12-14')
    expect(dayKey(at(2026, 12, 14, 23, 59))).toBe('2026-12-14')
  })

  it('gère les changements de mois et d’année', () => {
    expect(dayKey(at(2027, 1, 1, 2))).toBe('2026-12-31')
    expect(dayKey(at(2026, 3, 1, 1))).toBe('2026-02-28')
    expect(dayKey(at(2028, 3, 1, 1))).toBe('2028-02-29') // année bissextile
  })

  it('une session de nuit 23 h → 2 h reste sur un seul jour', () => {
    const keys = [at(2026, 12, 13, 23), at(2026, 12, 14, 0, 30), at(2026, 12, 14, 2)].map((d) => dayKey(d))
    expect(new Set(keys)).toEqual(new Set(['2026-12-13']))
  })

  it('jours de changement d’heure : l’heure murale décide (pas une soustraction de 4 h)', () => {
    // Dernier dimanche de mars / d'octobre en Europe : la règle reste "avant 4 h locale = veille".
    expect(dayKey(at(2026, 3, 29, 3, 30))).toBe('2026-03-28')
    expect(dayKey(at(2026, 3, 29, 4, 30))).toBe('2026-03-29')
    expect(dayKey(at(2026, 10, 25, 3, 30))).toBe('2026-10-24')
    expect(dayKey(at(2026, 10, 25, 5))).toBe('2026-10-25')
  })

  it('l’heure de début est paramétrable', () => {
    expect(dayKey(at(2026, 12, 14, 3), 0)).toBe('2026-12-14')
  })
})

describe('hourKey', () => {
  it('identifie l’heure locale', () => {
    expect(hourKey(at(2026, 1, 5, 9, 59))).toBe('2026-01-05T09')
    expect(hourKey(at(2026, 1, 5, 10, 0))).toBe('2026-01-05T10')
  })
})
