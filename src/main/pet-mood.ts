// Relie l'activité (tracker) à l'humeur du pet (game/mood.ts) et aux réactions ponctuelles.
// N'envoie au pet que les CHANGEMENTS : la fenêtre du pet ne se réveille pas chaque seconde.
import type { LiveStatus } from '@shared/activity'
import { PET_MOODS, type PetMood, type PetReaction } from '@shared/mood'
import { computeMood, crossedHappyMilestone } from '@game/mood'
import type { Tracker } from '@tracker/tracker'

/** Deux réactions de joie à moins de 5 s d'intervalle n'en font qu'une. */
const HAPPY_COOLDOWN_MS = 5_000

export interface MoodOutput {
  mood(mood: PetMood): void
  react(reaction: PetReaction): void
  /** Un commit vient d'être fait. */
  committed?(): void
}

export class MoodController {
  private mood: PetMood
  private lastActiveSeconds: number | null = null
  private lastHappyAt = 0
  /** Dev : DEVPET_FORCE_MOOD=sleep (etc.) fige l'humeur, pour tester les animations. */
  private readonly forced: PetMood | null

  constructor(
    private readonly tracker: Tracker,
    private readonly out: MoodOutput,
    /** Secondes depuis la dernière entrée sur le PC (powerMonitor.getSystemIdleTime). */
    private readonly systemIdleSeconds: () => number
  ) {
    const forced = process.env['DEVPET_FORCE_MOOD'] as PetMood | undefined
    this.forced = forced && PET_MOODS.includes(forced) ? forced : null
    this.mood = this.compute(tracker.status())
    tracker.onStatus((s) => this.onStatus(s))
    tracker.onCredit((c) => {
      if (c.source === 'commit' && c.amount > 0) {
        this.react('happy')
        this.out.committed?.()
      }
    })
  }

  get current(): PetMood {
    return this.mood
  }

  /** Réaction ponctuelle (commit, palier, build raté…). */
  react(reaction: PetReaction): void {
    const now = Date.now()
    if (reaction === 'happy') {
      if (now - this.lastHappyAt < HAPPY_COOLDOWN_MS) return
      this.lastHappyAt = now
    }
    this.out.react(reaction)
  }

  private compute(s: LiveStatus): PetMood {
    if (this.forced) return this.forced
    return computeMood({
      state: s.state,
      sessionSeconds: s.sessionSeconds,
      systemIdleSeconds: this.systemIdleSeconds(),
      todayKey: s.dayKey,
      days: this.tracker.data.days
    })
  }

  private onStatus(s: LiveStatus): void {
    const mood = this.compute(s)
    if (mood !== this.mood) {
      this.mood = mood
      this.out.mood(mood)
    }
    // Saut de joie toutes les 30 min de code dans la journée.
    const active = s.today.activeSeconds
    if (this.lastActiveSeconds !== null && crossedHappyMilestone(this.lastActiveSeconds, active)) this.react('happy')
    this.lastActiveSeconds = active
  }
}
