// Progression du pet : niveaux (XP) et évolutions (heures de code). Module PUR.
//
// - XP = points de progrès cumulés (déjà plafonnés par heure par l'anti-triche du tracker).
// - Évolutions : paliers d'heures de code RÉELLES (10 h, 50 h, 100 h), comme demandé.

export interface Stage {
  stage: 1 | 2 | 3 | 4
  name: string
  /** Heures de code cumulées pour l'atteindre. */
  hours: number
}

export const STAGES: readonly Stage[] = [
  { stage: 1, name: 'Hatchling', hours: 0 },
  { stage: 2, name: 'Sprout', hours: 10 },
  { stage: 3, name: 'Bloom', hours: 50 },
  { stage: 4, name: 'Legend', hours: 100 }
]

export function stageFor(totalSeconds: number): Stage {
  let current = STAGES[0]!
  for (const s of STAGES) if (totalSeconds >= s.hours * 3600) current = s
  return current
}

/** Prochaine évolution (null au dernier stade). */
export function nextStage(totalSeconds: number): Stage | null {
  return STAGES.find((s) => totalSeconds < s.hours * 3600) ?? null
}

/** XP cumulée pour ATTEINDRE le niveau `level` (niveau 1 = 0 XP ; 2 = 100 ; 3 = 300 ; 5 = 1000…). */
export const xpForLevel = (level: number): number => 50 * level * (level - 1)

export interface LevelInfo {
  level: number
  /** XP gagnée dans le niveau courant. */
  into: number
  /** XP nécessaire pour passer au suivant (depuis le début du niveau courant). */
  span: number
}

export function levelFor(xp: number): LevelInfo {
  // Inverse de xpForLevel, puis correction d'arrondi.
  let level = Math.max(1, Math.floor((1 + Math.sqrt(1 + (4 * Math.max(0, xp)) / 50)) / 2))
  while (xpForLevel(level + 1) <= xp) level++
  while (level > 1 && xpForLevel(level) > xp) level--
  const base = xpForLevel(level)
  return { level, into: xp - base, span: xpForLevel(level + 1) - base }
}
