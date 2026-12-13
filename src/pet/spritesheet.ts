// Spritesheet : image + manifeste JSON qui décrit la grille d'animations.
//
// Format attendu (assets/pets/<nom>/spritesheet.json) :
//   {
//     "frameWidth": 32, "frameHeight": 32,
//     "animations": { "idle": { "row": 0, "frames": 4, "fps": 4, "loop": true }, ... }
//   }
// Une ligne de l'image = une animation, les frames se lisent de gauche à droite.
// Le personnage doit REGARDER VERS LA DROITE : il est retourné par le code pour aller à gauche.
//
// Pour remplacer le pet : dessine un nouveau PNG sur la même grille (ou change frameWidth/
// frameHeight/frames dans le JSON). Aucun code à toucher.
import type { AnimationName } from './behavior'
import type { SpriteManifest } from './manifest'

export { OPTIONAL_ANIMATIONS, REQUIRED_ANIMATIONS, type SpriteManifest, validateManifest } from './manifest'

/** Seuil d'alpha (0–255) au-dessus duquel un pixel est "le pet" pour le hit-test. */
const ALPHA_THRESHOLD = 32

export class SpriteSheet {
  private constructor(
    readonly image: ImageBitmap,
    readonly manifest: SpriteManifest,
    /** Canal alpha de toute l'image (1 octet par pixel), lu une seule fois au chargement. */
    private readonly alpha: Uint8Array
  ) {}

  /** Charge l'image (URL ou data-URL) et précalcule le masque alpha pour le hit-test. */
  static async load(url: string, manifest: SpriteManifest): Promise<SpriteSheet> {
    const img = new Image()
    img.src = url
    await img.decode()
    const image = await createImageBitmap(img)

    // On vérifie que le PNG est assez grand pour ce que le JSON annonce.
    for (const name of Object.keys(manifest.animations) as AnimationName[]) {
      const a = manifest.animations[name]
      if ((a.row + 1) * manifest.frameHeight > image.height || a.frames * manifest.frameWidth > image.width) {
        throw new Error(
          `spritesheet.png trop petit pour l'animation "${name}" ` +
            `(ligne ${a.row}, ${a.frames} frames de ${manifest.frameWidth}×${manifest.frameHeight}) ; ` +
            `image : ${image.width}×${image.height}`
        )
      }
    }

    const off = new OffscreenCanvas(image.width, image.height)
    const ctx = off.getContext('2d')
    if (!ctx) throw new Error('OffscreenCanvas 2D indisponible')
    ctx.drawImage(image, 0, 0)
    const rgba = ctx.getImageData(0, 0, image.width, image.height).data
    const alpha = new Uint8Array(image.width * image.height)
    for (let i = 0; i < alpha.length; i++) alpha[i] = rgba[i * 4 + 3]
    return new SpriteSheet(image, manifest, alpha)
  }

  get frameWidth(): number {
    return this.manifest.frameWidth
  }
  get frameHeight(): number {
    return this.manifest.frameHeight
  }

  /** Coin haut-gauche de la frame dans l'image source. */
  sourceX(_anim: AnimationName, frame: number): number {
    return frame * this.manifest.frameWidth
  }
  sourceY(anim: AnimationName): number {
    return this.manifest.animations[anim].row * this.manifest.frameHeight
  }

  /** Le pixel (fx, fy) de la frame donnée est-il opaque ? */
  isOpaque(anim: AnimationName, frame: number, fx: number, fy: number): boolean {
    const { frameWidth: fw, frameHeight: fh } = this.manifest
    if (fx < 0 || fy < 0 || fx >= fw || fy >= fh) return false
    const x = this.sourceX(anim, frame) + fx
    const y = this.sourceY(anim) + fy
    return this.alpha[y * this.image.width + x] > ALPHA_THRESHOLD
  }
}
