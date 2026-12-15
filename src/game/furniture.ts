// Pièce du pet : catalogue des meubles et règles de placement. Module PUR, partagé par le main
// (validation, achats), l'éditeur (fenêtre stats) et le script qui dessine les images.
//
// Repère : pixels de la pièce (160×96), origine en haut à gauche. Un objet est repéré par son
// coin haut-gauche. Le mur va de 0 à FLOOR, le sol de FLOOR au bas.
import type { Rarity } from '@shared/game'
import type { PlacedItem, RoomLayout } from '@shared/room'
import { SPECIES } from './garden'

export const ROOM_W = 160
export const ROOM_H = 96
export const FLOOR = 62
/** Plinthe : rien ne s'accroche dessus. */
export const BASEBOARD = 4
export const MAX_PLACED = 60
export const MAX_COPIES = 5

/** wall : accroché ; floor : posé au sol ; rug : à plat sous le reste ; small : sur un meuble ou au sol. */
export type FurnitureKind = 'wall' | 'floor' | 'rug' | 'small'
export type FurnitureCategory =
  | 'windows'
  | 'wall'
  | 'lights'
  | 'beds'
  | 'furniture'
  | 'tech'
  | 'plants'
  | 'garden'
  | 'rugs'
  | 'small'

export interface FurnitureDef {
  id: string
  name: string
  kind: FurnitureKind
  category: FurnitureCategory
  rarity: Rarity
  /** Pièces ; 0 : fait partie des meubles de départ. */
  price: number
  w: number
  h: number
  /** Vient du jardin : ne s'achète pas, se cultive (game/garden.ts). */
  grown?: boolean
  /** Dessus où poser les petits objets : hauteur (depuis le haut) et bornes gauche/droite. */
  surface?: { y: number; x0: number; x1: number }
  /** Source de lumière (centre, rayon), allumée le soir. */
  light?: { x: number; y: number; r: number; color: string }
  /** Vitres : on y voit le ciel. */
  panes?: ReadonlyArray<{ x: number; y: number; w: number; h: number }>
  /** Couchage : où se posent les pieds du pet. */
  bed?: { x: number; y: number }
  /** Ce qui bouge (dessiné par le code par-dessus l'image). */
  live?: 'clock' | 'fire' | 'aquarium' | 'screen' | 'music' | 'arcade' | 'rack' | 'lava' | 'candle' | 'fairy'
}

const WARM = '#ff9448'

type Extra = Pick<FurnitureDef, 'grown' | 'surface' | 'light' | 'panes' | 'bed' | 'live'>
const f = (
  id: string,
  name: string,
  kind: FurnitureKind,
  category: FurnitureCategory,
  rarity: Rarity,
  price: number,
  w: number,
  h: number,
  extra: Extra = {}
): FurnitureDef => ({ id, name, kind, category, rarity, price, w, h, ...extra })

/** Dessus plat sur toute la largeur (moins le contour). */
const top = (w: number, y: number): FurnitureDef['surface'] => ({ y, x0: 1, x1: w - 1 })

/** Meuble d'une espèce cultivée. */
export const grownId = (species: string): string => `grown-${species}`
const GROWN_LIGHT: Record<string, FurnitureDef['light']> = {
  glowcap: { x: 8, y: 9, r: 13, color: '#7fe8d8' },
  moonlily: { x: 8, y: 7, r: 15, color: '#a9b8ff' },
  emberfern: { x: 8, y: 9, r: 14, color: '#ff8f45' },
  byteblossom: { x: 8, y: 7, r: 18, color: '#7fe8ff' }
}

export const FURNITURE: readonly FurnitureDef[] = [
  // Fenêtres
  f('window-wood', 'Wooden window', 'wall', 'windows', 'common', 0, 36, 32, {
    panes: [
      { x: 5, y: 3, w: 12, h: 11 },
      { x: 19, y: 3, w: 12, h: 11 },
      { x: 5, y: 16, w: 12, h: 10 },
      { x: 19, y: 16, w: 12, h: 10 }
    ]
  }),
  f('window-round', 'Porthole', 'wall', 'windows', 'rare', 350, 28, 28, { panes: [{ x: 4, y: 4, w: 20, h: 20 }] }),
  f('window-bay', 'Panorama window', 'wall', 'windows', 'epic', 900, 62, 38, {
    panes: [
      { x: 4, y: 4, w: 16, h: 28 },
      { x: 23, y: 4, w: 16, h: 28 },
      { x: 42, y: 4, w: 16, h: 28 }
    ]
  }),
  // Au mur
  f('poster-code', 'Code poster', 'wall', 'wall', 'common', 0, 26, 20),
  f('poster-beetle', 'Beetle portrait', 'wall', 'wall', 'common', 150, 20, 23),
  f('corkboard', 'Cork board', 'wall', 'wall', 'common', 170, 27, 19),
  f('bunting', 'Bunting', 'wall', 'wall', 'common', 120, 48, 11),
  f('wall-clock', 'Wall clock', 'wall', 'wall', 'rare', 260, 15, 15, { live: 'clock' }),
  f('wall-shelf', 'Wall shelf', 'wall', 'wall', 'common', 180, 34, 6, { surface: top(34, 1) }),
  f('landscape', 'Mountain painting', 'wall', 'wall', 'rare', 320, 32, 22),
  // Lumières
  f('floor-lamp', 'Floor lamp', 'floor', 'lights', 'common', 0, 13, 40, { light: { x: 6, y: 6, r: 30, color: WARM } }),
  f('fairy-lights', 'Fairy lights', 'wall', 'lights', 'rare', 380, 56, 11, {
    light: { x: 28, y: 6, r: 27, color: '#ffb0c8' },
    live: 'fairy'
  }),
  f('neon-sign', 'Neon sign', 'wall', 'lights', 'epic', 700, 32, 17, { light: { x: 16, y: 8, r: 28, color: '#ff6fd0' } }),
  f('desk-lamp', 'Desk lamp', 'small', 'lights', 'common', 160, 12, 14, { light: { x: 8, y: 5, r: 20, color: WARM } }),
  f('lava-lamp', 'Lava lamp', 'small', 'lights', 'rare', 400, 9, 17, {
    light: { x: 4, y: 7, r: 18, color: '#c27bff' },
    live: 'lava'
  }),
  f('candle', 'Candle', 'small', 'lights', 'common', 90, 7, 11, { light: { x: 3, y: 2, r: 14, color: WARM }, live: 'candle' }),
  f('fireplace', 'Fireplace', 'floor', 'lights', 'legendary', 1600, 46, 40, {
    surface: top(46, 1),
    light: { x: 23, y: 28, r: 38, color: '#ff8f45' },
    live: 'fire'
  }),
  // Lits
  f('basket', 'Cushion basket', 'floor', 'beds', 'common', 0, 40, 14, { bed: { x: 20, y: 9 } }),
  f('bed', 'Cozy bed', 'floor', 'beds', 'rare', 750, 60, 28, { bed: { x: 27, y: 18 } }),
  f('tent', 'Camping tent', 'floor', 'beds', 'epic', 1200, 56, 42, { bed: { x: 28, y: 40 } }),
  // Meubles
  f('coffee-table', 'Coffee table', 'floor', 'furniture', 'common', 190, 34, 14, { surface: top(34, 2) }),
  f('desk', 'Coder desk', 'floor', 'furniture', 'rare', 420, 50, 24, { surface: top(50, 2) }),
  f('bookshelf', 'Bookshelf', 'floor', 'furniture', 'rare', 520, 30, 46, { surface: top(30, 1) }),
  f('dresser', 'Dresser', 'floor', 'furniture', 'common', 300, 32, 25, { surface: top(32, 1) }),
  f('armchair', 'Armchair', 'floor', 'furniture', 'rare', 450, 36, 29),
  f('bean-bag', 'Bean bag', 'floor', 'furniture', 'common', 240, 28, 19),
  f('trophy-case', 'Trophy case', 'floor', 'furniture', 'epic', 950, 30, 42, { surface: top(30, 1) }),
  // Tech
  f('computer', 'Dev computer', 'small', 'tech', 'rare', 550, 22, 18, {
    light: { x: 11, y: 7, r: 17, color: '#7fd0ff' },
    live: 'screen'
  }),
  f('radio', 'Lo-fi radio', 'small', 'tech', 'rare', 300, 17, 13, { live: 'music' }),
  f('server-rack', 'Server rack', 'floor', 'tech', 'epic', 1000, 22, 42, {
    surface: top(22, 1),
    light: { x: 11, y: 20, r: 16, color: '#6fe0a0' },
    live: 'rack'
  }),
  f('aquarium', 'Aquarium', 'floor', 'tech', 'epic', 1200, 38, 33, {
    light: { x: 19, y: 11, r: 26, color: '#6fd3ff' },
    live: 'aquarium'
  }),
  f('arcade', 'Arcade cabinet', 'floor', 'tech', 'legendary', 1800, 24, 44, {
    light: { x: 12, y: 15, r: 24, color: '#ff7fd8' },
    live: 'arcade'
  }),
  // Plantes
  f('plant', 'Leafy plant', 'floor', 'plants', 'common', 0, 18, 28),
  f('cactus', 'Big cactus', 'floor', 'plants', 'common', 160, 16, 25),
  f('lemon-tree', 'Lemon tree', 'floor', 'plants', 'rare', 480, 28, 44),
  f('succulent', 'Succulent', 'small', 'plants', 'common', 70, 9, 10),
  f('bonsai', 'Bonsai', 'small', 'plants', 'rare', 340, 19, 17),
  f('flowers', 'Vase of flowers', 'small', 'plants', 'common', 130, 11, 17),
  // Tapis
  f('rug-round', 'Round rug', 'rug', 'rugs', 'common', 0, 56, 15),
  f('rug-stripes', 'Striped rug', 'rug', 'rugs', 'common', 170, 62, 15),
  f('rug-leaf', 'Leaf rug', 'rug', 'rugs', 'rare', 300, 54, 17),
  f('rug-galaxy', 'Galaxy rug', 'rug', 'rugs', 'epic', 750, 64, 18),
  // Petits objets
  f('mug', 'Coffee mug', 'small', 'small', 'common', 60, 9, 8),
  f('books', 'Pile of books', 'small', 'small', 'common', 80, 15, 10),
  f('duck', 'Rubber duck', 'small', 'small', 'common', 110, 11, 10),
  f('globe', 'Globe', 'small', 'small', 'rare', 260, 13, 16),
  f('teddy', 'Teddy bear', 'small', 'small', 'rare', 280, 14, 15),
  // Fleurs du jardin
  ...SPECIES.map((sp) => f(grownId(sp.id), sp.name, 'small', 'garden', sp.rarity, 0, 16, 24, { grown: true, light: GROWN_LIGHT[sp.id] }))
]

export const CATEGORIES: ReadonlyArray<{ id: FurnitureCategory; label: string }> = [
  { id: 'windows', label: 'Windows' },
  { id: 'wall', label: 'Wall' },
  { id: 'lights', label: 'Lights' },
  { id: 'beds', label: 'Beds' },
  { id: 'furniture', label: 'Furniture' },
  { id: 'tech', label: 'Tech' },
  { id: 'plants', label: 'Plants' },
  { id: 'garden', label: 'Garden' },
  { id: 'rugs', label: 'Rugs' },
  { id: 'small', label: 'Small things' }
]

/** Papiers peints et sols : achetés une fois, utilisables à volonté. */
export interface SurfaceDef {
  id: string
  name: string
  type: 'wall' | 'floor'
  price: number
}
const s = (id: string, name: string, type: 'wall' | 'floor', price: number): SurfaceDef => ({ id, name, type, price })
export const SURFACES: readonly SurfaceDef[] = [
  s('wall-teal', 'Teal diamonds', 'wall', 0),
  s('wall-cream', 'Cream stripes', 'wall', 150),
  s('wall-rose', 'Rose dots', 'wall', 150),
  s('wall-brick', 'Red brick', 'wall', 250),
  s('wall-forest', 'Forest', 'wall', 350),
  s('wall-wood', 'Log cabin', 'wall', 350),
  s('wall-stars', 'Night sky', 'wall', 500),
  s('wall-circuit', 'Circuit board', 'wall', 600),
  s('floor-oak', 'Oak planks', 'floor', 0),
  s('floor-walnut', 'Dark walnut', 'floor', 150),
  s('floor-tiles', 'Checkered tiles', 'floor', 200),
  s('floor-carpet', 'Soft carpet', 'floor', 200),
  s('floor-tatami', 'Tatami', 'floor', 300),
  s('floor-grass', 'Indoor lawn', 'floor', 400)
]

const DEFS = new Map(FURNITURE.map((d) => [d.id, d]))
export const furnitureById = (id: string): FurnitureDef | undefined => DEFS.get(id)
export const surfaceById = (id: string): SurfaceDef | undefined => SURFACES.find((d) => d.id === id)

export const starterLayout = (): RoomLayout => ({
  wall: 'wall-teal',
  floor: 'floor-oak',
  items: [
    { id: 'rug-round', x: 54, y: 78 },
    { id: 'window-wood', x: 24, y: 10 },
    { id: 'poster-code', x: 96, y: 14 },
    { id: 'plant', x: 4, y: 40 },
    { id: 'floor-lamp', x: 143, y: 28 },
    { id: 'basket', x: 98, y: 58 }
  ]
})

// ─── Placement ───────────────────────────────────────────────────────────────────────────────

const clamp = (v: number, min: number, max: number): number => Math.min(max, Math.max(min, v))

/** Profondeur d'un objet au sol (ligne des pieds) : sert aussi à placer le pet devant ou derrière. */
export const depthOf = (item: PlacedItem): number => item.y + (DEFS.get(item.id)?.h ?? 0)

/** Dessus d'un meuble posé, en coordonnées de la pièce (null : on ne pose rien dessus). */
function surfaceOf(item: PlacedItem): { y: number; x0: number; x1: number } | null {
  const def = DEFS.get(item.id)
  if (!def?.surface) return null
  const { y, x0, x1 } = def.surface
  return { y: item.y + y, x0: item.x + (item.flip ? def.w - x1 : x0), x1: item.x + (item.flip ? def.w - x0 : x1) }
}

/** Index du meuble qui porte l'objet `index` (-1 : il est au sol, ou ce n'est pas un petit objet). */
export function supportOf(items: readonly PlacedItem[], index: number): number {
  const item = items[index]
  const def = item && DEFS.get(item.id)
  if (!item || def?.kind !== 'small') return -1
  const center = item.x + def.w / 2
  return items.findIndex((other, i) => {
    const on = i === index ? null : surfaceOf(other)
    return on !== null && on.y === depthOf(item) && center >= on.x0 && center <= on.x1
  })
}

/** À combien de pixels un petit objet est "aspiré" par le dessus d'un meuble. */
const SNAP = 10

/**
 * Place un objet au plus près de (x, y) en respectant sa nature. Un petit objet tombe sur le
 * meuble qui se trouve dessous (ou juste au-dessus, à quelques pixels près), sinon au sol.
 */
export function settle(items: readonly PlacedItem[], item: PlacedItem, self = -1): PlacedItem {
  const def = DEFS.get(item.id)
  if (!def) return item
  const x = clamp(Math.round(item.x), 0, ROOM_W - def.w)
  const y = Math.round(item.y)
  switch (def.kind) {
    case 'wall':
      return { ...item, x, y: clamp(y, 0, FLOOR - BASEBOARD - def.h) }
    case 'rug':
      return { ...item, x, y: clamp(y, FLOOR, ROOM_H - def.h) }
    case 'floor':
      return { ...item, x, y: clamp(y, FLOOR + 3 - def.h, ROOM_H - def.h) }
    case 'small': {
      const bottom = y + def.h
      const center = x + def.w / 2
      const onFloor = bottom >= FLOOR + 3
      const tops = items.flatMap((other, i) => {
        const on = i === self ? null : surfaceOf(other)
        if (!on || center < on.x0 || center > on.x1 || on.y < def.h) return []
        const gap = on.y - bottom // > 0 : le meuble est dessous
        return gap < -SNAP || (onFloor && gap > SNAP) ? [] : [on.y]
      })
      const base = tops.length
        ? tops.reduce((a, b) => (Math.abs(b - bottom) < Math.abs(a - bottom) ? b : a))
        : clamp(bottom, FLOOR + 3, ROOM_H)
      return { ...item, x, y: base - def.h }
    }
  }
}

/** Déplace un objet ; ce qui est posé dessus le suit. */
export function moveItem(items: readonly PlacedItem[], index: number, x: number, y: number): PlacedItem[] {
  const item = items[index]
  if (!item) return [...items]
  const riders = items.map((_, i) => supportOf(items, i) === index)
  const moved = settle(items, { ...item, x, y }, index)
  const dx = moved.x - item.x
  const dy = moved.y - item.y
  return items.map((it, i) => (i === index ? moved : riders[i] ? { ...it, x: it.x + dx, y: it.y + dy } : it))
}

/** Retire un objet ; ce qui était dessus tombe. */
export function removeItem(items: readonly PlacedItem[], index: number): PlacedItem[] {
  const riders = new Set(items.filter((_, i) => supportOf(items, i) === index))
  const rest = items.filter((_, i) => i !== index)
  return rest.map((it, i) => (riders.has(it) ? settle(rest, it, i) : it))
}

/** Retourne un objet (gauche/droite), avec ce qui est posé dessus. */
export function flipItem(items: readonly PlacedItem[], index: number): PlacedItem[] {
  const item = items[index]
  const def = item && DEFS.get(item.id)
  if (!item || !def) return [...items]
  const riders = items.map((_, i) => supportOf(items, i) === index)
  return items.map((it, i) => {
    if (i === index) return { ...it, flip: !it.flip }
    return riders[i] ? { ...it, x: 2 * item.x + def.w - it.x - DEFS.get(it.id)!.w } : it
  })
}

/** Ordre de dessin : tapis, mur, puis sol du fond vers l'avant (un petit objet suit son support). */
export function drawOrder(items: readonly PlacedItem[]): Array<{ index: number; depth: number }> {
  const depth = (i: number): number => {
    const kind = DEFS.get(items[i]!.id)?.kind
    if (kind === 'rug') return -2000 + i
    if (kind === 'wall') return -1000 + i
    const support = supportOf(items, i)
    return support < 0 ? depthOf(items[i]!) : depth(support) + 0.5
  }
  return items.map((_, index) => ({ index, depth: depth(index) })).sort((a, b) => a.depth - b.depth || a.index - b.index)
}

export interface RoomOwned {
  furniture: Readonly<Record<string, number>>
  surfaces: readonly string[]
}

/** Plan reçu d'une page ou du disque → plan valide (objets possédés, à leur place). */
export function normalizeLayout(raw: unknown, owned: RoomOwned): RoomLayout {
  const base = starterLayout()
  if (typeof raw !== 'object' || raw === null) return base
  const r = raw as Record<string, unknown>
  const surface = (v: unknown, type: 'wall' | 'floor'): string =>
    typeof v === 'string' && surfaceById(v)?.type === type && owned.surfaces.includes(v) ? v : base[type]
  const items: PlacedItem[] = []
  const used = new Map<string, number>()
  for (const it of Array.isArray(r.items) ? r.items.slice(0, MAX_PLACED * 2) : []) {
    if (typeof it !== 'object' || it === null || items.length >= MAX_PLACED) continue
    const { id, x, y, flip, off } = it as Record<string, unknown>
    if (typeof id !== 'string' || !DEFS.has(id) || !Number.isFinite(x) || !Number.isFinite(y)) continue
    const count = (used.get(id) ?? 0) + 1
    if (count > (owned.furniture[id] ?? 0)) continue
    used.set(id, count)
    items.push({ id, x: x as number, y: y as number, ...(flip === true && { flip }), ...(off === true && { off }) })
  }
  // Les petits objets en dernier : leurs supports doivent déjà être à leur place.
  const isSmall = (it: PlacedItem): boolean => DEFS.get(it.id)!.kind === 'small'
  const settled = items.map((it) => (isSmall(it) ? it : settle([], it)))
  return {
    wall: surface(r.wall, 'wall'),
    floor: surface(r.floor, 'floor'),
    items: settled.map((it, i) => (isSmall(it) ? settle(settled, it, i) : it))
  }
}

const ANYTHING: RoomOwned = {
  furniture: Object.fromEntries(FURNITURE.map((d) => [d.id, MAX_COPIES + 1])),
  surfaces: SURFACES.map((d) => d.id)
}
/** Place tout correctement sans vérifier qui possède quoi (pièce d'un ami, essais de l'éditeur). */
export const visitedLayout = (raw: unknown): RoomLayout => normalizeLayout(raw, ANYTHING)

// ─── Confort ─────────────────────────────────────────────────────────────────────────────────

/** Points de confort d'un meuble : plus il est cher (ou rare, au jardin), plus il compte. */
const GROWN_COZY = { common: 2, rare: 4, epic: 7, legendary: 12 } as const
export const cozyOf = (def: FurnitureDef): number =>
  def.grown ? GROWN_COZY[def.rarity] : 1 + Math.round(def.price / 120)

/** Points nécessaires pour chaque cœur. */
export const COZY_LEVELS = [10, 22, 38, 58, 80] as const

export interface Cozy {
  points: number
  level: number
  max: number
  /** Points du prochain cœur (null : au maximum). */
  next: number | null
}

/** Confort de la pièce. Les doubles ne comptent pas : c'est la variété qui rend une pièce cosy. */
export function cozyLevel(items: readonly PlacedItem[]): Cozy {
  let points = 0
  for (const id of new Set(items.map((i) => i.id))) {
    const def = DEFS.get(id)
    if (def) points += cozyOf(def)
  }
  const level = COZY_LEVELS.filter((n) => points >= n).length
  return { points, level, max: COZY_LEVELS.length, next: COZY_LEVELS[level] ?? null }
}
