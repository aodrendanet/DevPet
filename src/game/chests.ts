// Coffres et ambre. Module PUR : le hasard est injecté (tests déterministes).
//
// L'ambre est une deuxième monnaie, gagnée seulement par des ÉTAPES (objectif du jour, série,
// niveau, succès), jamais par le temps brut : elle récompense la régularité, pas le grind.
// On peut aussi échanger des pièces contre de l'ambre, en quantité limitée chaque semaine.
//
// Un coffre donne un cosmétique : d'abord un objet qu'on n'a pas encore dans la rareté tirée ;
// si on les a déjà tous, c'est un doublon, remboursé en ambre. Garantie : jamais plus de
// `pity` coffres d'affilée sans épique ou mieux.
import { weekKeyOf } from './friends'
import { CATALOG, type Cosmetic, RARITIES, type Rarity } from './shop'

export const AMBER = {
  /** Cadeau de bienvenue (de quoi ouvrir un premier coffre). */
  starter: 10,
  /** Objectif du jour atteint (15 min). */
  dailyGoal: 2,
  /** Tous les 7 jours de série. */
  streakMilestone: 5,
  streakEvery: 7,
  /** Par niveau gagné. */
  levelUp: 3,
  /** Échange de pièces : 400 pièces → 1 ambre, 5 fois par semaine au plus. */
  trade: { coins: 400, amber: 1, perWeek: 5 }
} as const

/** Ambre d'un succès, selon sa difficulté (mesurée par sa récompense en pièces). */
export const amberForAchievement = (coinReward: number): number => (coinReward >= 500 ? 8 : coinReward >= 200 ? 5 : 3)

export const CHEST = {
  price: 10,
  /** Chances en pourcentage, affichées telles quelles dans la boutique. */
  odds: { common: 60, rare: 28, epic: 10, legendary: 2 } satisfies Record<Rarity, number>,
  /** Au plus 10 coffres d'affilée sans épique ou mieux. */
  pity: 10,
  /** Ambre rendue pour un doublon. */
  duplicateRefund: 4
} as const

export interface ChestState {
  opened: number
  /** Coffres ouverts depuis le dernier épique ou mieux. */
  sinceEpic: number
}

export interface TradeState {
  /** Lundi de la semaine des échanges comptés. */
  week: string
  count: number
}

export const newChestState = (): ChestState => ({ opened: 0, sinceEpic: 0 })
export const newTradeState = (): TradeState => ({ week: '', count: 0 })

const COSMETICS = CATALOG.filter((i): i is Cosmetic => i.kind === 'cosmetic')
export const CHEST_EXCLUSIVES: readonly Cosmetic[] = COSMETICS.filter((i) => i.chestOnly)

const isEpicOrBetter = (r: Rarity): boolean => r === 'epic' || r === 'legendary'

/** Coffres restants avant la garantie (1 = le prochain est épique ou mieux). */
export const pityIn = (c: ChestState): number => Math.max(1, CHEST.pity - c.sinceEpic)

export function rollRarity(c: ChestState, rng: () => number): Rarity {
  // Garantie : on ne tire plus que parmi épique et légendaire, aux mêmes proportions entre eux.
  const table = RARITIES.filter((r) => pityIn(c) > 1 || isEpicOrBetter(r)).map((r) => [r, CHEST.odds[r]] as const)
  const total = table.reduce((s, [, w]) => s + w, 0)
  let roll = rng() * total
  for (const [rarity, weight] of table) {
    if (roll < weight) return rarity
    roll -= weight
  }
  return table[table.length - 1]![0]
}

export type ChestResult =
  | { ok: true; itemId: string; rarity: Rarity; duplicate: boolean; refund: number }
  | { ok: false; reason: string }

/** Ouvre un coffre : modifie `w` et `c` en place. */
export function openChest(
  w: { amber: number; owned: string[] },
  c: ChestState,
  rng: () => number
): ChestResult {
  if (w.amber < CHEST.price) return { ok: false, reason: 'Not enough amber' }
  const rarity = rollRarity(c, rng)
  const all = COSMETICS.filter((i) => i.rarity === rarity)
  const fresh = all.filter((i) => !w.owned.includes(i.id))
  const pool = fresh.length > 0 ? fresh : all
  const item = pool[Math.min(pool.length - 1, Math.floor(rng() * pool.length))]!
  const duplicate = fresh.length === 0

  w.amber -= CHEST.price
  c.opened++
  c.sinceEpic = isEpicOrBetter(rarity) ? 0 : c.sinceEpic + 1
  if (duplicate) w.amber += CHEST.duplicateRefund
  else w.owned.push(item.id)
  return { ok: true, itemId: item.id, rarity, duplicate, refund: duplicate ? CHEST.duplicateRefund : 0 }
}

/** Échanges encore possibles cette semaine. */
export const tradesLeft = (t: TradeState, todayKey: string): number =>
  AMBER.trade.perWeek - (t.week === weekKeyOf(todayKey) ? t.count : 0)

/** Échange des pièces contre de l'ambre : modifie `w` et `t` en place. */
export function tradeCoins(
  w: { coins: number; amber: number },
  t: TradeState,
  todayKey: string
): { ok: true } | { ok: false; reason: string } {
  const week = weekKeyOf(todayKey)
  if (tradesLeft(t, todayKey) <= 0) return { ok: false, reason: 'No trades left this week' }
  if (w.coins < AMBER.trade.coins) return { ok: false, reason: 'Not enough coins' }
  if (t.week !== week) {
    t.week = week
    t.count = 0
  }
  w.coins -= AMBER.trade.coins
  w.amber += AMBER.trade.amber
  t.count++
  return { ok: true }
}
