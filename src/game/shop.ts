// Boutique : catalogue, achat, équipement. Module PUR.
//
// Un cosmétique = un PNG sur la MÊME grille que la spritesheet du pet
// (assets/pets/<pet>/cosmetics/<id>.png), dessiné par-dessus le corps. Un emplacement par
// zone (tête, visage, cou) : équiper un chapeau remplace le précédent.
import { STREAK_RULES } from './streak'

export type Slot = 'head' | 'face' | 'neck'
export const SLOTS: readonly Slot[] = ['head', 'face', 'neck']

export interface Cosmetic {
  kind: 'cosmetic'
  id: string
  name: string
  price: number
  slot: Slot
  /** Évolution minimale pour l'acheter. */
  minStage?: 2 | 3 | 4
}

export interface Consumable {
  kind: 'consumable'
  id: 'streak-freeze'
  name: string
  description: string
  price: number
  max: number
}

export type ShopItem = Cosmetic | Consumable

export const CATALOG: readonly ShopItem[] = [
  { kind: 'consumable', id: 'streak-freeze', name: 'Streak freeze', description: 'Saves your streak on a missed day (used automatically).', price: 200, max: STREAK_RULES.maxFreezes },
  { kind: 'cosmetic', id: 'cap', name: 'Dev cap', price: 150, slot: 'head' },
  { kind: 'cosmetic', id: 'bowtie', name: 'Bow tie', price: 180, slot: 'neck' },
  { kind: 'cosmetic', id: 'shades', name: 'Pixel shades', price: 220, slot: 'face' },
  { kind: 'cosmetic', id: 'party-hat', name: 'Party hat', price: 250, slot: 'head' },
  { kind: 'cosmetic', id: 'scarf', name: 'Cozy scarf', price: 300, slot: 'neck' },
  { kind: 'cosmetic', id: 'headphones', name: 'Headphones', price: 450, slot: 'head', minStage: 2 },
  { kind: 'cosmetic', id: 'crown', name: 'Crown', price: 1200, slot: 'head', minStage: 3 }
]

export const itemById = (id: string): ShopItem | undefined => CATALOG.find((i) => i.id === id)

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

/** Calques à dessiner, dans l'ordre (cou, visage, tête : le chapeau passe par-dessus tout). */
export const equippedLayers = (w: Pick<Wallet, 'equipped'>): string[] =>
  (['neck', 'face', 'head'] as const).map((s) => w.equipped[s]).filter((id): id is string => !!id)
