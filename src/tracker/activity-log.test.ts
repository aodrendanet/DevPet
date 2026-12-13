import { describe, expect, it } from 'vitest'
import { ActivityLog, SESSION_BREAK_MS, normalizeActivity } from './activity-log'

const at = (d: number, h: number, m = 0, s = 0): Date => new Date(2026, 11, d, h, m, s)
const fresh = (): ActivityLog => new ActivityLog(normalizeActivity(undefined))

describe('ActivityLog', () => {
  it('range le temps par jour de code, app, langage et heure', () => {
    const log = fresh()
    log.addTime(at(14, 10), 60, 'vscode', 'TypeScript')
    log.addTime(at(14, 10, 5), 30, 'godot', 'GDScript')
    log.addTime(at(15, 2), 45, 'vscode', null) // 2 h du matin → journée du 14
    const d = log.data.days['2026-12-14']
    expect(d.activeSeconds).toBe(135)
    expect(d.byApp).toEqual({ vscode: 105, godot: 30 })
    expect(d.byLanguage).toEqual({ TypeScript: 60, GDScript: 30, Other: 45 })
    expect(d.byHour[10]).toBe(90)
    expect(d.byHour[2]).toBe(45)
    expect(log.data.days['2026-12-15']).toBeUndefined()
  })

  it('suit la session continue et la plus longue de la journée', () => {
    const log = fresh()
    // 10 min de code, pause de 3 min (même session), 10 min de plus.
    for (let s = 0; s < 600; s++) log.addTime(at(14, 9, 0, s), 1, 'vscode', null)
    for (let s = 0; s < 600; s++) log.addTime(at(14, 9, 13, s), 1, 'vscode', null)
    expect(log.currentSession(at(14, 9, 23))).toBe(1200)
    // Pause longue → nouvelle session.
    const after = new Date(at(14, 9, 23).getTime() + SESSION_BREAK_MS + 1000)
    expect(log.currentSession(after)).toBe(0)
    log.addTime(after, 1, 'vscode', null)
    expect(log.currentSession(after)).toBe(1)
    expect(log.data.days['2026-12-14'].longestSessionSeconds).toBe(1200)
  })

  it('compte entrées, sauvegardes, lignes, commits et points', () => {
    const log = fresh()
    const now = at(14, 11)
    log.addInput(now, 'key')
    log.addInput(now, 'key')
    log.addInput(now, 'click')
    log.addSave(now)
    log.addLines(now, 12, 3)
    log.addCommits(now, 1)
    log.addPoints(now, 17.5)
    log.addPoints(now, -5)
    expect(log.day(now)).toMatchObject({ keys: 2, clicks: 1, saves: 1, linesAdded: 12, linesRemoved: 3, commits: 1, points: 17.5 })
  })
})

describe('normalizeActivity', () => {
  it('repart de zéro sur un fichier absent ou corrompu', () => {
    for (const raw of [undefined, null, 'x', [1]]) {
      expect(normalizeActivity(raw)).toEqual({ version: 1, days: {}, progressHour: null, commitCursor: {} })
    }
  })

  it('garde les données valides et nettoie le reste', () => {
    const data = normalizeActivity({
      days: {
        '2026-12-14': { activeSeconds: 100, keys: -3, byApp: { vscode: 100, bad: 'x' }, byHour: [1, 2] },
        'pas-une-date': { activeSeconds: 1 }
      },
      progressHour: { hour: '2026-12-14T10', points: { time: 5, save: 'x' } },
      commitCursor: { 'C:/proj': 1700000000000 }
    })
    expect(Object.keys(data.days)).toEqual(['2026-12-14'])
    const d = data.days['2026-12-14']
    expect(d.activeSeconds).toBe(100)
    expect(d.keys).toBe(0)
    expect(d.byApp).toEqual({ vscode: 100 })
    expect(d.byHour).toHaveLength(24)
    expect(d.byHour.slice(0, 3)).toEqual([1, 2, 0])
    expect(data.progressHour).toEqual({ hour: '2026-12-14T10', points: { time: 5, save: 0, lines: 0, commit: 0 } })
    expect(data.commitCursor).toEqual({ 'C:/proj': 1700000000000 })
  })
})
