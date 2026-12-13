// Score de progrès, avec plafonds horaires anti-triche. Module PUR.
//
// Le score récompense le PROGRÈS RÉEL plus que le temps brut :
//   1 h à taper sans rien sauvegarder ≈ 60 pts ; 1 h de vraie dev (sauvegardes, lignes, commits)
//   ≈ 150-200 pts. Chaque source a son plafond par heure, et le total aussi : impossible de
//   "farmer" en sauvegardant en boucle ou en committant 100 fois des espaces.
//
// Les plafonds portent sur l'HEURE LOCALE en cours (clé "AAAA-MM-JJTHH"). L'état de l'heure est
// persisté : redémarrer l'app ne remet pas les compteurs à zéro.
import { hourKey } from './day'

export type ProgressSource = 'time' | 'save' | 'lines' | 'commit'

export const PROGRESS_RULES = {
  /** Points par MINUTE de code validée (le temps arrive en secondes). */
  perMinute: 1,
  perSave: 2,
  /** Points par ligne modifiée (ajoutée ou supprimée). */
  perLine: 0.2,
  perCommit: 15,
  /** Plafonds de points par heure, par source. */
  maxPerHour: { time: 60, save: 30, lines: 100, commit: 60 } as Record<ProgressSource, number>,
  /** Plafond global par heure, toutes sources confondues. */
  maxTotalPerHour: 200
} as const

/** Points déjà gagnés dans l'heure en cours, par source (état persisté). */
export interface HourBucket {
  hour: string
  points: Record<ProgressSource, number>
}

const emptyBucket = (hour: string): HourBucket => ({ hour, points: { time: 0, save: 0, lines: 0, commit: 0 } })

export class ProgressLedger {
  private bucket: HourBucket

  constructor(
    saved: HourBucket | null = null,
    private readonly rules = PROGRESS_RULES
  ) {
    this.bucket = saved ? structuredClone(saved) : emptyBucket('')
  }

  /**
   * Attribue des points pour `amount` unités d'une source (secondes, sauvegardes, lignes,
   * commits) et renvoie les points RÉELLEMENT gagnés après plafonds.
   */
  award(source: ProgressSource, amount: number, now: Date): number {
    if (!(amount > 0)) return 0
    const hour = hourKey(now)
    if (this.bucket.hour !== hour) this.bucket = emptyBucket(hour)

    const raw =
      source === 'time'
        ? (amount / 60) * this.rules.perMinute
        : source === 'save'
          ? amount * this.rules.perSave
          : source === 'lines'
            ? amount * this.rules.perLine
            : amount * this.rules.perCommit

    const p = this.bucket.points
    const total = p.time + p.save + p.lines + p.commit
    const room = Math.max(0, Math.min(this.rules.maxPerHour[source] - p[source], this.rules.maxTotalPerHour - total))
    const awarded = Math.min(raw, room)
    p[source] += awarded
    return awarded
  }

  /** État à persister. */
  get state(): HourBucket {
    return structuredClone(this.bucket)
  }
}
