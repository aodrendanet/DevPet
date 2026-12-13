// Apparence du pet → liste ordonnée de calques à dessiner. Module PUR, partagé par l'overlay du
// bureau, les aperçus des fenêtres et l'overlay OBS (chacun associe ensuite une clé à une URL).
//
// Clés de calques = chemin du PNG relatif au dossier du pet, sans extension :
//   "spritesheet", "evolutions/stage3", "skins/mint-3", "cosmetics/cape"
import { slotOf, type Slot } from './shop'

/** Ordre de dessin, du fond vers l'avant (le corps se place entre "back" et "neck"). */
const BEHIND: readonly Slot[] = ['back']
const FRONT: readonly Slot[] = ['neck', 'face', 'head']

export interface LayerPlan {
  /** Clés des calques, du fond vers l'avant. */
  keys: string[]
  /** Index du corps dans `keys` (sert au hit-test : seul le corps compte). */
  bodyIndex: number
}

/** ".../assets/pets/default/skins/mint-2.png" → "skins/mint-2" */
export function assetKey(path: string): string {
  const marker = '/pets/default/'
  const i = path.indexOf(marker)
  const rel = i >= 0 ? path.slice(i + marker.length) : path
  return rel.replace(/\.png$/, '')
}

/** Corps du stade (ou du plus haut stade dessiné en dessous), avec la skin portée s'il y en a une. */
export function bodyKey(stage: number, skin: string | null, has: (key: string) => boolean): string {
  if (skin) {
    for (let s = stage; s >= 1; s--) if (has(`skins/${skin}-${s}`)) return `skins/${skin}-${s}`
  }
  for (let s = stage; s >= 2; s--) if (has(`evolutions/stage${s}`)) return `evolutions/stage${s}`
  return 'spritesheet'
}

export function planLayers(stage: number, cosmetics: readonly string[], has: (key: string) => boolean): LayerPlan {
  // Un objet par emplacement (le premier gagne) ; objets inconnus ou sans image : ignorés.
  const bySlot = new Map<Slot, string>()
  for (const id of cosmetics) {
    const slot = slotOf(id)
    if (slot && !bySlot.has(slot)) bySlot.set(slot, id)
  }
  const layer = (slot: Slot): string[] => {
    const id = bySlot.get(slot)
    return id && has(`cosmetics/${id}`) ? [`cosmetics/${id}`] : []
  }
  const behind = BEHIND.flatMap(layer)
  const front = FRONT.flatMap(layer)
  return { keys: [...behind, bodyKey(stage, bySlot.get('skin') ?? null, has), ...front], bodyIndex: behind.length }
}
