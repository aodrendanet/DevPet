// Boucle de mise à jour ADAPTATIVE — c'est elle qui garde le CPU quasi nul.
//
// Une boucle de jeu classique tourne à 60 fps en permanence. Ici, à chaque tick, la fonction
// `tick` dit quand elle a besoin d'être rappelée :
//   - 'frame'   → au prochain rafraîchissement d'écran (pet qui bouge : marche, drag, chute) ;
//   - un nombre → dans N millisecondes (pet immobile : prochaine frame d'animation ou fin de timer) ;
//   - Infinity  → plus jamais, jusqu'à un wake() (ex. : rien ne bouge et l'animation est figée).
// Un pet assis qui respire à 2 fps ne coûte donc que 2 réveils par seconde.

export type Wake = 'frame' | number

export class AdaptiveLoop {
  private rafId = 0
  private timeoutId: ReturnType<typeof setTimeout> | null = null
  private last = 0
  private running = false

  constructor(
    private readonly tick: (dt: number) => Wake,
    /** dt maximum (s) : après une mise en veille du PC, on n'applique pas 2 h de simulation d'un coup. */
    private readonly maxDt = 1
  ) {}

  start(): void {
    if (this.running) return
    this.running = true
    this.last = performance.now()
    this.schedule('frame')
  }

  stop(): void {
    this.running = false
    this.cancel()
  }

  /** Réveille la boucle immédiatement (entrée souris, changement d'état externe…). */
  wake(): void {
    if (!this.running) return
    this.cancel()
    this.schedule('frame')
  }

  private readonly run = (): void => {
    this.rafId = 0
    this.timeoutId = null
    const now = performance.now()
    const dt = Math.min((now - this.last) / 1000, this.maxDt)
    this.last = now
    this.schedule(this.tick(dt))
  }

  private schedule(wake: Wake): void {
    if (!this.running) return
    if (wake === 'frame') {
      this.rafId = requestAnimationFrame(this.run)
    } else if (Number.isFinite(wake)) {
      // Plancher à 1 ms : un timer à 0 ms en boucle reviendrait à faire tourner le CPU à vide.
      this.timeoutId = setTimeout(this.run, Math.max(1, Math.ceil(wake)))
    }
    // Sinon (Infinity) : on dort jusqu'au prochain wake().
  }

  private cancel(): void {
    if (this.rafId) cancelAnimationFrame(this.rafId)
    if (this.timeoutId) clearTimeout(this.timeoutId)
    this.rafId = 0
    this.timeoutId = null
  }
}
