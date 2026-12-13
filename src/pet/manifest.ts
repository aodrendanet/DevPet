// Manifeste de la spritesheet : format et validation. PUR (sans DOM) : utilisé par l'overlay
// du bureau ET par le process main (overlay OBS, Phase 5).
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
