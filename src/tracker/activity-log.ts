// Journal d'activité : additionne tout dans la bonne journée de code. Module PUR.
//
// Données persistées (activity.json dans userData) :
//   - `days` : compteurs par jour (DayStats) — durées et nombres uniquement ;
//   - `progressHour` : points déjà gagnés dans l'heure (plafonds anti-triche, survit au redémarrage) ;
//   - `commitCursor` : par dépôt, date d'auteur du dernier commit compté (ne pas recompter).
import { type DayStats, emptyDay } from '@shared/activity'
import { dayKey } from './day'
import type { HourBucket } from './progress'

export interface ActivityData {
  version: 1
  days: Record<string, DayStats>
  progressHour: HourBucket | null
  commitCursor: Record<string, number>
}

/** Une pause de plus de 5 min (sans temps validé) termine la session continue. */
export const SESSION_BREAK_MS = 5 * 60_000

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const finite = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : 0)

function numberRecord(v: unknown): Record<string, number> {
  const out: Record<string, number> = {}
  if (isRecord(v)) for (const [k, n] of Object.entries(v)) if (finite(n) > 0) out[k] = finite(n)
  return out
}

function normalizeDay(raw: unknown): DayStats {
  const d = isRecord(raw) ? raw : {}
  const day = emptyDay()
  for (const key of [
    'activeSeconds',
    'keys',
    'clicks',
    'saves',
    'linesAdded',
    'linesRemoved',
    'commits',
    'points',
    'longestSessionSeconds'
  ] as const) {
    day[key] = finite(d[key])
  }
  day.byApp = numberRecord(d.byApp)
  day.byLanguage = numberRecord(d.byLanguage)
  if (Array.isArray(d.byHour)) for (let h = 0; h < 24; h++) day.byHour[h] = finite(d.byHour[h])
  return day
}

/** Lecture tolérante du fichier (même logique que la config : jamais de crash). */
export function normalizeActivity(raw: unknown): ActivityData {
  const src = isRecord(raw) ? raw : {}
  const days: Record<string, DayStats> = {}
  if (isRecord(src.days)) {
    for (const [k, v] of Object.entries(src.days)) if (/^\d{4}-\d{2}-\d{2}$/.test(k)) days[k] = normalizeDay(v)
  }
  let progressHour: HourBucket | null = null
  if (isRecord(src.progressHour) && typeof src.progressHour.hour === 'string' && isRecord(src.progressHour.points)) {
    const p = src.progressHour.points
    progressHour = {
      hour: src.progressHour.hour,
      points: { time: finite(p.time), save: finite(p.save), lines: finite(p.lines), commit: finite(p.commit) }
    }
  }
  return { version: 1, days, progressHour, commitCursor: numberRecord(src.commitCursor) }
}

export class ActivityLog {
  private sessionSeconds = 0
  private lastCodingAt = -Infinity

  constructor(readonly data: ActivityData) {}

  /** Stats de la journée de code contenant `now` (créées si besoin). */
  day(now: Date): DayStats {
    const key = dayKey(now)
    return (this.data.days[key] ??= emptyDay())
  }

  /** Crédite du temps de code validé. */
  addTime(now: Date, seconds: number, appId: string, language: string | null): void {
    if (!(seconds > 0)) return
    const d = this.day(now)
    d.activeSeconds += seconds
    d.byApp[appId] = (d.byApp[appId] ?? 0) + seconds
    const lang = language ?? 'Other'
    d.byLanguage[lang] = (d.byLanguage[lang] ?? 0) + seconds
    d.byHour[now.getHours()] += seconds

    // Session continue : interrompue par plus de SESSION_BREAK_MS sans temps validé.
    const t = now.getTime()
    if (t - this.lastCodingAt > SESSION_BREAK_MS) this.sessionSeconds = 0
    this.sessionSeconds += seconds
    this.lastCodingAt = t
    d.longestSessionSeconds = Math.max(d.longestSessionSeconds, this.sessionSeconds)
  }

  /** Durée de la session continue en cours (0 si elle est terminée). */
  currentSession(now: Date): number {
    return now.getTime() - this.lastCodingAt > SESSION_BREAK_MS ? 0 : this.sessionSeconds
  }

  addInput(now: Date, kind: 'key' | 'click'): void {
    const d = this.day(now)
    if (kind === 'key') d.keys++
    else d.clicks++
  }

  addSave(now: Date): void {
    this.day(now).saves++
  }

  addLines(now: Date, added: number, removed: number): void {
    const d = this.day(now)
    d.linesAdded += Math.max(0, added)
    d.linesRemoved += Math.max(0, removed)
  }

  addCommits(now: Date, count: number): void {
    this.day(now).commits += Math.max(0, count)
  }

  addPoints(now: Date, points: number): void {
    if (points > 0) this.day(now).points += points
  }
}
