// Boutique : catalogue, achat, équipement. Module PUR.
//
// Un cosmétique = un PNG sur la MÊME grille que la spritesheet du pet, dessiné avec le corps :
//   - skin  : remplace le corps entier (assets/pets/<pet>/skins/<id>-<stade>.png) ;
//   - back  : dessiné DERRIÈRE le corps (cape, ailes…) ;
//   - neck, face, head : par-dessus le corps, dans cet ordre (le chapeau passe au-dessus de tout).
// Un emplacement par zone : équiper un chapeau remplace le précédent.
//
// Deux emplacements d'EFFETS, sans PNG : ils sont dessinés par le code (pet/ambient.ts) :
//   - aura  : animée autour du pet ;
//   - trail : traînée laissée derrière lui quand il marche.
// Les objets `chestOnly` ne s'achètent pas : on les trouve seulement dans les coffres (chests.ts).
import { STREAK_RULES } from './streak'

export type Slot = 'skin' | 'back' | 'head' | 'face' | 'neck' | 'aura' | 'trail'
export const SLOTS: readonly Slot[] = ['skin', 'back', 'head', 'face', 'neck', 'aura', 'trail']
/** Emplacements dessinés avec des PNG (calques de la spritesheet). */
export const SPRITE_SLOTS: readonly Slot[] = ['skin', 'back', 'head', 'face', 'neck']
/** Emplacements dessinés par le code (aura, traînée). */
export const EFFECT_SLOTS = ['aura', 'trail'] as const
export type EffectSlot = (typeof EFFECT_SLOTS)[number]

export type Rarity = 'common' | 'rare' | 'epic' | 'legendary'
export const RARITIES: readonly Rarity[] = ['common', 'rare', 'epic', 'legendary']

export interface Cosmetic {
  kind: 'cosmetic'
  id: string
  name: string
  price: number
  slot: Slot
  rarity: Rarity
  /** Évolution minimale pour l'acheter. */
  minStage?: 2 | 3 | 4
  /** Le calque bouge d'une frame à l'autre (hélice, flammes, étoiles…). */
  animated?: boolean
  /** Introuvable en boutique : seulement dans les coffres. */
  chestOnly?: boolean
}

export interface Consumable {
  kind: 'consumable'
  id: 'streak-freeze'
  name: string
  description: string
  price: number
  max: number
  rarity: Rarity
}

export type ShopItem = Cosmetic | Consumable

const c = (
  id: string,
  name: string,
  slot: Slot,
  rarity: Rarity,
  price: number,
  extra: Pick<Cosmetic, 'minStage' | 'animated'> = {}
): Cosmetic => ({ kind: 'cosmetic', id, name, slot, rarity, price, ...extra })

/** Exclusivité des coffres (pas de prix : elle ne s'achète pas). */
const x = (id: string, name: string, slot: Slot, rarity: Rarity): Cosmetic => ({
  kind: 'cosmetic',
  id,
  name,
  slot,
  rarity,
  price: 0,
  animated: true,
  chestOnly: true
})

export const CATALOG: readonly ShopItem[] = [
  {
    kind: 'consumable',
    id: 'streak-freeze',
    name: 'Streak freeze',
    description: 'Saves your streak on a missed day (used automatically).',
    price: 200,
    max: STREAK_RULES.maxFreezes,
    rarity: 'common'
  },
  // Tête
  c('cap', 'Dev cap', 'head', 'common', 150),
  c('beanie', 'Cozy beanie', 'head', 'common', 180),
  c('party-hat', 'Party hat', 'head', 'common', 250),
  c('cat-ears', 'Cat ears', 'head', 'rare', 350),
  c('headphones', 'Headphones', 'head', 'rare', 450, { minStage: 2 }),
  c('viking', 'Viking helmet', 'head', 'rare', 480),
  c('propeller', 'Propeller cap', 'head', 'epic', 700, { animated: true }),
  c('wizard-hat', 'Wizard hat', 'head', 'epic', 900, { minStage: 2, animated: true }),
  c('crown', 'Crown', 'head', 'legendary', 1200, { minStage: 3 }),
  c('halo', 'Halo', 'head', 'legendary', 2000, { minStage: 3, animated: true }),
  // Visage
  c('nerd-glasses', 'Nerd glasses', 'face', 'common', 160),
  c('shades', 'Pixel shades', 'face', 'common', 220),
  c('mustache', 'Fancy mustache', 'face', 'rare', 300),
  c('heart-shades', 'Heart shades', 'face', 'rare', 380),
  c('monocle', 'Monocle', 'face', 'epic', 600),
  c('visor', 'Cyber visor', 'face', 'legendary', 1500, { minStage: 2, animated: true }),
  // Cou
  c('bowtie', 'Bow tie', 'neck', 'common', 180),
  c('lanyard', 'Conference badge', 'neck', 'common', 200),
  c('scarf', 'Cozy scarf', 'neck', 'common', 300),
  c('medal', 'Gold medal', 'neck', 'rare', 500),
  c('gold-chain', 'Gold chain', 'neck', 'epic', 800),
  // Dos (derrière le corps)
  c('backpack', 'Backpack', 'back', 'common', 300),
  c('cape', 'Hero cape', 'back', 'rare', 550, { animated: true }),
  c('wings', 'Angel wings', 'back', 'epic', 1000, { minStage: 2, animated: true }),
  c('jetpack', 'Jetpack', 'back', 'legendary', 1800, { minStage: 3, animated: true }),
  // Couleurs du corps
  c('mint', 'Mint skin', 'skin', 'rare', 500),
  c('ocean', 'Ocean skin', 'skin', 'rare', 600),
  c('berry', 'Berry skin', 'skin', 'rare', 600),
  c('midnight', 'Midnight skin', 'skin', 'epic', 1000),
  c('galaxy', 'Galaxy skin', 'skin', 'legendary', 2500, { minStage: 2, animated: true }),
  // ── Exclusivités des coffres ──
  // Auras
  x('fireflies', 'Firefly friends', 'aura', 'rare'),
  x('snowfall', 'Pocket snowfall', 'aura', 'rare'),
  x('pixel-flames', 'Pixel flames', 'aura', 'epic'),
  x('rainbow-ring', 'Rainbow ring', 'aura', 'legendary'),
  // Traînées
  x('footprints', 'Footprints', 'trail', 'common'),
  x('leaf-trail', 'Falling leaves', 'trail', 'common'),
  x('stardust', 'Stardust', 'trail', 'rare'),
  x('code-trail', 'Code trail', 'trail', 'epic'),
  x('rainbow-trail', 'Rainbow trail', 'trail', 'legendary'),
  // Carapaces brillantes
  x('gold-shell', 'Golden shell', 'skin', 'epic'),
  x('holo-shell', 'Holo shell', 'skin', 'legendary')
]

export const itemById = (id: string): ShopItem | undefined => CATALOG.find((i) => i.id === id)

/** Emplacement d'un cosmétique connu (undefined : objet inconnu, ex. d'une version plus récente). */
export function slotOf(id: string): Slot | undefined {
  const item = itemById(id)
  return item?.kind === 'cosmetic' ? item.slot : undefined
}

/** La partie de l'état du jeu que la boutique lit et modifie. */
export interface Wallet {
  coins: number
  owned: string[]
  equipped: Partial<Record<Slot, string>>
  freezes: number
}

export type BuyResult = { ok: true } | { ok: false; reason: string }

export function buy(w: Wallet, id: string, stage: number): BuyResult {
  const item = itemById(id)
  if (!item) return { ok: false, reason: 'Unknown item' }
  if (item.kind === 'cosmetic') {
    if (item.chestOnly) return { ok: false, reason: 'Only found in chests' }
    if (w.owned.includes(id)) return { ok: false, reason: 'Already owned' }
    if (item.minStage && stage < item.minStage) return { ok: false, reason: `Unlocks at evolution ${item.minStage}` }
  } else if (w.freezes >= item.max) {
    return { ok: false, reason: `You can hold ${item.max} at most` }
  }
  if (w.coins < item.price) return { ok: false, reason: 'Not enough coins' }
  w.coins -= item.price
  if (item.kind === 'cosmetic') {
    w.owned.push(id)
    w.equipped[item.slot] = id // on porte tout de suite ce qu'on vient d'acheter
  } else {
    w.freezes++
  }
  return { ok: true }
}

/** Équipe (ou retire avec `id = null`) un cosmétique possédé. */
export function equip(w: Wallet, slot: Slot, id: string | null): boolean {
  if (id === null) {
    delete w.equipped[slot]
    return true
  }
  const item = itemById(id)
  if (!item || item.kind !== 'cosmetic' || item.slot !== slot || !w.owned.includes(id)) return false
  w.equipped[slot] = id
  return true
}

/**
 * Cosmétiques portés, par ordre d'IMPORTANCE visuelle (skin, tête, dos, visage, cou). C'est aussi
 * l'ordre envoyé au classement, qui peut tronquer la liste. L'ordre de DESSIN est calculé à part,
 * à partir des emplacements (voir look.ts) : il ne dépend pas de l'ordre de cette liste.
 */
export const equippedLayers = (w: Pick<Wallet, 'equipped'>): string[] =>
  (['skin', 'head', 'back', 'face', 'neck'] as const).map((s) => w.equipped[s]).filter((id): id is string => !!id)

/** Aura et traînée portées (null : rien). */
export const equippedEffects = (w: Pick<Wallet, 'equipped'>): Record<EffectSlot, string | null> => ({
  aura: w.equipped.aura ?? null,
  trail: w.equipped.trail ?? null
})
