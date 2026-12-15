// Succès. Module PUR : chaque succès est une valeur mesurée sur l'historique + un objectif.
import type { DayStats } from '@shared/activity'

export interface Totals {
  activeSeconds: number
  commits: number
  saves: number
  linesTouched: number
  /** Plus longue session continue, tous jours confondus. */
  longestSession: number
  /** Meilleure "nuit" : temps codé entre minuit et 4 h sur une même journée. */
  bestNightSeconds: number
  /** Meilleur "matin" : temps codé entre 5 h et 7 h sur une même journée. */
  bestEarlySeconds: number
  /** Langages avec au moins 30 min de code au total. */
  languages30m: number
  bestStreak: number
  /** Cosmétiques possédés. */
  owned: number
  level: number
  /** Meubles posés dans la pièce, cœurs de confort. */
  placed: number
  cozy: number
  quests: number
  focus: number
  /** Espèces cueillies au jardin, record du mini-jeu, caresses. */
  plants: number
  arcade: number
  cuddles: number
}

/** Ce que les succès mesurent en dehors de l'historique d'activité. */
export type GameTotals = Pick<Totals, 'owned' | 'level' | 'placed' | 'cozy' | 'quests' | 'focus' | 'plants' | 'arcade' | 'cuddles'>

export function totalsOf(
  days: Readonly<Record<string, DayStats>>,
  bestStreak: number,
  game: Partial<GameTotals> = {}
): Totals {
  const t: Totals = {
    activeSeconds: 0,
    commits: 0,
    saves: 0,
    linesTouched: 0,
    longestSession: 0,
    bestNightSeconds: 0,
    bestEarlySeconds: 0,
    languages30m: 0,
    bestStreak,
    owned: 0,
    level: 1,
    placed: 0,
    cozy: 0,
    quests: 0,
    focus: 0,
    plants: 0,
    arcade: 0,
    cuddles: 0,
    ...game
  }
  const langs: Record<string, number> = {}
  for (const d of Object.values(days)) {
    t.activeSeconds += d.activeSeconds
    t.commits += d.commits
    t.saves += d.saves
    t.linesTouched += d.linesAdded + d.linesRemoved
    t.longestSession = Math.max(t.longestSession, d.longestSessionSeconds)
    t.bestNightSeconds = Math.max(t.bestNightSeconds, d.byHour[0]! + d.byHour[1]! + d.byHour[2]! + d.byHour[3]!)
    t.bestEarlySeconds = Math.max(t.bestEarlySeconds, d.byHour[5]! + d.byHour[6]!)
    for (const [lang, s] of Object.entries(d.byLanguage)) if (lang !== 'Other') langs[lang] = (langs[lang] ?? 0) + s
  }
  t.languages30m = Object.values(langs).filter((s) => s >= 30 * 60).length
  return t
}

export interface Achievement {
  id: string
  name: string
  description: string
  /** Pièces gagnées au déblocage. */
  reward: number
  /** Valeur actuelle et objectif (barre de progression). */
  measure(t: Totals): number
  goal: number
  /** Affichage de la progression ("1h 20m / 3h", "42 / 100"). */
  unit: 'seconds' | 'count'
}

const H = 3600

export const ACHIEVEMENTS: readonly Achievement[] = [
  { id: 'first-steps', name: 'First steps', description: 'Code for 10 minutes', reward: 20, measure: (t) => t.activeSeconds, goal: 10 * 60, unit: 'seconds' },
  { id: 'first-commit', name: 'Shipped it', description: 'Make your first commit', reward: 30, measure: (t) => t.commits, goal: 1, unit: 'count' },
  { id: 'night-owl', name: 'Night owl', description: 'Code 10 minutes between midnight and 4 am', reward: 50, measure: (t) => t.bestNightSeconds, goal: 10 * 60, unit: 'seconds' },
  { id: 'early-bird', name: 'Early bird', description: 'Code 10 minutes between 5 and 7 am', reward: 50, measure: (t) => t.bestEarlySeconds, goal: 10 * 60, unit: 'seconds' },
  { id: 'marathon', name: 'Marathon', description: 'Code 3 hours in a row', reward: 150, measure: (t) => t.longestSession, goal: 3 * H, unit: 'seconds' },
  { id: 'polyglot', name: 'Polyglot', description: 'Code 30 minutes in 3 different languages', reward: 100, measure: (t) => t.languages30m, goal: 3, unit: 'count' },
  { id: 'ctrl-s', name: 'Ctrl+S reflex', description: 'Save 1,000 times', reward: 100, measure: (t) => t.saves, goal: 1000, unit: 'count' },
  { id: 'lines-10k', name: 'Ten thousand lines', description: 'Add or remove 10,000 lines', reward: 200, measure: (t) => t.linesTouched, goal: 10_000, unit: 'count' },
  { id: 'commits-100', name: 'Centurion', description: 'Make 100 commits', reward: 300, measure: (t) => t.commits, goal: 100, unit: 'count' },
  { id: 'streak-7', name: 'One full week', description: 'Reach a 7-day streak', reward: 100, measure: (t) => t.bestStreak, goal: 7, unit: 'count' },
  { id: 'streak-30', name: 'Unstoppable', description: 'Reach a 30-day streak', reward: 500, measure: (t) => t.bestStreak, goal: 30, unit: 'count' },
  { id: 'hours-10', name: 'Sprouting', description: 'Code 10 hours — your pet evolves', reward: 100, measure: (t) => t.activeSeconds, goal: 10 * H, unit: 'seconds' },
  { id: 'hours-50', name: 'In bloom', description: 'Code 50 hours — your pet evolves', reward: 300, measure: (t) => t.activeSeconds, goal: 50 * H, unit: 'seconds' },
  { id: 'hours-100', name: 'Legendary', description: 'Code 100 hours — your pet evolves', reward: 600, measure: (t) => t.activeSeconds, goal: 100 * H, unit: 'seconds' },
  { id: 'level-10', name: 'Double digits', description: 'Reach level 10', reward: 200, measure: (t) => t.level, goal: 10, unit: 'count' },
  { id: 'level-25', name: 'Veteran', description: 'Reach level 25', reward: 500, measure: (t) => t.level, goal: 25, unit: 'count' },
  { id: 'collector', name: 'Collector', description: 'Own 5 cosmetics', reward: 150, measure: (t) => t.owned, goal: 5, unit: 'count' },
  { id: 'fashionista', name: 'Fashionista', description: 'Own 15 cosmetics', reward: 500, measure: (t) => t.owned, goal: 15, unit: 'count' },
  { id: 'homebody', name: 'Home sweet home', description: 'Place 12 pieces of furniture in the room', reward: 150, measure: (t) => t.placed, goal: 12, unit: 'count' },
  { id: 'cozy-max', name: 'Maximum cozy', description: 'Reach 5 hearts of comfort in the room', reward: 600, measure: (t) => t.cozy, goal: 5, unit: 'count' },
  { id: 'quests-10', name: 'Adventurer', description: 'Finish 10 daily quests', reward: 100, measure: (t) => t.quests, goal: 10, unit: 'count' },
  { id: 'quests-100', name: 'Quest master', description: 'Finish 100 daily quests', reward: 500, measure: (t) => t.quests, goal: 100, unit: 'count' },
  { id: 'focus-10', name: 'Deep work', description: 'Finish 10 focus sessions', reward: 200, measure: (t) => t.focus, goal: 10, unit: 'count' },
  { id: 'first-bloom', name: 'Green thumb', description: 'Pick your first flower in the garden', reward: 50, measure: (t) => t.plants, goal: 1, unit: 'count' },
  { id: 'herbarium', name: 'Botanist', description: 'Grow all 8 species in the garden', reward: 400, measure: (t) => t.plants, goal: 8, unit: 'count' },
  { id: 'hotfix-1000', name: 'Hotfix hero', description: 'Score 1,000 points in Hotfix', reward: 100, measure: (t) => t.arcade, goal: 1000, unit: 'count' },
  { id: 'cuddles-50', name: 'Best friends', description: 'Pet your companion 50 times on the desktop', reward: 50, measure: (t) => t.cuddles, goal: 50, unit: 'count' }
]

/** Succès qui viennent d'être atteints (pas encore dans `unlocked`). */
export function newlyUnlocked(unlocked: Readonly<Record<string, number>>, totals: Totals): Achievement[] {
  return ACHIEVEMENTS.filter((a) => unlocked[a.id] === undefined && a.measure(totals) >= a.goal)
}
