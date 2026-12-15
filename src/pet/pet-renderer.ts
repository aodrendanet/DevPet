// Dessin du pet sur le canvas de sa fenêtre.
//
// Points clés pour la légèreté :
//  - on ne redessine QUE si quelque chose a changé (position au pixel près, animation, frame, sens).
//    Comme le pet est toujours dessiné au même endroit de sa fenêtre (c'est la fenêtre qui bouge),
//    un redessin n'a lieu qu'au changement de frame d'animation : 2 à 8 fois par seconde ;
//  - "dirty rect" : on n'efface que l'ancien rectangle du pet ;
//  - positions arrondies au pixel physique et échelle entière → pixel art net, sans flou.
//
// Calques : spritesheets sur la MÊME grille, dessinées dans l'ordre du tableau (du fond vers
// l'avant : dos, corps, cou, visage, tête). `bodyIndex` désigne le corps : le hit-test ne
// regarde que lui (`setLayers` change tout à chaud).
import type { AnimationName } from './behavior'
import { type DrawnRect, hitTestPet } from './hit-test'
import type { SpriteSheet } from './spritesheet'

export class PetRenderer {
  private readonly ctx: CanvasRenderingContext2D
  private bodyIndex = 0
  private dpr = 1
  /** Pixels PHYSIQUES par pixel de sprite (entier). */
  private deviceScale = 1

  // Ce qui est actuellement à l'écran (pour savoir s'il faut redessiner, et pour le hit-test).
  private lastDx = NaN
  private lastDy = NaN
  private lastAnim: AnimationName | '' = ''
  private lastFrame = -1
  private lastFlip = false
  private hasDrawn = false
  /** Rectangle à l'écran en pixels CSS (réutilisé, jamais réalloué). */
  readonly drawn: DrawnRect

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private layers: readonly SpriteSheet[],
    /** Échelle souhaitée en pixels CSS par pixel de sprite (config `pet.scale`). */
    private artScale: number
  ) {
    const ctx = canvas.getContext('2d', { alpha: true })
    if (!ctx) throw new Error('Canvas 2D indisponible')
    this.ctx = ctx
    const body = layers[0]
    this.drawn = { x: 0, y: 0, width: 0, height: 0, frameWidth: body.frameWidth, frameHeight: body.frameHeight, flipX: false }
  }

  /**
   * Remplace les calques (évolution, cosmétiques). Le corps garde la même grille, donc la taille
   * du pet ne change pas ; on force juste un redessin.
   */
  setLayers(layers: readonly SpriteSheet[], bodyIndex = 0): void {
    if (!layers[bodyIndex]) return
    this.layers = layers
    this.bodyIndex = bodyIndex
    this.drawn.frameWidth = layers[bodyIndex].frameWidth
    this.drawn.frameHeight = layers[bodyIndex].frameHeight
    this.invalidate()
  }

  private get body(): SpriteSheet {
    return this.layers[this.bodyIndex]!
  }

  /**
   * Fixe la densité de pixels de l'écran. Détermine la taille du pet (`petWidth`/`petHeight`),
   * donc à appeler AVANT de calculer la taille de la fenêtre.
   */
  setPixelRatio(dpr: number): void {
    this.dpr = dpr
    // Échelle ENTIÈRE en pixels physiques : à 125 % de zoom Windows, scale 3 → 4 px physiques
    // par pixel de sprite (plutôt que 3,75 qui donnerait des pixels de tailles inégales).
    this.deviceScale = Math.max(1, Math.round(this.artScale * dpr))
  }

  /** Nouvelle taille (réglages) ; à appeler avant de recalculer la fenêtre. */
  setScale(scale: number): void {
    this.artScale = scale
    this.setPixelRatio(this.dpr)
  }

  /** Pixels physiques par pixel de sprite (sert au calque des effets). */
  get spritePixel(): number {
    return this.deviceScale
  }

  get pixelRatio(): number {
    return this.dpr
  }

  /** Taille du canvas en pixels CSS (= taille de la fenêtre). */
  resize(cssWidth: number, cssHeight: number, dpr: number): void {
    this.setPixelRatio(dpr)
    this.canvas.width = Math.round(cssWidth * dpr)
    this.canvas.height = Math.round(cssHeight * dpr)
    this.canvas.style.width = `${cssWidth}px`
    this.canvas.style.height = `${cssHeight}px`
    // Changer la taille du canvas réinitialise son contexte : on remet le lissage à off.
    this.ctx.imageSmoothingEnabled = false
    this.invalidate()
  }

  /** Taille du pet à l'écran, en pixels CSS (sert à la physique). */
  get petWidth(): number {
    return (this.body.frameWidth * this.deviceScale) / this.dpr
  }
  get petHeight(): number {
    return (this.body.frameHeight * this.deviceScale) / this.dpr
  }

  /** Force le prochain draw() à redessiner (après resize, ou quand le pet réapparaît). */
  invalidate(): void {
    this.lastDx = NaN
    this.hasDrawn = false
  }

  /** Efface tout le canvas (pet masqué). */
  clear(): void {
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height)
    this.invalidate()
  }

  /** Dessine le pet ; renvoie false si rien n'a changé depuis la dernière fois (aucun travail fait). */
  draw(x: number, y: number, anim: AnimationName, frame: number, flipX: boolean): boolean {
    const dx = Math.round(x * this.dpr)
    const dy = Math.round(y * this.dpr)
    if (
      dx === this.lastDx &&
      dy === this.lastDy &&
      anim === this.lastAnim &&
      frame === this.lastFrame &&
      flipX === this.lastFlip
    ) {
      return false
    }

    const { ctx } = this
    const w = this.body.frameWidth * this.deviceScale
    const h = this.body.frameHeight * this.deviceScale

    // Efface uniquement l'ancienne position (1 px de marge contre les résidus d'arrondi).
    if (this.hasDrawn) {
      ctx.clearRect(this.lastDx - 1, this.lastDy - 1, w + 2, h + 2)
    } else {
      ctx.clearRect(0, 0, this.canvas.width, this.canvas.height)
    }

    for (const layer of this.layers) {
      const sx = layer.sourceX(anim, frame)
      const sy = layer.sourceY(anim)
      if (flipX) {
        // Miroir horizontal : on retourne le repère autour du bord droit du sprite.
        ctx.setTransform(-1, 0, 0, 1, dx + w, dy)
        ctx.drawImage(layer.image, sx, sy, layer.frameWidth, layer.frameHeight, 0, 0, w, h)
        ctx.setTransform(1, 0, 0, 1, 0, 0)
      } else {
        ctx.drawImage(layer.image, sx, sy, layer.frameWidth, layer.frameHeight, dx, dy, w, h)
      }
    }

    this.lastDx = dx
    this.lastDy = dy
    this.lastAnim = anim
    this.lastFrame = frame
    this.lastFlip = flipX
    this.hasDrawn = true

    const r = this.drawn
    r.x = dx / this.dpr
    r.y = dy / this.dpr
    r.width = w / this.dpr
    r.height = h / this.dpr
    r.flipX = flipX
    return true
  }

  /** Le point (en pixels CSS) touche-t-il un pixel opaque du pet tel qu'il est affiché ? */
  hitTest(px: number, py: number): boolean {
    if (!this.hasDrawn || this.lastAnim === '') return false
    const anim = this.lastAnim
    const frame = this.lastFrame
    return hitTestPet(px, py, this.drawn, (fx, fy) => this.body.isOpaque(anim, frame, fx, fy))
  }
}
