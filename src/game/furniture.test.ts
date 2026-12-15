import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { PNG } from 'pngjs'
import { describe, expect, it } from 'vitest'
import type { PlacedItem } from '@shared/room'
import {
  BASEBOARD,
  CATEGORIES,
  COZY_LEVELS,
  FLOOR,
  FURNITURE,
  MAX_PLACED,
  ROOM_H,
  ROOM_W,
  SURFACES,
  cozyLevel,
  drawOrder,
  flipItem,
  furnitureById,
  moveItem,
  normalizeLayout,
  removeItem,
  settle,
  starterLayout,
  supportOf,
  visitedLayout
} from './furniture'

const at = (id: string, x: number, y: number): PlacedItem => settle([], { id, x, y })
const bottom = (it: PlacedItem): number => it.y + furnitureById(it.id)!.h

describe('catalogue', () => {
  const png = (path: string): PNG => PNG.sync.read(readFileSync(resolve(import.meta.dirname, '../../assets', path)))

  it('chaque meuble a son image, à la bonne taille, et une catégorie connue', () => {
    for (const f of FURNITURE) {
      const img = png(`furniture/${f.id}.png`)
      expect([img.width, img.height], f.id).toEqual([f.w, f.h])
      expect(CATEGORIES.some((c) => c.id === f.category), f.id).toBe(true)
    }
    expect(new Set(FURNITURE.map((f) => f.id)).size).toBe(FURNITURE.length)
  })

  it('les vitres sont transparentes (on y dessine le ciel)', () => {
    for (const f of FURNITURE)
      for (const p of f.panes ?? []) {
        const img = png(`furniture/${f.id}.png`)
        const inside = ((p.y + (p.h >> 2)) * img.width + p.x + (p.w >> 2)) * 4
        expect(img.data[inside + 3], f.id).toBe(0)
      }
  })

  it('papiers peints et sols couvrent toute la pièce', () => {
    for (const s of SURFACES) {
      const img = png(`room/${s.id}.png`)
      expect([img.width, img.height], s.id).toEqual([ROOM_W, s.type === 'wall' ? FLOOR : ROOM_H - FLOOR])
    }
  })

  it('tout reste dans la pièce, même posé n’importe où', () => {
    for (const f of FURNITURE)
      for (const [x, y] of [[-500, -500], [500, 500]] as const) {
        const it = at(f.id, x, y)
        expect(it.x, f.id).toBeGreaterThanOrEqual(0)
        expect(it.x + f.w, f.id).toBeLessThanOrEqual(ROOM_W)
        if (f.kind === 'wall') expect(bottom(it), f.id).toBeLessThanOrEqual(FLOOR - BASEBOARD)
        else expect(bottom(it), f.id).toBeLessThanOrEqual(ROOM_H)
        if (f.kind !== 'wall') expect(bottom(it), f.id).toBeGreaterThan(FLOOR)
      }
  })
})

describe('placement', () => {
  const desk = at('desk', 40, 60)
  const top = desk.y + furnitureById('desk')!.surface!.y

  it('un petit objet se pose sur le meuble qui est dessous, sinon au sol', () => {
    const duck = settle([desk], { id: 'duck', x: 55, y: top - 20 })
    expect(bottom(duck)).toBe(top)
    expect(supportOf([desk, duck], 1)).toBe(0)
    expect(supportOf([desk, duck], 0)).toBe(-1)
    const alone = settle([desk], { id: 'duck', x: 140, y: 20 })
    expect(bottom(alone)).toBeGreaterThan(FLOOR)
  })

  it('déplacer ou retourner un meuble emmène ce qui est dessus', () => {
    const items = [desk, settle([desk], { id: 'mug', x: 42, y: top - 10 })]
    const moved = moveItem(items, 0, desk.x + 20, desk.y + 5)
    expect([moved[1]!.x - items[1]!.x, moved[1]!.y - items[1]!.y]).toEqual([20, 5])
    expect(supportOf(moved, 1)).toBe(0)
    const flipped = flipItem(items, 0)
    expect(flipped[0]!.flip).toBe(true)
    expect(supportOf(flipped, 1)).toBe(0)
    // Deux fois = retour au point de départ.
    expect(flipItem(flipped, 0)[1]).toEqual(items[1])
  })

  it('ranger un meuble fait tomber ce qui était dessus', () => {
    const rest = removeItem([desk, settle([desk], { id: 'mug', x: 60, y: top - 10 })], 0)
    expect(rest).toHaveLength(1)
    expect(bottom(rest[0]!)).toBeGreaterThan(FLOOR)
  })

  it('ordre de dessin : tapis, mur, puis du fond vers l’avant, petits objets après leur support', () => {
    const items = [at('plant', 10, 90), desk, settle([desk], { id: 'mug', x: 60, y: top - 10 }), at('wall-clock', 5, 5), at('rug-round', 50, 80)]
    expect(drawOrder(items).map((o) => items[o.index]!.id)).toEqual(['rug-round', 'wall-clock', 'desk', 'mug', 'plant'])
  })
})

describe('normalizeLayout', () => {
  const owned = { furniture: { 'window-wood': 1, plant: 2 }, surfaces: ['wall-teal', 'floor-oak'] }

  it('ne garde que ce qui est possédé, en bon nombre, et des surfaces possédées', () => {
    const l = normalizeLayout(
      {
        wall: 'wall-stars',
        floor: 'wall-teal',
        items: [
          { id: 'plant', x: 1, y: 60 },
          { id: 'plant', x: 30, y: 60 },
          { id: 'plant', x: 60, y: 60 },
          { id: 'arcade', x: 0, y: 0 },
          { id: 'window-wood', x: 'a', y: 0 },
          null
        ]
      },
      owned
    )
    expect(l.items.map((i) => i.id)).toEqual(['plant', 'plant'])
    expect([l.wall, l.floor]).toEqual(['wall-teal', 'floor-oak'])
  })

  it('est stable (réappliquée, elle ne change plus rien) et accepte la pièce de départ', () => {
    const once = visitedLayout(starterLayout())
    expect(once).toEqual(starterLayout())
    expect(visitedLayout(once)).toEqual(once)
  })

  it('plan d’un ami : objets inconnus, champs en trop et listes géantes sont écartés', () => {
    const flood = Array.from({ length: 5000 }, (_, i) => ({ id: FURNITURE[i % FURNITURE.length]!.id, x: 1e9, y: -1e9, html: '<img>' }))
    const l = visitedLayout({ wall: '../../x', floor: 3, items: [{ id: 'hacked', x: 0, y: 0 }, ...flood] })
    expect(l.items.length).toBeLessThanOrEqual(MAX_PLACED)
    expect(l.items.every((i) => furnitureById(i.id) && i.x <= ROOM_W && !('html' in i))).toBe(true)
    expect(l.wall).toBe('wall-teal')
    expect(visitedLayout('nope')).toEqual(starterLayout())
  })
})

describe('confort', () => {
  it('les doubles ne comptent pas ; le maximum est atteignable', () => {
    const plant = at('plant', 0, 60)
    expect(cozyLevel([plant, plant]).points).toBe(cozyLevel([plant]).points)
    const all = cozyLevel(FURNITURE.map((f) => ({ id: f.id, x: 0, y: 0 })))
    expect(all).toMatchObject({ level: COZY_LEVELS.length, max: COZY_LEVELS.length, next: null })
    expect(cozyLevel(starterLayout().items)).toMatchObject({ level: 0, next: COZY_LEVELS[0] })
  })
})
