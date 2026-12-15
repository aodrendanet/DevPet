// Historique long : calendrier de l'année et records personnels. Module PUR.
import type { DayStats } from '@shared/activity'

/** "2026-06-10" décalé de `delta` jours (UTC : pas de piège d'heure d'été). */
export function shiftKey(key: string, delta: number): string {
  const [y, m, d] = key.split('-').map(Number) as [number, number, number]
  return new Date(Date.UTC(y, m - 1, d + delta)).toISOString().slice(0, 10)
}
/** 0 = lundi … 6 = dimanche. */
const weekdayOf = (key: string): number => (new Date(`${key}T12:00:00Z`).getUTCDay() + 6) % 7

export interface YearCell {
  key: string
  seconds: number
  /** 0 (rien) à 4. */
  level: 0 | 1 | 2 | 3 | 4
}
/** Seuils en minutes : 15 min est aussi l'objectif qui fait compter la journée. */
export const LEVEL_MINUTES = [15, 60, 150] as const
export const levelOf = (seconds: number): YearCell['level'] =>
  seconds < 60 ? 0 : ((1 + LEVEL_MINUTES.filter((m) => seconds >= m * 60).length) as YearCell['level'])

/** Semaines (colonnes, du lundi au dimanche) jusqu'à aujourd'hui. Les jours à venir sont null. */
export function yearGrid(days: Readonly<Record<string, DayStats>>, todayKey: string, weeks = 53): Array<Array<YearCell | null>> {
  const monday = shiftKey(todayKey, -weekdayOf(todayKey) - (weeks - 1) * 7)
  return Array.from({ length: weeks }, (_, w) =>
    Array.from({ length: 7 }, (_, d) => {
      const key = shiftKey(monday, w * 7 + d)
      if (key > todayKey) return null
      const seconds = days[key]?.activeSeconds ?? 0
      return { key, seconds, level: levelOf(seconds) }
    })
  )
}

export interface Records {
  totalSeconds: number
  daysCoded: number
  commits: number
  bestDay: { key: string; seconds: number } | null
  longestSession: { key: string; seconds: number } | null
  mostCommits: { key: string; count: number } | null
  /** Heure de la journée où l'on code le plus (0-23). */
  favoriteHour: number | null
  /** Jour de semaine préféré (0 = lundi), et sa moyenne par jour codé. */
  favoriteWeekday: number | null
  topLanguage: string | null
}

export function records(days: Readonly<Record<string, DayStats>>): Records {
  const r: Records = {
    totalSeconds: 0,
    daysCoded: 0,
    commits: 0,
    bestDay: null,
    longestSession: null,
    mostCommits: null,
    favoriteHour: null,
    favoriteWeekday: null,
    topLanguage: null
  }
  const hours = new Array<number>(24).fill(0)
  const weekdays = new Array<number>(7).fill(0)
  const languages: Record<string, number> = {}
  for (const [key, d] of Object.entries(days)) {
    r.totalSeconds += d.activeSeconds
    r.commits += d.commits
    if (d.activeSeconds >= 60) r.daysCoded++
    if (d.activeSeconds > (r.bestDay?.seconds ?? 0)) r.bestDay = { key, seconds: d.activeSeconds }
    if (d.longestSessionSeconds > (r.longestSession?.seconds ?? 0)) r.longestSession = { key, seconds: d.longestSessionSeconds }
    if (d.commits > (r.mostCommits?.count ?? 0)) r.mostCommits = { key, count: d.commits }
    d.byHour.forEach((s, h) => (hours[h]! += s))
    weekdays[weekdayOf(key)]! += d.activeSeconds
    for (const [l, s] of Object.entries(d.byLanguage)) if (l !== 'Other') languages[l] = (languages[l] ?? 0) + s
  }
  const top = (values: number[]): number | null => {
    const max = Math.max(...values)
    return max > 0 ? values.indexOf(max) : null
  }
  r.favoriteHour = top(hours)
  r.favoriteWeekday = top(weekdays)
  r.topLanguage = Object.entries(languages).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null
  return r
}
