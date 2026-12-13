// Vue de la partie envoyée aux fenêtres (stats). Calculée par game/game.ts côté main : la
// fenêtre affiche, elle ne calcule jamais les gains.

export interface GameView {
  coins: number
  earned: number
  xp: number
  level: { level: number; into: number; span: number }
  stage: { stage: number; name: string }
  nextStage: { stage: number; name: string; hours: number } | null
  /** Temps de code total (toutes journées). */
  totalSeconds: number
  streak: { current: number; best: number; freezes: number; frozenDays: string[] }
  shop: ShopItemView[]
  achievements: AchievementView[]
}

export interface ShopItemView {
  id: string
  name: string
  price: number
  kind: 'cosmetic' | 'consumable'
  slot: 'head' | 'face' | 'neck' | null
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

/** Apparence du pet (overlay) : stade d'évolution + cosmétiques portés, dans l'ordre de dessin. */
export interface PetAppearance {
  stage: number
  cosmetics: string[]
}
