import { describe, expect, it } from 'vitest'
import { type DayStats, emptyDay } from '@shared/activity'
import { levelOf, records, shiftKey, yearGrid } from './history'

const day = (activeSeconds: number, patch: Partial<DayStats> = {}): DayStats => ({
  ...emptyDay(),
  activeSeconds,
  ...patch
})

describe('historique', () => {
  it('shiftKey traverse les mois et les années', () => {
    expect(shiftKey('2026-01-01', -1)).toBe('2025-12-31')
    expect(shiftKey('2028-02-28', 1)).toBe('2028-02-29')
  })

  it('calendrier : semaines du lundi au dimanche, jours à venir vides', () => {
    const grid = yearGrid({ '2026-12-15': day(3600) }, '2026-12-15') // un mardi
    expect(grid).toHaveLength(53)
    expect(grid.at(-1)!.map((c) => c?.key ?? null)).toEqual(['2026-12-14', '2026-12-15', null, null, null, null, null])
    expect(grid.at(-1)![1]).toEqual({ key: '2026-12-15', seconds: 3600, level: 3 })
    expect(grid[0]![0]!.key).toBe('2025-12-15')
  })

  it('niveaux : rien, puis 15 min, 1 h, 2 h 30', () => {
    expect([0, 59, 60, 15 * 60, 3600, 150 * 60].map(levelOf)).toEqual([0, 0, 1, 2, 3, 4])
  })

  it('records', () => {
    expect(records({})).toMatchObject({
      totalSeconds: 0,
      daysCoded: 0,
      bestDay: null,
      favoriteHour: null,
      topLanguage: null
    })
    const byHour = new Array<number>(24).fill(0)
    byHour[14] = 5000
    const r = records({
      '2026-12-14': day(5000, {
        byHour,
        commits: 2,
        longestSessionSeconds: 900,
        byLanguage: { Other: 4000, GML: 1000 }
      }),
      '2026-12-15': day(100, { commits: 4 })
    })
    expect(r).toEqual({
      totalSeconds: 5100,
      daysCoded: 2,
      commits: 6,
      bestDay: { key: '2026-12-14', seconds: 5000 },
      longestSession: { key: '2026-12-14', seconds: 900 },
      mostCommits: { key: '2026-12-15', count: 4 },
      favoriteHour: 14,
      favoriteWeekday: 0,
      topLanguage: 'GML'
    })
  })
})
