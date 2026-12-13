// Session de code : la règle du "heartbeat". Module PUR (temps en millisecondes, passé en paramètre).
//
// Une seconde compte comme "temps de code validé" si, à cet instant :
//   1. une app de code est au premier plan,
//   2. ET il y a eu une entrée humaine validée (InputFilter → 'counted') DANS une app de code
//      depuis moins de `idleTimeoutMs` (2 min par défaut).
// Au-delà du délai sans entrée → 'idle' (pause automatique). Lire/réfléchir 2 min sans taper
// compte donc encore ; une app de code ouverte pendant que tu regardes une vidéo, non.
import type { CodeApp, TrackingState } from '@shared/activity'
import type { Verdict } from './input-filter'


export interface SessionRules {
  idleTimeoutMs: number
  /**
   * Écart max crédité entre deux ticks : si le PC sort de veille après 3 h, on ne crédite pas
   * 3 h d'un coup, seulement cet écart.
   */
  maxTickGapMs: number
}

export const DEFAULT_SESSION_RULES: SessionRules = { idleTimeoutMs: 2 * 60_000, maxTickGapMs: 5_000 }

export interface TickResult {
  state: TrackingState
  /** Secondes de code validées depuis le tick précédent (0 si l'état n'est pas 'coding'). */
  seconds: number
  /** App au premier plan (si c'est une app de code). */
  app: CodeApp | null
}

export class Session {
  private app: CodeApp | null = null
  private lastCodeInputAt = -Infinity
  private lastTickAt: number | null = null
  /** Dernier instant où une app de code était au premier plan (sert au filtre des sauvegardes). */
  lastCodeForegroundAt = -Infinity

  constructor(private rules: SessionRules = DEFAULT_SESSION_RULES) {}

  setRules(rules: SessionRules): void {
    this.rules = rules
  }

  /** App au premier plan à l'instant t (null si ce n'est pas une app de code). */
  setForeground(app: CodeApp | null, t: number): void {
    this.app = app
    if (app) this.lastCodeForegroundAt = t
  }

  /** Une entrée clavier/souris a été jugée par l'InputFilter. */
  onInput(verdict: Verdict, t: number): void {
    // Seules les entrées humaines faites PENDANT qu'une app de code est au premier plan comptent.
    if (verdict === 'counted' && this.app) this.lastCodeInputAt = t
  }

  stateAt(t: number, paused: boolean): TrackingState {
    if (paused) return 'paused'
    if (!this.app) return 'not-coding'
    return t - this.lastCodeInputAt <= this.rules.idleTimeoutMs ? 'coding' : 'idle'
  }

  /** À appeler régulièrement (1 Hz) : crédite le temps écoulé depuis le tick précédent. */
  tick(t: number, paused: boolean): TickResult {
    const state = this.stateAt(t, paused)
    if (this.app) this.lastCodeForegroundAt = t
    const elapsed = this.lastTickAt === null ? 0 : Math.max(0, t - this.lastTickAt)
    this.lastTickAt = t
    const seconds = state === 'coding' ? Math.min(elapsed, this.rules.maxTickGapMs) / 1000 : 0
    return { state, seconds, app: this.app }
  }

  /** Oublie l'activité récente (pause, veille) : il faudra une nouvelle entrée pour repartir. */
  resetActivity(): void {
    this.lastCodeInputAt = -Infinity
  }
}
