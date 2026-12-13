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
import type { AnimationDef } from './animator'
import type { AnimationName } from './behavior'

export interface SpriteManifest {
  frameWidth: number
  frameHeight: number
  animations: Record<AnimationName, AnimationDef>
}

export const REQUIRED_ANIMATIONS: readonly AnimationName[] = ['idle', 'walk', 'sit', 'drag', 'fall', 'land']

/**
 * Animations d'humeur (Phase 3), FACULTATIVES : un pet qui ne les dessine pas utilise celle de
 * repli. Un pet personnalisé avec les 6 animations de base marche donc toujours.
 */
export const OPTIONAL_ANIMATIONS: Readonly<Record<Exclude<AnimationName, (typeof REQUIRED_ANIMATIONS)[number]>, AnimationName>> = {
  type: 'sit',
  sleep: 'sit',
  happy: 'idle',
  sad: 'sit',
  panic: 'walk'
}

/** Seuil d'alpha (0–255) au-dessus duquel un pixel est "le pet" pour le hit-test. */
const ALPHA_THRESHOLD = 32

const isPosInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v > 0
const isNonNegInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0

/**
 * Vérifie le manifeste et lève une erreur LISIBLE s'il est faux : quand tu remplaceras les
 * sprites, une faute dans le JSON doit dire précisément quoi corriger.
 */
export function validateManifest(raw: unknown): SpriteManifest {
  const fail = (msg: string): never => {
    throw new Error(`spritesheet.json invalide : ${msg}`)
  }
  if (typeof raw !== 'object' || raw === null) fail('le fichier doit contenir un objet')
  const m = raw as Record<string, unknown>
  if (!isPosInt(m.frameWidth)) fail('"frameWidth" doit être un entier > 0')
  if (!isPosInt(m.frameHeight)) fail('"frameHeight" doit être un entier > 0')
  if (typeof m.animations !== 'object' || m.animations === null) fail('"animations" manquant')
  const anims = m.animations as Record<string, unknown>
  const check = (name: string): AnimationDef => {
    const a = anims[name] as Record<string, unknown>
    if (typeof a !== 'object' || a === null) fail(`"${name}" doit être un objet`)
    if (!isNonNegInt(a.row)) fail(`"${name}.row" doit être un entier >= 0`)
    if (!isPosInt(a.frames)) fail(`"${name}.frames" doit être un entier > 0`)
    if (typeof a.fps !== 'number' || !(a.fps > 0)) fail(`"${name}.fps" doit être un nombre > 0`)
    if (typeof a.loop !== 'boolean') fail(`"${name}.loop" doit être true ou false`)
    return { row: a.row as number, frames: a.frames as number, fps: a.fps as number, loop: a.loop as boolean }
  }
  const animations = {} as Record<AnimationName, AnimationDef>
  for (const name of REQUIRED_ANIMATIONS) {
    if (!(name in anims)) fail(`animation "${name}" manquante (requises : ${REQUIRED_ANIMATIONS.join(', ')})`)
    animations[name] = check(name)
  }
  for (const [name, fallback] of Object.entries(OPTIONAL_ANIMATIONS) as Array<[AnimationName, AnimationName]>) {
    animations[name] = name in anims ? check(name) : { ...animations[fallback] }
  }
  return { frameWidth: m.frameWidth as number, frameHeight: m.frameHeight as number, animations }
}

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
