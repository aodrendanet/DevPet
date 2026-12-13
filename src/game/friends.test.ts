import { describe, expect, it } from 'vitest'
import { emptyDay } from '@shared/activity'
import { type StatsRow, buildPayload, rankLeaderboard, samePayload, usernameError, weekDays, weekKeyOf } from './friends'

describe('semaines', () => {
  it('weekKeyOf donne le lundi (y compris pour le dimanche et le lundi lui-même)', () => {
    expect(weekKeyOf('2026-12-14')).toBe('2026-12-14') // lundi
    expect(weekKeyOf('2026-12-13')).toBe('2026-12-07') // dimanche
    expect(weekKeyOf('2026-12-10')).toBe('2026-12-07')
    expect(weekKeyOf('2027-01-01')).toBe('2026-12-28') // à cheval sur l'année
  })

  it('weekDays liste les 7 jours', () => {
    expect(weekDays('2026-12-28')).toEqual([
      '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03'
    ])
  })
})

describe('buildPayload', () => {
  it('additionne seulement la semaine en cours, et rien que des totaux', () => {
    const day = (s: number, c: number) => ({ ...emptyDay(), activeSeconds: s, commits: c, keys: 999 })
    const p = buildPayload({
      days: { '2026-12-06': day(9999, 9), '2026-12-07': day(600, 1), '2026-12-10': day(1200.7, 2) },
      todayKey: '2026-12-10',
      streak: 3,
      level: 4,
      stage: 2,
      cosmetics: ['mint', 'cap', 'cape', 'shades', 'scarf', 'extra']
    })
    expect(p).toEqual({
      week_key: '2026-12-07',
      week_seconds: 1800,
      week_commits: 3,
      streak: 3,
      level: 4,
      stage: 2,
      cosmetics: ['mint', 'cap', 'cape', 'shades', 'scarf']
    })
    expect(Object.keys(p)).not.toContain('keys')
  })

  it('samePayload', () => {
    const p = buildPayload({ days: {}, todayKey: '2026-12-10', streak: 0, level: 1, stage: 1, cosmetics: [] })
    expect(samePayload(null, p)).toBe(false)
    expect(samePayload(p, { ...p })).toBe(true)
    expect(samePayload(p, { ...p, week_seconds: 1 })).toBe(false)
  })
})

describe('rankLeaderboard', () => {
  const row = (user: string, week: string, seconds: number, commits = 0): StatsRow => ({
    user_id: user,
    username: user,
    week_key: week,
    week_seconds: seconds,
    week_commits: commits,
    streak: 1,
    level: 1,
    stage: 1,
    cosmetics: [],
    updated_at: '2026-12-10T10:00:00Z'
  })

  it('classe par temps, puis commits ; une vieille semaine compte 0 (sans rang) ; ex æquo = même rang', () => {
    const board = rankLeaderboard(
      [row('old', '2026-11-30', 99999), row('b', '2026-12-07', 500, 1), row('a', '2026-12-07', 500, 1), row('c', '2026-12-07', 900)],
      '2026-12-07',
      'b'
    )
    expect(board.entries.map((e) => [e.rank, e.username, e.weekSeconds])).toEqual([
      [1, 'c', 900],
      [2, 'a', 500],
      [2, 'b', 500],
      [null, 'old', 0]
    ])
    expect(board.entries.find((e) => e.isMe)?.username).toBe('b')
  })
})

describe('validation', () => {
  it('pseudo', () => {
    expect(usernameError('ab')).toMatch(/3 to 20/)
    expect(usernameError('a b c')).toMatch(/letters/)
    expect(usernameError('Dev_42')).toBeNull()
  })
})
