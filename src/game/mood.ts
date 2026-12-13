// Humeur du pet : décidée côté main à partir de l'activité. Module PUR (tout est passé en paramètre).
//
// Priorités (la première qui s'applique gagne) :
//   1. sleep  : plus AUCUNE entrée sur le PC (clavier/souris, toutes apps) depuis 5 min → tu es parti ;
//   2. focus  : tu codes depuis 20 min d'affilée → il se met dans un coin pour ne pas te distraire ;
//   3. coding : tu codes → il tape avec toi ;
//   4. sad    : rien codé hier ni aujourd'hui (et il y a un historique : un pet tout neuf n'est pas triste) ;
//   5. normal.
// L'inactivité système vient de powerMonitor.getSystemIdleTime() : une simple lecture, sans hook.
import type { DayStats, TrackingState } from '@shared/activity'
import type { PetMood } from '@shared/mood'

export const MOOD_RULES = {
  sleepAfterIdleSeconds: 5 * 60,
  focusAfterSessionSeconds: 20 * 60,
  /** En dessous, une journée ne compte pas comme "j'ai codé" (ouvrir l'éditeur 30 s ne suffit pas). */
  minCodingDaySeconds: 5 * 60
} as const

export interface MoodInput {
  state: TrackingState
  sessionSeconds: number
  /** Secondes depuis la dernière entrée clavier/souris sur le PC (toutes apps). */
  systemIdleSeconds: number
  todayKey: string
  /** Historique (clé = journée de code "AAAA-MM-JJ"). */
  days: Readonly<Record<string, DayStats>>
}

/** "2026-06-10" → "2026-06-09" (calcul en UTC : pas de piège de changement d'heure). */
export function previousDayKey(key: string): string {
  const [y, m, d] = key.split('-').map(Number) as [number, number, number]
  const t = new Date(Date.UTC(y, m - 1, d - 1))
  return t.toISOString().slice(0, 10)
}

const coded = (day: DayStats | undefined): boolean => (day?.activeSeconds ?? 0) >= MOOD_RULES.minCodingDaySeconds

export function computeMood(input: MoodInput): PetMood {
  if (input.systemIdleSeconds >= MOOD_RULES.sleepAfterIdleSeconds) return 'sleep'
  if (input.state === 'coding') {
    return input.sessionSeconds >= MOOD_RULES.focusAfterSessionSeconds ? 'focus' : 'coding'
  }
  const hasHistory = Object.keys(input.days).some((k) => k < input.todayKey && coded(input.days[k]))
  if (hasHistory && !coded(input.days[input.todayKey]) && !coded(input.days[previousDayKey(input.todayKey)])) {
    return 'sad'
  }
  return 'normal'
}

/** Paliers de temps codé dans la journée qui déclenchent un saut de joie. */
export const HAPPY_EVERY_SECONDS = 30 * 60

/** Le temps du jour vient-il de franchir un palier de 30 min ? */
export const crossedHappyMilestone = (before: number, after: number): boolean =>
  Math.floor(after / HAPPY_EVERY_SECONDS) > Math.floor(before / HAPPY_EVERY_SECONDS)
