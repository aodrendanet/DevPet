// Physique minimale du pet : gravité, rebonds sur les bords, vitesse de lancer.
// Module PUR. Unités : pixels CSS et secondes. Repère : (0,0) en haut à gauche de l'overlay,
// y vers le bas. `body.x/y` = coin haut-gauche du sprite.

export const GRAVITY = 2500 // px/s²
/** Vitesse max au lâcher : on peut "lancer" le pet, mais pas le téléporter à l'autre bout. */
export const MAX_THROW_SPEED = 1800 // px/s
/** Fraction de vitesse conservée quand il tape un mur. */
export const WALL_BOUNCE = 0.45
/** Freinage horizontal dans l'air (fraction de vx conservée par seconde). */
export const AIR_DRAG_PER_SEC = 0.5
/** Lancé au moins à cette vitesse contre un bord ouvert (`Arena.exit`), le pet sort de l'écran. */
export const EXIT_SPEED = 700 // px/s

export interface Body {
  x: number
  y: number
  vx: number
  vy: number
}

export interface Arena {
  /** Taille de l'overlay. */
  width: number
  height: number
  /** Taille du pet à l'écran. */
  petWidth: number
  petHeight: number
  /** Bords ouverts : un lancer assez fort sort de l'écran au lieu de rebondir (voyage chez un ami). */
  exit?: boolean
}

export const floorY = (a: Arena): number => a.height - a.petHeight
export const maxX = (a: Arena): number => Math.max(0, a.width - a.petWidth)

/** Le pet est entièrement sorti, et s'éloigne encore. */
export const hasLeft = (b: Body, a: Arena): boolean => (b.x <= -a.petWidth && b.vx < 0) || (b.x >= a.width && b.vx > 0)

/**
 * Avance un corps en chute libre de `dt` secondes (modifie `body` en place : pas d'allocation
 * par frame). Renvoie la vitesse verticale d'impact si le pet vient de toucher le sol, sinon null.
 */
export function stepFalling(body: Body, dt: number, arena: Arena): number | null {
  body.vy += GRAVITY * dt
  body.vx *= Math.pow(AIR_DRAG_PER_SEC, dt)
  body.x += body.vx * dt
  body.y += body.vy * dt

  // Murs gauche/droite : on rebondit en perdant de l'énergie. Sauf si le pet passe le bord :
  // lancé assez fort vers un ami, ou en train d'entrer (il arrive du dehors).
  const right = maxX(arena)
  const beyond = body.x < 0 ? -1 : body.x > right ? 1 : 0
  const outward = body.vx * beyond
  const crossing = beyond !== 0 && (outward < 0 || (arena.exit === true && outward >= EXIT_SPEED))
  if (beyond !== 0 && !crossing) {
    body.x = beyond < 0 ? 0 : right
    body.vx = -beyond * Math.abs(body.vx) * WALL_BOUNCE
  }
  // Plafond (haut de l'écran) : on stoppe la montée.
  if (body.y < 0) {
    body.y = 0
    if (body.vy < 0) body.vy = 0
  }
  // Sol.
  const floor = floorY(arena)
  if (body.y >= floor) {
    const impact = body.vy
    body.y = floor
    if (crossing) {
      // À cheval sur le bord, il glisse : il n'atterrit qu'une fois entier à l'écran.
      body.vy = 0
      return null
    }
    body.vx = 0
    body.vy = 0
    return impact
  }
  return null
}

/** Limite la norme d'un vecteur vitesse. */
export function clampSpeed(vx: number, vy: number, max = MAX_THROW_SPEED): { vx: number; vy: number } {
  const speed = Math.hypot(vx, vy)
  if (speed <= max || speed === 0) return { vx, vy }
  const k = max / speed
  return { vx: vx * k, vy: vy * k }
}

/**
 * Mémorise les dernières positions du drag pour calculer la vitesse au lâcher.
 * Tampon circulaire de taille fixe : aucune allocation pendant le drag.
 */
export class DragTracker {
  private readonly t: Float64Array
  private readonly x: Float64Array
  private readonly y: Float64Array
  private count = 0
  private head = 0

  constructor(
    private readonly capacity = 8,
    /** On ne tient compte que des positions récentes (s) : un drag arrêté puis lâché = vitesse nulle. */
    private readonly window = 0.1
  ) {
    this.t = new Float64Array(capacity)
    this.x = new Float64Array(capacity)
    this.y = new Float64Array(capacity)
  }

  reset(): void {
    this.count = 0
    this.head = 0
  }

  push(time: number, x: number, y: number): void {
    this.t[this.head] = time
    this.x[this.head] = x
    this.y[this.head] = y
    this.head = (this.head + 1) % this.capacity
    this.count = Math.min(this.count + 1, this.capacity)
  }

  /** Vitesse moyenne (px/s) entre le plus ancien échantillon récent et le plus récent, bornée. */
  velocity(now: number): { vx: number; vy: number } {
    if (this.count < 2) return { vx: 0, vy: 0 }
    const newest = (this.head - 1 + this.capacity) % this.capacity
    if (now - this.t[newest] > this.window) return { vx: 0, vy: 0 }
    let oldest = newest
    for (let i = 1; i < this.count; i++) {
      const idx = (newest - i + this.capacity) % this.capacity
      if (this.t[newest] - this.t[idx] > this.window) break
      oldest = idx
    }
    const dt = this.t[newest] - this.t[oldest]
    if (dt <= 0) return { vx: 0, vy: 0 }
    return clampSpeed((this.x[newest] - this.x[oldest]) / dt, (this.y[newest] - this.y[oldest]) / dt)
  }
}
