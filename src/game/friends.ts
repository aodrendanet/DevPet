// Classement entre amis : règles PURES (testées). Ce qui part sur le serveur se décide ici :
// uniquement des totaux de la semaine, la série, le niveau et l'apparence du pet.
import type { DayStats } from '@shared/activity'
import type { FriendCard, Leaderboard, LeaderboardEntry } from '@shared/friends'

// Mêmes règles que le serveur (supabase/schema.sql) : un message clair avant l'envoi.
export const USERNAME_RE = /^[A-Za-z0-9_]{3,20}$/
export const MIN_PASSWORD = 8

export function usernameError(name: string): string | null {
  if (name.length < 3 || name.length > 20) return 'Username: 3 to 20 characters.'
  if (!USERNAME_RE.test(name)) return 'Username: letters, digits and _ only.'
  return null
}

export function emailError(email: string): string | null {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? null : 'Enter a valid email address.'
}

export function passwordError(password: string): string | null {
  return password.length >= MIN_PASSWORD ? null : `Password: at least ${MIN_PASSWORD} characters.`
}

const toUtc = (key: string): Date => new Date(`${key}T00:00:00Z`)
const keyOf = (d: Date): string => d.toISOString().slice(0, 10)

/** Lundi de la semaine d'une journée (les journées commencent à 4 h, cf. tracker/day.ts). */
export function weekKeyOf(dayKey: string): string {
  const d = toUtc(dayKey)
  const sinceMonday = (d.getUTCDay() + 6) % 7
  d.setUTCDate(d.getUTCDate() - sinceMonday)
  return keyOf(d)
}

/** Les 7 journées d'une semaine. */
export function weekDays(weekKey: string): string[] {
  const d = toUtc(weekKey)
  return Array.from({ length: 7 }, (_, i) => {
    const day = new Date(d)
    day.setUTCDate(d.getUTCDate() + i)
    return keyOf(day)
  })
}

/** Cosmétiques partagés avec les amis (le serveur borne aussi la liste). */
export const MAX_SHARED_COSMETICS = 5

export interface StatsPayload {
  week_key: string
  week_seconds: number
  week_commits: number
  streak: number
  level: number
  stage: number
  cosmetics: string[]
}

export function buildPayload(input: {
  days: Readonly<Record<string, DayStats>>
  todayKey: string
  streak: number
  level: number
  stage: number
  cosmetics: string[]
}): StatsPayload {
  const week = weekKeyOf(input.todayKey)
  let seconds = 0
  let commits = 0
  for (const key of weekDays(week)) {
    const d = input.days[key]
    if (!d) continue
    seconds += d.activeSeconds
    commits += d.commits
  }
  return {
    week_key: week,
    week_seconds: Math.floor(seconds),
    week_commits: commits,
    streak: input.streak,
    level: input.level,
    stage: input.stage,
    cosmetics: input.cosmetics.slice(0, MAX_SHARED_COSMETICS)
  }
}

/** Ligne telle que renvoyée par le serveur. */
export interface StatsRow extends StatsPayload {
  user_id: string
  updated_at: string
  username: string
}

/** Classe la semaine : temps de code, puis commits, puis pseudo. Les semaines passées comptent 0. */
export function rankLeaderboard(
  rows: readonly StatsRow[],
  weekKey: string,
  myId: string | null,
  openRooms: readonly string[] = [],
  cards: ReadonlyMap<string, FriendCard> = new Map()
): Leaderboard {
  const entries = rows.map((r): Omit<LeaderboardEntry, 'rank'> => {
    const current = r.week_key === weekKey
    return {
      userId: r.user_id,
      username: r.username,
      isMe: r.user_id === myId,
      weekSeconds: current ? r.week_seconds : 0,
      weekCommits: current ? r.week_commits : 0,
      streak: r.streak,
      level: r.level,
      stage: r.stage,
      cosmetics: r.cosmetics ?? [],
      hasRoom: openRooms.includes(r.user_id),
      card: cards.get(r.user_id) ?? null,
      updatedAt: Date.parse(r.updated_at) || 0
    }
  })
  entries.sort(
    (a, b) => b.weekSeconds - a.weekSeconds || b.weekCommits - a.weekCommits || a.username.localeCompare(b.username)
  )
  // Ex æquo : même rang. Rien codé cette semaine : pas de rang (ni médaille).
  let rank = 0
  return {
    weekKey,
    entries: entries.map((e, i) => {
      const prev = entries[i - 1]
      if (!prev || prev.weekSeconds !== e.weekSeconds || prev.weekCommits !== e.weekCommits) rank = i + 1
      return { ...e, rank: e.weekSeconds > 0 ? rank : null }
    })
  }
}

/** Le même contenu qu'au dernier envoi ? (on n'envoie que ce qui a changé) */
export const samePayload = (a: StatsPayload | null, b: StatsPayload): boolean =>
  a !== null && JSON.stringify(a) === JSON.stringify(b)
