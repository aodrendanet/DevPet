// Minuteur de concentration (25 min par défaut). Un seul `setTimeout` : aucun coût pendant la
// session. La récompense demande d'avoir vraiment codé pendant au moins la moitié du temps.

/** Part minimale de la session passée à coder. */
export const FOCUS_MIN_RATIO = 0.5

export class FocusTimer {
  running: { minutes: number; endsAt: number } | null = null
  private timer: ReturnType<typeof setTimeout> | null = null

  constructor(
    /** Compteur croissant de secondes de code validées. */
    private readonly codedSeconds: () => number,
    private readonly onEnd: (minutes: number, focused: boolean) => void
  ) {}

  start(minutes: number): void {
    this.stop()
    const from = this.codedSeconds()
    this.running = { minutes, endsAt: Date.now() + minutes * 60_000 }
    this.timer = setTimeout(() => {
      this.stop()
      this.onEnd(minutes, this.codedSeconds() - from >= minutes * 60 * FOCUS_MIN_RATIO)
    }, minutes * 60_000)
  }

  stop(): void {
    if (this.timer) clearTimeout(this.timer)
    this.timer = null
    this.running = null
  }
}
