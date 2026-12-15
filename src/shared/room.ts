// Pièce du pet : ce qui circule entre le main et la fenêtre. Les règles sont dans game/furniture.ts.

export interface PlacedItem {
  id: string
  /** Coin haut-gauche, en pixels de la pièce. */
  x: number
  y: number
  /** Retourné gauche/droite. */
  flip?: boolean
  /** Éteint à la main (lampe, écran, radio). */
  off?: boolean
}

export interface RoomLayout {
  /** Papier peint et sol (ids de SURFACES). */
  wall: string
  floor: string
  items: PlacedItem[]
}

export interface RoomView {
  layout: RoomLayout
  /** Meubles possédés : id → nombre d'exemplaires. */
  furniture: Record<string, number>
  /** Papiers peints et sols possédés. */
  surfaces: string[]
  cozy: { points: number; level: number; max: number; next: number | null }
}
