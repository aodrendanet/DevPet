// Vue de la partie envoyée aux fenêtres (stats). Calculée par game/game.ts côté main : la
// fenêtre affiche, elle ne calcule jamais les gains.

import type { TreatKind, Vibe } from './friends'
import type { RoomView } from './room'

export type Rarity = 'common' | 'rare' | 'epic' | 'legendary'
export type SlotName = 'skin' | 'back' | 'head' | 'face' | 'neck' | 'aura' | 'trail'

export interface GameView {
  /** Nom du pet ('' : pas encore choisi). */
  petName: string
  /** Humeur du moment, montrée aux amis. */
  vibe: Vibe | null
  coins: number
  /** Deuxième monnaie : ouvre les coffres. */
  amber: number
  chest: ChestView
  earned: number
  xp: number
  level: { level: number; into: number; span: number }
  stage: { stage: number; name: string }
  nextStage: { stage: number; name: string; hours: number } | null
  /** Toutes les évolutions (chemin affiché dans l'onglet Pet). */
  stages: Array<{ stage: number; name: string; hours: number }>
  /** Temps de code total (toutes journées). */
  totalSeconds: number
  streak: { current: number; best: number; freezes: number; frozenDays: string[] }
  shop: ShopItemView[]
  room: RoomView
  quests: QuestView[]
  focus: FocusView
  garden: GardenView
  arcade: { best: number; weekBest: number; plays: number; week: string }
  achievements: AchievementView[]
}

export interface ShopItemView {
  id: string
  name: string
  price: number
  kind: 'cosmetic' | 'consumable'
  rarity: Rarity
  /** Le calque bouge (hélice, flammes…). */
  animated: boolean
  slot: SlotName | null
  /** Introuvable en boutique : seulement dans les coffres. */
  chestOnly: boolean
  description: string | null
  minStage: number | null
  owned: boolean
  equipped: boolean
  /** Consommables : combien on en a / maximum. */
  count: number | null
  max: number | null
}

export interface AchievementView {
  id: string
  name: string
  description: string
  reward: number
  unlockedAt: number | null
  value: number
  goal: number
  unit: 'seconds' | 'count'
}

export interface ChestView {
  price: number
  /** Chances en pourcentage par rareté. */
  odds: Record<Rarity, number>
  /** Coffres restants avant la garantie "épique ou mieux" (1 = le prochain). */
  pityIn: number
  pity: number
  duplicateRefund: number
  opened: number
  /** Échange pièces → ambre. */
  trade: { coins: number; amber: number; left: number; perWeek: number }
  /** Comment gagner de l'ambre (affiché tel quel). */
  earn: { dailyGoal: number; streakMilestone: number; streakEvery: number; levelUp: number; achievement: [number, number] }
}

export interface QuestView {
  id: string
  name: string
  value: number
  goal: number
  unit: 'seconds' | 'count'
  reward: number
  done: boolean
}

/** Minuteur de concentration. */
export interface FocusView {
  running: { minutes: number; endsAt: number } | null
  /** Sessions réussies depuis le début. */
  done: number
  /** Durées proposées (minutes) et pièces gagnées à la fin. */
  options: Array<{ minutes: number; reward: number }>
}

export interface GardenView {
  /** Pots (null : vide). `step` : étape dessinée, de 0 (graine) à 4 (fleur) ; `left` : secondes de code restantes. */
  pots: Array<{ id: string; name: string; rarity: Rarity; step: number; progress: number; left: number } | null>
  /** Toutes les espèces : graines en réserve et fleurs déjà cueillies. */
  species: Array<{ id: string; name: string; rarity: Rarity; minutes: number; note: string; seeds: number; grown: number }>
}

export type ChestResult =
  | { ok: true; itemId: string; rarity: Rarity; duplicate: boolean; refund: number }
  | { ok: false; reason: string }

/** Apparence du pet (overlay) : stade d'évolution + cosmétiques portés, dans l'ordre de dessin. */
export interface PetAppearance {
  stage: number
  cosmetics: string[]
  /** Effets dessinés par le code (pet/ambient.ts) ; null : aucun. */
  aura: string | null
  trail: string | null
}

/** Effet de récompense joué au-dessus du pet (pièces, niveau, évolution…). */
export type PetFx =
  | { kind: 'coins'; amount: number }
  | { kind: 'level-up'; level: number }
  | { kind: 'evolve'; stage: number }
  | { kind: 'achievement'; reward: number }
  | { kind: 'purchase' }
  | { kind: 'chest'; rarity: Rarity }
  | { kind: 'streak'; days: number }
  | { kind: 'quest'; reward: number }
  | { kind: 'treat'; treat: TreatKind }
  | { kind: 'bloom' }
  /** Caresse sur le bureau. */
  | { kind: 'pet' }
  /** Bulle de dialogue (textes de game/chatter.ts). */
  | { kind: 'say'; text: string }
