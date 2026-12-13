// Animator : transforme du temps écoulé en index de frame, pour l'animation courante.
// Module PUR (pas de DOM) → testable directement.

export interface AnimationDef {
  /** Ligne de la spritesheet qui contient cette animation. */
  row: number
  /** Nombre de frames (colonnes utilisées sur la ligne). */
  frames: number
  /** Images par seconde. */
  fps: number
  /** true = boucle ; false = s'arrête sur la dernière frame. */
  loop: boolean
}

/** Frame à afficher après `elapsed` secondes d'une animation. */
export function frameAt(def: AnimationDef, elapsed: number): number {
  const raw = Math.floor(elapsed * def.fps)
  return def.loop ? raw % def.frames : Math.min(raw, def.frames - 1)
}

export class Animator<Name extends string = string> {
  private current: Name
  private elapsed = 0

  constructor(
    private readonly animations: Readonly<Record<Name, AnimationDef>>,
    // NoInfer : les noms valides viennent de `animations`, pas de l'animation initiale.
    initial: NoInfer<Name>
  ) {
    this.current = initial
  }

  get name(): Name {
    return this.current
  }

  /** Change d'animation. Rejouer la même animation ne la redémarre pas (sauf `restart`). */
  play(name: Name, restart = false): void {
    if (name === this.current && !restart) return
    this.current = name
    this.elapsed = 0
  }

  update(dt: number): void {
    this.elapsed += dt
  }

  get frame(): number {
    return frameAt(this.def, this.elapsed)
  }

  /** true quand une animation non bouclée est arrivée sur sa dernière frame. */
  get finished(): boolean {
    const d = this.def
    return !d.loop && Math.floor(this.elapsed * d.fps) >= d.frames - 1
  }

  /**
   * Millisecondes avant le prochain changement de frame (Infinity si l'image ne changera plus).
   * C'est ce qui permet à la boucle de rendu de "dormir" exactement le temps nécessaire.
   */
  msUntilNextFrame(): number {
    const d = this.def
    if (this.finished || d.frames <= 1) return Infinity
    const next = (Math.floor(this.elapsed * d.fps) + 1) / d.fps
    return Math.max(0, (next - this.elapsed) * 1000)
  }

  private get def(): AnimationDef {
    return this.animations[this.current]
  }
}
