// Filtre anti-triche des entrées clavier/souris. Module PUR (le temps est passé en paramètre).
//
// Il reçoit des événements ANONYMISÉS et dit si chacun "compte" comme activité humaine :
//   - 'counted' : oui ;
//   - 'repeat'  : non, c'est l'auto-répétition d'une touche maintenue enfoncée ;
//   - 'robotic' : non, le rythme est trop régulier pour un humain (autoclicker, macro).
//
// Vie privée : le code de touche (`key`) sert UNIQUEMENT à reconnaître la répétition d'une même
// touche. Il reste dans ce module, en mémoire, le temps que la touche soit enfoncée, et n'est
// jamais stocké, loggé ni transmis. On ne sait pas QUELLE touche c'est, seulement si c'est la même.

export type InputKind = 'key' | 'click' | 'wheel'

export type InputEvent =
  | { kind: 'key'; phase: 'down' | 'up'; key: number; t: number }
  | { kind: 'click'; t: number }
  | { kind: 'wheel'; t: number }

export type Verdict = 'counted' | 'repeat' | 'robotic'

export const FILTER_RULES = {
  /** Nombre d'événements récents sur lesquels on juge la régularité du rythme. */
  rhythmWindow: 30,
  /**
   * Coefficient de variation (écart-type / moyenne des intervalles) sous lequel le rythme est
   * jugé robotique. Frappe humaine : typiquement > 0,3. Autoclicker : ~0.
   */
  minHumanVariation: 0.1,
  /**
   * Une touche "enfoncée" sans nouvel événement depuis plus longtemps que ça est considérée comme
   * relâchée (keyup perdu, par ex. si la fenêtre a changé pendant l'appui). L'auto-répétition
   * de Windows envoie un keydown toutes les ~30 ms après ~500 ms de délai initial.
   */
  staleKeyMs: 1000
} as const

/** Tampon circulaire de timestamps : taille fixe, aucune allocation par événement. */
class TimeRing {
  private readonly times: Float64Array
  private count = 0
  private head = 0

  constructor(private readonly capacity: number) {
    this.times = new Float64Array(capacity)
  }

  push(t: number): void {
    this.times[this.head] = t
    this.head = (this.head + 1) % this.capacity
    this.count = Math.min(this.count + 1, this.capacity)
  }

  get full(): boolean {
    return this.count === this.capacity
  }

  /** Coefficient de variation des intervalles entre timestamps consécutifs. */
  intervalVariation(): number {
    const n = this.count - 1
    if (n < 2) return Infinity
    const start = (this.head - this.count + this.capacity) % this.capacity
    let sum = 0
    let sumSq = 0
    let prev = this.times[start]
    for (let i = 1; i <= n; i++) {
      const t = this.times[(start + i) % this.capacity]
      const d = t - prev
      sum += d
      sumSq += d * d
      prev = t
    }
    const mean = sum / n
    if (mean <= 0) return 0 // tout au même instant : clairement pas humain
    const variance = Math.max(0, sumSq / n - mean * mean)
    return Math.sqrt(variance) / mean
  }
}

export class InputFilter {
  /** Touche (code) → instant du dernier keydown, tant qu'elle est enfoncée. */
  private readonly pressed = new Map<number, number>()
  private readonly rhythm: Record<InputKind, TimeRing>

  constructor(private readonly rules = FILTER_RULES) {
    this.rhythm = {
      key: new TimeRing(rules.rhythmWindow),
      click: new TimeRing(rules.rhythmWindow),
      wheel: new TimeRing(rules.rhythmWindow)
    }
  }

  /**
   * Juge un événement. Renvoie null pour les événements qui ne sont pas des "appuis"
   * (relâchement de touche) : ils servent seulement au suivi interne.
   */
  judge(e: InputEvent): Verdict | null {
    if (e.kind === 'key') {
      if (e.phase === 'up') {
        this.pressed.delete(e.key)
        return null
      }
      const last = this.pressed.get(e.key)
      this.pressed.set(e.key, e.t)
      if (last !== undefined && e.t - last <= this.rules.staleKeyMs) return 'repeat'
    }

    const ring = this.rhythm[e.kind]
    ring.push(e.t)
    if (ring.full && ring.intervalVariation() < this.rules.minHumanVariation) return 'robotic'
    return 'counted'
  }

  /** Oublie tout (pause du tracking, mise en veille…). */
  reset(): void {
    this.pressed.clear()
    for (const kind of Object.keys(this.rhythm) as InputKind[]) {
      this.rhythm[kind] = new TimeRing(this.rules.rhythmWindow)
    }
  }
}
