// Rendu de la pièce dans un petit canvas 160×96 (agrandi sans lissage par le CSS) : papier peint,
// ciel derrière les vitres, meubles triés par profondeur, objets animés, lumière du soir.
import { type Daylight, type Weather, daylight, mix } from '@game/daylight'
import { FLOOR, type FurnitureDef, ROOM_H, ROOM_W, drawOrder, furnitureById } from '@game/furniture'
import type { PlacedItem, RoomLayout } from '@shared/room'

const urlsOf = (files: Record<string, unknown>): Map<string, string> =>
  new Map(Object.entries(files).map(([path, url]) => [path.split('/').pop()!.replace('.png', ''), url as string]))

/**
 * id → image (meubles, papiers peints, sols). Les meubles sont embarqués en data-URL (`?inline`) :
 * en prod la page est en file://, et Chromium interdirait de lire leurs pixels (clic précis).
 */
export const ROOM_ART = urlsOf({
  ...import.meta.glob('@assets/furniture/*.png', { query: '?inline', import: 'default', eager: true }),
  ...import.meta.glob('@assets/room/*.png', { import: 'default', eager: true })
})

const images = new Map<string, HTMLImageElement>()
/** Image chargée (null tant qu'elle ne l'est pas : elle apparaîtra à l'image suivante). */
export function imageOf(url: string): HTMLImageElement | null {
  const img = load(url)
  return img.complete && img.naturalWidth > 0 ? img : null
}
function load(url: string): HTMLImageElement {
  let img = images.get(url)
  if (!img) {
    img = new Image()
    img.src = url
    images.set(url, img)
  }
  return img
}

type Ctx = CanvasRenderingContext2D

export interface RoomScene {
  layout: RoomLayout
  light: Daylight
  weather: Weather
  /** Temps qui passe (s), pour les animations. */
  t: number
  /** Heure décimale affichée par l'horloge. */
  hour: number
  /** On code en ce moment : l'écran de l'ordinateur affiche du code. */
  coding: boolean
  /** Les pets, dessinés à leur profondeur (ligne des pieds). */
  actors: ReadonlyArray<{ depth: number; draw(ctx: Ctx): void }>
  /** Objet sélectionné dans l'éditeur. */
  selected?: number | null
}

function hash(a: number, b: number): number {
  let h = Math.imul(a + 11, 374761393) ^ Math.imul(b + 7, 668265263)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return (h ^ (h >>> 16)) >>> 0
}

const px = (ctx: Ctx, x: number, y: number, color: string, w = 1, h = 1): void => {
  ctx.fillStyle = color
  ctx.fillRect(Math.round(x), Math.round(y), w, h)
}

/** Disque en pixels pleins. */
function disc(ctx: Ctx, cx: number, cy: number, r: number): void {
  for (let y = -Math.floor(r); y <= r; y++) {
    const half = Math.round(Math.sqrt(r * r - y * y))
    ctx.fillRect(Math.round(cx) - half, Math.round(cy) + y, half * 2 + 1, 1)
  }
}

/** Disque dont le bord se défait en damier : un dégradé de lumière, façon pixel art. */
function glow(ctx: Ctx, cx: number, cy: number, r: number): void {
  const [x0, y0] = [Math.round(cx), Math.round(cy)]
  for (let y = -Math.ceil(r); y <= r; y++) {
    const core = (r - 4) * (r - 4) - y * y
    const half = core > 0 ? Math.floor(Math.sqrt(core)) : -1
    if (half >= 0) ctx.fillRect(x0 - half, y0 + y, half * 2 + 1, 1)
    for (let x = half + 1; x * x + y * y <= r * r; x++) {
      if ((x0 + x + y0 + y) & 1) ctx.fillRect(x0 + x, y0 + y, 1, 1)
      if (x > 0 && (x0 - x + y0 + y) & 1) ctx.fillRect(x0 - x, y0 + y, 1, 1)
    }
  }
}

/** Une lampe simple ne s'allume que le soir ; un objet "vivant" (feu, écran, néon…) reste allumé. */
export const isLit = (def: FurnitureDef, item: PlacedItem, dark: number): boolean =>
  !item.off && def.light !== undefined && (dark > 0.25 || def.live !== undefined || def.id === 'neon-sign')

/** Peut-on l'allumer ou l'éteindre d'un clic ? */
export const isSwitch = (def: FurnitureDef): boolean => def.light !== undefined || def.live === 'music'

// ─── Ciel ────────────────────────────────────────────────────────────────────────────────────
export function drawSky(ctx: Ctx, x: number, y: number, w: number, h: number, s: Pick<RoomScene, 'light' | 'weather' | 't'>): void {
  const { light, weather, t } = s
  const grey = weather === 'clear' ? 0 : weather === 'cloudy' ? 0.35 : 0.5
  const veil = mix('#7d8ea0', '#141a30', light.dark)
  const color = (c: string): string => mix(c, veil, grey)
  const bands = [color(light.top), color(light.mid), color(light.low)]
  bands.forEach((c, i) => {
    const y0 = y + Math.round((h * i) / 3)
    px(ctx, x, y0, c, w, Math.ceil(h / 3) + 1)
    // Tramage entre deux bandes.
    if (i > 0) for (let k = 0; k < w; k += 2) px(ctx, x + k, y0 - 1, c)
  })
  // Étoiles : elles apparaissent avec la nuit et scintillent.
  if (light.dark > 0.4 && weather === 'clear') {
    for (let i = 0; i < (w * h) / 45; i++) {
      if ((hash(i, Math.floor(t * 1.5)) & 15) === 0) continue
      ctx.globalAlpha = Math.min(1, (light.dark - 0.4) * 1.8)
      px(ctx, x + (hash(i, 1) % w), y + (hash(i, 2) % Math.round(h * 0.7)), i % 4 ? '#cfd8ff' : '#fff8e8')
    }
    ctx.globalAlpha = 1
  }
  // Soleil ou lune : un arc d'un bord à l'autre de la fenêtre.
  if (grey < 0.5) {
    const cx = x + 3 + light.progress * (w - 6)
    const cy = y + h * 0.75 - Math.sin(light.progress * Math.PI) * h * 0.55
    const big = h > 24 ? 4 : 3
    if (light.body === 'sun') {
      ctx.fillStyle = mix('#ffe27a', '#ff9a5c', light.phase === 'day' ? 0 : 1)
      disc(ctx, cx, cy, big)
      ctx.fillStyle = '#fff6d0'
      disc(ctx, cx, cy, big - 2)
    } else {
      ctx.fillStyle = '#ffe9a8'
      disc(ctx, cx, cy, big)
      ctx.fillStyle = bands[0]!
      disc(ctx, cx + 2, cy - 1, big - 1)
    }
  }
  // Nuages qui dérivent.
  const clouds = weather === 'clear' ? 1 : 4
  for (let i = 0; i < clouds; i++) {
    const span = w + 24
    const cx = x - 12 + ((hash(i, 5) % span) + t * (0.6 + (i % 3) * 0.3)) % span
    const cy = y + 3 + (hash(i, 6) % Math.max(4, Math.round(h * 0.45)))
    const c = mix(weather === 'clear' ? '#ffffff' : '#c3ced6', '#2a3358', light.dark)
    px(ctx, cx, cy, c, 10, 2)
    px(ctx, cx + 2, cy - 1, c, 5, 1)
  }
  // Toits au loin, avec quelques fenêtres éclairées la nuit.
  const roof = mix('#5f7f95', '#0b1028', light.dark)
  for (let k = 0, i = 0; k < w; i++) {
    const bw = 4 + (hash(i, 8) % 5)
    const bh = 2 + (hash(i, 9) % Math.max(3, Math.round(h / 6)))
    px(ctx, x + k, y + h - bh, roof, Math.min(bw, w - k), bh)
    if (light.dark > 0.5 && i % 2 === 0 && bh > 3) px(ctx, x + k + 1, y + h - bh + 1, '#ffd98a')
    k += bw
  }
  // Pluie, neige.
  if (weather === 'rain')
    for (let i = 0; i < w / 2; i++) px(ctx, x + (hash(i, 3) % w), y + ((hash(i, 4) + t * 45) % h), '#b4d4ee', 1, 2)
  if (weather === 'snow')
    for (let i = 0; i < w / 2; i++)
      px(ctx, x + (((hash(i, 3) % w) + Math.sin(t + i) * 1.5 + w) % w), y + ((hash(i, 4) + t * (5 + (i % 3) * 2)) % h), '#ffffff')
}

/** Le ciel derrière un cadre de fenêtre : limité à ses vitres. */
function drawPanes(ctx: Ctx, item: PlacedItem, def: FurnitureDef, s: RoomScene): void {
  const panes = def.panes!
  ctx.save()
  ctx.beginPath()
  for (const p of panes) {
    if (def.id !== 'window-round') ctx.rect(item.x + p.x, item.y + p.y, p.w, p.h)
    // Hublot : un disque fait de lignes entières (un arc serait lissé).
    else
      for (let y = 0; y < p.h; y++) {
        const half = Math.round(Math.sqrt((p.h / 2) ** 2 - (y + 0.5 - p.h / 2) ** 2))
        ctx.rect(item.x + p.x + p.w / 2 - half, item.y + p.y + y, half * 2, 1)
      }
  }
  ctx.clip()
  const x0 = Math.min(...panes.map((p) => p.x))
  const y0 = Math.min(...panes.map((p) => p.y))
  const x1 = Math.max(...panes.map((p) => p.x + p.w))
  const y1 = Math.max(...panes.map((p) => p.y + p.h))
  drawSky(ctx, item.x + x0, item.y + y0, x1 - x0, y1 - y0, s)
  ctx.restore()
}

/** Rayon de soleil au sol sous chaque fenêtre : il glisse au fil de la journée. */
function drawSunbeams(ctx: Ctx, s: RoomScene): void {
  const strength = (1 - s.light.dark * 2) * (s.weather === 'clear' ? 0.2 : 0.06)
  if (strength <= 0 || s.light.body !== 'sun') return
  ctx.fillStyle = s.light.phase === 'day' ? '#fff3c4' : '#ffc08a'
  ctx.globalAlpha = strength
  for (const item of s.layout.items) {
    const def = furnitureById(item.id)
    if (!def?.panes) continue
    const slant = (0.5 - s.light.progress) * 2.6
    for (let y = 3; y < 26; y++)
      for (const p of def.panes.filter((q) => q.y === def.panes![0]!.y))
        ctx.fillRect(Math.round(item.x + p.x + slant * (y + 6)), FLOOR + y, p.w, 1)
  }
  ctx.globalAlpha = 1
}

// ─── Objets animés ───────────────────────────────────────────────────────────────────────────
function drawLive(ctx: Ctx, item: PlacedItem, def: FurnitureDef, s: RoomScene): void {
  const phase = Math.floor(s.t * 6)
  // Pixel de l'objet (x, y) → pièce, en tenant compte du retournement.
  const dot = (x: number, y: number, c: string, w = 1, h = 1): void =>
    px(ctx, item.flip ? item.x + def.w - x - w : item.x + x, item.y + y, c, w, h)
  if (def.live === 'clock') {
    const hand = (turn: number, length: number, c: string): void => {
      const a = turn * Math.PI * 2 - Math.PI / 2
      for (let r = 0; r <= length; r += 0.5) px(ctx, item.x + 7 + Math.cos(a) * r, item.y + 7 + Math.sin(a) * r, c)
    }
    hand((s.hour % 12) / 12, 2.6, '#10201c')
    hand(s.hour % 1, 4, '#e2583e')
    return
  }
  if (item.off) {
    if (def.live === 'fairy') for (let i = 0; i < 9; i++) dot(3 + i * 6, 4 + (i % 2) * 2, '#4b5a55', 2, 2)
    return
  }
  switch (def.live) {
    case 'fire':
      for (let i = 0; i < 8; i++) {
        const top = 4 + (hash(i, phase) % 5) + (i > 1 && i < 6 ? 4 : 0)
        for (let j = 0; j < top; j++) dot(15 + i * 2, 33 - j, j < top * 0.45 ? '#ffd23f' : j < top * 0.75 ? '#ff9a3c' : '#e2583e', 2)
      }
      for (let i = 0; i < 3; i++) dot(17 + (hash(i, Math.floor(phase / 9)) % 12), 24 - ((phase + i * 3) % 9), '#ffd98a')
      break
    case 'aquarium':
      for (const [i, c, d] of [[0, '#ff9a3c', '#e2583e'], [1, '#ffd23f', '#c8901c']] as const) {
        const swim = s.t * (4 + i * 2) + i * 17
        const back = Math.floor(swim / 26) % 2 === 1
        const x = 5 + (back ? 26 - (swim % 26) : swim % 26)
        const y = 7 + i * 5 + Math.round(Math.sin(s.t * 1.3 + i))
        dot(x, y, c, 3, 2)
        dot(back ? x + 3 : x - 1, y, d, 1, 2)
      }
      for (let i = 0; i < 3; i++) dot(25 + (i % 2), 15 - ((phase + i * 4) % 12), '#d4f6ff')
      break
    case 'screen':
      if (s.coding) {
        const colors = ['#ff8fb1', '#5fb4ff', '#7cc35a', '#ff9a3c']
        for (let row = 0; row < 4; row++) {
          const n = row + Math.floor(s.t * 1.5)
          dot(4 + (hash(n, 1) % 4), 4 + row * 2, colors[n % 4]!, 3 + (hash(n, 2) % 7))
        }
      } else {
        // Écran de veille : un petit carré qui rebondit.
        const bounce = (v: number, max: number): number => Math.abs((v % (max * 2)) - max)
        dot(4 + bounce(s.t * 3, 12), 4 + bounce(s.t * 2, 5), '#7fe8ff', 2, 2)
      }
      break
    case 'music':
      for (let i = 0; i < 2; i++) {
        const life = (s.t * 0.7 + i * 0.5) % 1
        ctx.globalAlpha = 1 - life
        const x = 3 + i * 8 + Math.sin(life * 8 + i) * 2
        const y = -2 - life * 14
        dot(x, y, '#ffe9a8', 2, 2)
        dot(x + 1, y - 3, '#ffe9a8', 1, 3)
        ctx.globalAlpha = 1
      }
      break
    case 'arcade': {
      for (let row = 0; row < 2; row++)
        for (let i = 0; i < 4; i++) dot(5 + i * 4 + (Math.floor(phase / 4) % 2), 11 + row * 3, row ? '#7cc35a' : '#ff6fd0', 2)
      const ship = 5 + Math.abs((Math.floor(s.t * 5) % 24) - 12)
      dot(ship, 20, '#7fe8ff', 3)
      dot(ship + 1, 19 - (phase % 6), '#ffd23f')
      break
    }
    case 'rack':
      for (let row = 0; row < 6; row++)
        for (let i = 0; i < 2; i++) dot(4 + i * 3, 6 + row * 6, hash(row * 2 + i, Math.floor(phase / 2)) % 3 ? '#6fe0a0' : '#1f5a40', 2)
      break
    case 'lava':
      for (let i = 0; i < 3; i++) dot(3 + (i % 2), 5 + Math.round((Math.sin(s.t * 0.8 + i * 2.1) + 1) * 2.5), '#ff8fd8', 2, 2)
      break
    case 'candle':
      dot(3, 2 - (phase % 2), '#ffd23f', 1, 2 + (phase % 2))
      break
    case 'fairy': {
      const bulbs = ['#ffd23f', '#ff6f9f', '#6fd3ff', '#8fe07a']
      for (let i = 0; i < 9; i++) {
        const x = 3 + i * 6
        const y = 3 + Math.round(3 * Math.abs(Math.sin((x / 55) * Math.PI * 2)))
        dot(x, y, (Math.floor(s.t * 2) + i) % 4 === 0 ? '#fff8e8' : bulbs[i % 4]!, 2, 2)
      }
      break
    }
  }
}

// ─── Nuit et lumières ────────────────────────────────────────────────────────────────────────
let shade: HTMLCanvasElement | null = null

function drawNight(ctx: Ctx, s: RoomScene): void {
  const gloom = Math.max(s.light.dark, s.weather === 'clear' ? 0 : 0.14)
  if (gloom <= 0.02) return
  shade ??= Object.assign(document.createElement('canvas'), { width: ROOM_W, height: ROOM_H })
  const dark = shade.getContext('2d')!
  dark.globalCompositeOperation = 'source-over'
  dark.globalAlpha = 1
  dark.clearRect(0, 0, ROOM_W, ROOM_H)
  dark.globalAlpha = 0.64 * gloom
  dark.fillStyle = '#0a0f30'
  dark.fillRect(0, 0, ROOM_W, ROOM_H)
  // Les lampes percent l'obscurité, par paliers nets (pas de dégradé lissé).
  dark.globalCompositeOperation = 'destination-out'
  dark.fillStyle = '#000'
  const lamps = s.layout.items.flatMap((item) => {
    const def = furnitureById(item.id)
    if (!def?.light || !isLit(def, item, s.light.dark)) return []
    const { x, y, r, color } = def.light
    return [{ x: item.x + (item.flip ? def.w - 1 - x : x), y: item.y + y, r, color }]
  })
  for (const l of lamps)
    for (const [k, a] of [[1, 0.3], [0.72, 0.35], [0.45, 0.45]] as const) {
      dark.globalAlpha = a
      glow(dark, l.x, l.y, l.r * k)
    }
  for (const item of s.layout.items) {
    const def = furnitureById(item.id)
    dark.globalAlpha = 0.7
    for (const p of def?.panes ?? []) dark.fillRect(item.x + p.x, item.y + p.y, p.w, p.h)
  }
  ctx.drawImage(shade, 0, 0)
  // Halo coloré par-dessus.
  ctx.globalCompositeOperation = 'lighter'
  for (const l of lamps) {
    ctx.fillStyle = l.color
    ctx.globalAlpha = 0.1 * gloom
    glow(ctx, l.x, l.y, l.r * 0.9)
    glow(ctx, l.x, l.y, l.r * 0.5)
  }
  ctx.globalCompositeOperation = 'source-over'
  ctx.globalAlpha = 1
}

// ─── Scène complète ──────────────────────────────────────────────────────────────────────────
function drawItem(ctx: Ctx, item: PlacedItem, s: RoomScene): void {
  const def = furnitureById(item.id)
  if (!def) return
  if (def.panes) drawPanes(ctx, item, def, s)
  const url = ROOM_ART.get(item.id)
  const img = url ? imageOf(url) : null
  if (img) {
    if (item.flip) {
      ctx.save()
      ctx.translate(item.x + def.w, item.y)
      ctx.scale(-1, 1)
      ctx.drawImage(img, 0, 0)
      ctx.restore()
    } else ctx.drawImage(img, item.x, item.y)
  }
  if (def.live) drawLive(ctx, item, def, s)
}

/** Vignette du catalogue : l'objet seul, en plein jour. Dessinée dès que l'image est prête. */
export function drawThumbnail(ctx: Ctx, def: FurnitureDef): void {
  const img = load(ROOM_ART.get(def.id) ?? '')
  const paint = (): void => {
    ctx.clearRect(0, 0, def.w, def.h)
    const item = { id: def.id, x: 0, y: 0 }
    const noon = new Date(2026, 5, 21, 12)
    drawItem(ctx, item, {
      layout: { wall: '', floor: '', items: [item] },
      light: daylight(12, noon),
      weather: 'clear',
      t: 1,
      hour: 10.15,
      coding: true,
      actors: []
    })
  }
  if (img.complete) paint()
  else img.addEventListener('load', paint, { once: true })
}

export function drawRoom(ctx: Ctx, s: RoomScene): void {
  ctx.imageSmoothingEnabled = false
  for (const [id, y] of [[s.layout.wall, 0], [s.layout.floor, FLOOR]] as const) {
    const url = ROOM_ART.get(id)
    const img = url ? imageOf(url) : null
    if (img) ctx.drawImage(img, 0, y)
    else px(ctx, 0, y, '#1f3b3f', ROOM_W, ROOM_H)
  }
  // Ombre du mur sur le sol.
  ctx.globalAlpha = 0.18
  px(ctx, 0, FLOOR, '#0a1715', ROOM_W, 2)
  ctx.globalAlpha = 1

  const order = drawOrder(s.layout.items)
  let beams = false
  const actors = [...s.actors].sort((a, b) => a.depth - b.depth)
  for (const { index, depth } of order) {
    // Les rayons de soleil passent sur le sol, les tapis et le mur, mais sous les meubles posés.
    if (!beams && depth >= 0) {
      drawSunbeams(ctx, s)
      beams = true
    }
    while (actors[0] && depth > actors[0].depth) actors.shift()!.draw(ctx)
    drawItem(ctx, s.layout.items[index]!, s)
  }
  if (!beams) drawSunbeams(ctx, s)
  for (const a of actors) a.draw(ctx)
  drawNight(ctx, s)

  const item = s.selected == null ? undefined : s.layout.items[s.selected]
  const def = item && furnitureById(item.id)
  if (item && def) {
    // Cadre en pointillés qui défilent autour de l'objet choisi.
    const shift = Math.floor(s.t * 6)
    const [w, h] = [def.w + 2, def.h + 2]
    for (let i = 0; i < 2 * (w + h); i++) {
      if ((i + shift) % 4 > 1) continue
      const [x, y] = i < w ? [i, 0] : i < w + h ? [w - 1, i - w] : i < 2 * w + h ? [2 * w + h - 1 - i, h - 1] : [0, 2 * (w + h) - 1 - i]
      px(ctx, item.x - 1 + x, item.y - 1 + y, '#ffd23f')
    }
  }
}

// ─── Clic sur un objet ───────────────────────────────────────────────────────────────────────
const masks = new Map<string, Uint8ClampedArray | null>()

/** L'objet a-t-il un pixel ici ? (une vitre compte comme pleine) */
function solidAt(def: FurnitureDef, x: number, y: number): boolean {
  if (def.panes?.some((p) => x >= p.x && x < p.x + p.w && y >= p.y && y < p.y + p.h)) return true
  if (!masks.has(def.id)) {
    const img = imageOf(ROOM_ART.get(def.id) ?? '')
    if (!img) return true
    const c = Object.assign(document.createElement('canvas'), { width: def.w, height: def.h })
    const ctx = c.getContext('2d')!
    ctx.drawImage(img, 0, 0)
    try {
      masks.set(def.id, ctx.getImageData(0, 0, def.w, def.h).data)
    } catch {
      masks.set(def.id, null) // pixels illisibles : on se contente du rectangle
    }
  }
  const data = masks.get(def.id)
  return !data || data[(y * def.w + x) * 4 + 3]! > 0
}

/** Index de l'objet visible au point (x, y) de la pièce, ou -1. */
export function itemAt(layout: RoomLayout, x: number, y: number): number {
  for (const { index } of drawOrder(layout.items).reverse()) {
    const item = layout.items[index]!
    const def = furnitureById(item.id)
    if (!def) continue
    const lx = Math.floor(item.flip ? item.x + def.w - x : x - item.x)
    const ly = Math.floor(y - item.y)
    // Les petits objets et les guirlandes sont difficiles à viser : leur rectangle suffit.
    if (lx < 0 || ly < 0 || lx >= def.w || ly >= def.h) continue
    if (def.kind === 'small' || def.live === 'fairy' || solidAt(def, lx, ly)) return index
  }
  return -1
}
