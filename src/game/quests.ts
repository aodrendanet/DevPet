// Quêtes du jour : trois petits objectifs, tirés de la date. Module PUR.
//
// Elles ne mesurent que des compteurs déjà suivis (DayStats). Les quêtes "projet" (sauvegardes,
// lignes, commits) ne sortent que si un dossier est suivi : sinon elles seraient impossibles.
import type { DayStats } from '@shared/activity'

export interface Quest {
  id: string
  name: string
  goal: number
  unit: 'seconds' | 'count'
  /** Pièces gagnées. */
  reward: number
  group: 'time' | 'project' | 'any'
  measure(d: DayStats): number
}

const MIN = 60
const languages = (d: DayStats): number =>
  Object.entries(d.byLanguage).filter(([l, s]) => l !== 'Other' && s >= 5 * MIN).length
const lines = (d: DayStats): number => d.linesAdded + d.linesRemoved

export const QUESTS: readonly Quest[] = [
  { id: 'time-25', name: 'Code for 25 minutes', goal: 25 * MIN, unit: 'seconds', reward: 30, group: 'time', measure: (d) => d.activeSeconds },
  { id: 'time-45', name: 'Code for 45 minutes', goal: 45 * MIN, unit: 'seconds', reward: 45, group: 'time', measure: (d) => d.activeSeconds },
  { id: 'time-90', name: 'Code for an hour and a half', goal: 90 * MIN, unit: 'seconds', reward: 70, group: 'time', measure: (d) => d.activeSeconds },
  { id: 'saves-15', name: 'Save your work 15 times', goal: 15, unit: 'count', reward: 30, group: 'project', measure: (d) => d.saves },
  { id: 'saves-40', name: 'Save your work 40 times', goal: 40, unit: 'count', reward: 50, group: 'project', measure: (d) => d.saves },
  { id: 'lines-80', name: 'Change 80 lines', goal: 80, unit: 'count', reward: 40, group: 'project', measure: lines },
  { id: 'lines-250', name: 'Change 250 lines', goal: 250, unit: 'count', reward: 60, group: 'project', measure: lines },
  { id: 'commit-1', name: 'Make a commit', goal: 1, unit: 'count', reward: 30, group: 'project', measure: (d) => d.commits },
  { id: 'commit-3', name: 'Make 3 commits', goal: 3, unit: 'count', reward: 60, group: 'project', measure: (d) => d.commits },
  { id: 'languages-2', name: 'Use 2 languages, 5 minutes each', goal: 2, unit: 'count', reward: 45, group: 'project', measure: languages },
  { id: 'session-20', name: 'Code 20 minutes in a row', goal: 20 * MIN, unit: 'seconds', reward: 40, group: 'any', measure: (d) => d.longestSessionSeconds },
  { id: 'session-40', name: 'Code 40 minutes in a row', goal: 40 * MIN, unit: 'seconds', reward: 60, group: 'any', measure: (d) => d.longestSessionSeconds },
  { id: 'keys-1500', name: 'Press 1,500 keys', goal: 1500, unit: 'count', reward: 35, group: 'any', measure: (d) => d.keys },
  { id: 'keys-4000', name: 'Press 4,000 keys', goal: 4000, unit: 'count', reward: 55, group: 'any', measure: (d) => d.keys },
  { id: 'points-100', name: 'Earn 100 progress points', goal: 100, unit: 'count', reward: 45, group: 'any', measure: (d) => d.points }
]

export interface QuestState {
  day: string
  ids: string[]
  done: string[]
  /** Quêtes terminées depuis le début (succès). */
  total: number
}

export const newQuestState = (): QuestState => ({ day: '', ids: [], done: [], total: 0 })

/** Petit hachage stable d'une chaîne. */
function hash(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  h = Math.imul(h ^ (h >>> 15), 2246822519)
  return (h ^ (h >>> 13)) >>> 0
}

const family = (q: Quest): string => q.id.split('-')[0]!

/**
 * Les trois quêtes d'un jour : une de temps, une de projet (si un dossier est suivi), une autre.
 * Jamais deux de la même famille ("15 sauvegardes" et "40 sauvegardes").
 */
export function pickQuests(dayKey: string, hasProject: boolean): string[] {
  const picked: Quest[] = []
  const groups: ReadonlyArray<readonly Quest['group'][]> = [
    ['time'],
    [hasProject ? 'project' : 'any'],
    hasProject ? ['project', 'any'] : ['any']
  ]
  groups.forEach((group, i) => {
    const pool = QUESTS.filter((q) => group.includes(q.group) && !picked.some((p) => family(p) === family(q)))
    picked.push(pool[hash(`${dayKey}:${i}`) % pool.length]!)
  })
  return picked.map((q) => q.id)
}

/** Prépare les quêtes du jour si besoin, puis renvoie celles qui viennent d'être terminées. */
export function settleQuests(
  s: QuestState,
  today: DayStats | undefined,
  todayKey: string,
  hasProject: boolean
): Quest[] {
  if (s.day !== todayKey) {
    s.day = todayKey
    s.ids = pickQuests(todayKey, hasProject)
    s.done = []
  }
  if (!today) return []
  const finished = QUESTS.filter((q) => s.ids.includes(q.id) && !s.done.includes(q.id) && q.measure(today) >= q.goal)
  for (const q of finished) s.done.push(q.id)
  s.total += finished.length
  return finished
}
