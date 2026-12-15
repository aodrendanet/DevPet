// Voix du pet : relie l'état de l'app aux phrases de game/chatter.ts. Pas de timer à elle : elle
// s'appuie sur le tracker (une fois par seconde) et ne réfléchit que toutes les 30 s.
import type { LiveStatus } from '@shared/activity'
import type { PetMood } from '@shared/mood'
import { type Cue, ambient, answer, newChatter } from '@game/chatter'

const THINK_EVERY_MS = 30_000

export class PetVoice {
  private readonly state = newChatter(Date.now())
  private lastThought = Date.now()

  constructor(
    private readonly deps: {
      bubbles(): boolean
      breaks(): boolean
      mood(): PetMood
      streak(): number
      say(text: string): void
      /** Pause proposée alors que les bulles sont coupées : une notification à la place. */
      notifyBreak(): void
    }
  ) {}

  cue(cue: Cue): void {
    if (!this.deps.bubbles()) return
    const text = answer(this.state, cue, Date.now(), Math.random)
    if (text) this.deps.say(text)
  }

  onStatus(s: LiveStatus): void {
    const now = Date.now()
    if (now - this.lastThought < THINK_EVERY_MS) return
    this.lastThought = now
    const thought = ambient(
      this.state,
      {
        coding: s.state === 'coding',
        sessionSeconds: s.sessionSeconds,
        todaySeconds: s.today.activeSeconds,
        streak: this.deps.streak(),
        dayKey: s.dayKey,
        hour: new Date(now).getHours(),
        away: s.state === 'paused' || this.deps.mood() === 'sleep',
        breaks: this.deps.breaks()
      },
      now,
      Math.random
    )
    if (!thought) return
    if (this.deps.bubbles()) this.deps.say(thought.text)
    else if (thought.pause) this.deps.notifyBreak()
  }
}
