// Calque "ambiance" de la fenêtre du pet : aura et traînée (voir ambient.ts), dessinées DERRIÈRE
// le pet, sur un canvas à part, en carrés de la taille d'un pixel de sprite.
//
// Aucun timer à lui : la boucle du pet l'appelle. L'aura n'est redessinée que quand le pet l'est
// (changement de frame, 2 à 8 fois par seconde) ; la traînée demande des réveils seulement tant
// que des particules sont visibles. Sans aura ni traînée portées : zéro travail.
import { type Cell, Trail, auraCells } from './ambient'
import type { FxAnchor } from './fx'

export class AmbientLayer {
  private readonly ctx: CanvasRenderingContext2D
  private readonly trail = new Trail()
  private aura: string | null = null
  private trailId: string | null = null
  private dpr = 1
  private px = 1
  private anchor: FxAnchor = { x: 0, y: 0, width: 32, height: 32 }
  private drawn = false

  constructor(private readonly canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext('2d', { alpha: true })
    if (!ctx) throw new Error('Canvas 2D indisponible')
    this.ctx = ctx
  }

  setEffects(aura: string | null, trail: string | null): void {
    this.aura = aura
    this.trailId = trail
    if (!trail) this.trail.clear()
  }

  /** Mêmes repères que le calque des effets (taille de fenêtre, densité, place du pet). */
  resize(cssWidth: number, cssHeight: number, dpr: number, spritePixel: number, anchor: FxAnchor): void {
    this.dpr = dpr
    this.px = Math.max(1, Math.round(spritePixel))
    this.anchor = { ...anchor }
    this.canvas.width = Math.round(cssWidth * dpr)
    this.canvas.height = Math.round(cssHeight * dpr)
    this.canvas.style.width = `${cssWidth}px`
    this.canvas.style.height = `${cssHeight}px`
    this.drawn = false
  }

  /** Il y a quelque chose à animer en continu (particules de traînée vivantes). */
  get busy(): boolean {
    return this.trail.active
  }

  /** Quelque chose est porté (sinon le calque reste vide et ne coûte rien). */
  get enabled(): boolean {
    return this.aura !== null || this.trailId !== null
  }

  private get unitCss(): number {
    return this.px / this.dpr
  }

  /**
   * Avance la traînée. `petX/petY` : coin haut-gauche du pet dans le monde (pixels CSS).
   */
  update(dt: number, walking: boolean, petX: number, petY: number): void {
    if (!this.trailId && !this.trail.active) return
    this.trail.update(dt, this.trailId, walking, petX / this.unitCss, petY / this.unitCss)
  }

  /** Redessine (temps `t` en secondes pour l'aura). */
  render(t: number, petX: number, petY: number): void {
    const { ctx } = this
    if (!this.enabled && !this.trail.active) {
      if (this.drawn) ctx.clearRect(0, 0, this.canvas.width, this.canvas.height)
      this.drawn = false
      return
    }
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height)
    // Coin haut-gauche de la frame du pet dans la fenêtre, en pixels de sprite.
    const ox = this.anchor.x / this.unitCss
    const oy = this.anchor.y / this.unitCss
    if (this.aura) this.cells(auraCells(this.aura, t), ox, oy)
    if (this.trail.active) {
      // Monde → fenêtre : la fenêtre commence à (pet - ancre).
      this.cells(this.trail.cells((petX - this.anchor.x) / this.unitCss, (petY - this.anchor.y) / this.unitCss), 0, 0)
    }
    ctx.globalAlpha = 1
    this.drawn = true
  }

  clear(): void {
    this.trail.clear()
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height)
    this.drawn = false
  }

  private cells(cells: readonly Cell[], ox: number, oy: number): void {
    const { ctx, px } = this
    for (const c of cells) {
      ctx.globalAlpha = c.alpha
      ctx.fillStyle = c.color
      ctx.fillRect(Math.round(ox + c.x) * px, Math.round(oy + c.y) * px, c.w * px, c.h * px)
    }
  }
}
