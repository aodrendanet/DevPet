// Séries de jours de code (streaks) et gels. Module PUR.
//
// - Un jour "compte" s'il a au moins 15 min de code validé.
// - Chaque journée TERMINÉE est réglée une seule fois (`settle`) : comptée → la série continue ;
//   manquée → on consomme un gel s'il y en a (la série est sauvée), sinon la série retombe à 0.
// - La journée en cours ne casse jamais la série : elle l'allonge dès qu'elle compte.
import type { DayStats } from '@shared/activity'
import { previousDayKey } from './mood'

export const STREAK_RULES = {
  minDaySeconds: 15 * 60,
  /** Bonus de pièces quand la journée compte : 10 × longueur de la série, plafonné à 7 jours. */
  bonusPerDay: 10,
  bonusMaxDays: 7,
  maxFreezes: 2
} as const

export interface StreakState {
  /** Dernière journée déjà réglée (incluse). */
  settledThrough: string
  /** Série au soir de `settledThrough`. */
  length: number
  best: number
  freezes: number
  /** Jours sauvés par un gel (affichés dans les stats). */
  frozenDays: string[]
  /** Journée dont le bonus de série a déjà été versé. */
  bonusPaidFor: string | null
}

export const newStreak = (todayKey: string): StreakState => ({
  // On démarre "hier réglé" : l'historique d'avant Devpet ne fait rien perdre.
  settledThrough: previousDayKey(todayKey),
  length: 0,
  best: 0,
  freezes: 0,
  frozenDays: [],
  bonusPaidFor: null
})

export const dayCounts = (day: DayStats | undefined): boolean =>
  (day?.activeSeconds ?? 0) >= STREAK_RULES.minDaySeconds

export const nextDayKey = (key: string): string => {
  const [y, m, d] = key.split('-').map(Number) as [number, number, number]
  return new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10)
}

/** Règle toutes les journées terminées jusqu'à hier (inclus). Modifie `s` en place. */
export function settle(s: StreakState, days: Readonly<Record<string, DayStats>>, todayKey: string): void {
  const yesterday = previousDayKey(todayKey)
  // Garde-fou : horloge revenue en arrière → rien à régler.
  let guard = 0
  while (s.settledThrough < yesterday && guard++ < 3660) {
    const day = nextDayKey(s.settledThrough)
    if (dayCounts(days[day])) {
      s.length++
    } else if (s.length > 0 && s.freezes > 0) {
      s.freezes--
      s.frozenDays.push(day)
    } else {
      s.length = 0
    }
    s.best = Math.max(s.best, s.length)
    s.settledThrough = day
  }
}

/** Série affichée maintenant : la série réglée + aujourd'hui s'il compte déjà. */
export function currentStreak(s: StreakState, days: Readonly<Record<string, DayStats>>, todayKey: string): number {
  return s.length + (dayCounts(days[todayKey]) ? 1 : 0)
}

/**
 * Bonus du jour, versé une seule fois quand la journée commence à compter.
 * Renvoie les pièces à créditer (0 si déjà versé ou si la journée ne compte pas encore).
 */
export function claimDailyBonus(s: StreakState, days: Readonly<Record<string, DayStats>>, todayKey: string): number {
  if (s.bonusPaidFor === todayKey || !dayCounts(days[todayKey])) return 0
  s.bonusPaidFor = todayKey
  const streak = currentStreak(s, days, todayKey)
  s.best = Math.max(s.best, streak)
  return STREAK_RULES.bonusPerDay * Math.min(streak, STREAK_RULES.bonusMaxDays)
}
