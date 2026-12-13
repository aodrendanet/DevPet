// Génère les décors pixel art des fenêtres (npm run gen:ui) :
//  - assets/ui/room.png   : la chambre du pet (onglet Pet), 104×64 ;
//  - assets/ui/closet.png : la cabine d'essayage (boutique), 72×56 ;
//  - assets/ui/chest-closed.png, chest-open.png : le coffre (onglet Chests), 24×24 ;
//  - assets/ui/rays-<rareté>.png : rayons de lumière de l'ouverture, 4 images de 48×48.
// Ils sont affichés à l'échelle 4, comme le pet posé dessus : les pixels font tous la même taille.
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { PNG } from 'pngjs'

type RGB = readonly [number, number, number]
const hex = (h: string): RGB => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]

const C = {
  ink: hex('#10201c'),
  wall: hex('#24464b'),
  wallStripe: hex('#2a5157'),
  wallDot: hex('#30595e'),
  wallShade: hex('#1d3a3f'),
  board: hex('#5e3d24'),
  boardLight: hex('#7a5032'),
  floor: hex('#8a5a36'),
  floorLight: hex('#9c6a40'),
  floorSeam: hex('#6b4426'),
  wood: hex('#c79a62'),
  woodDark: hex('#8f6a3e'),
  sky1: hex('#18234a'),
  sky2: hex('#20305e'),
  sky3: hex('#2b3f78'),
  star: hex('#fff8e8'),
  moon: hex('#ffe9a8'),
  screen: hex('#132529'),
  green: hex('#7cc35a'),
  greenDark: hex('#3f7f3a'),
  leaf: hex('#5ea94a'),
  orange: hex('#ff9a3c'),
  pink: hex('#ff8fb1'),
  blue: hex('#5fb4ff'),
  yellow: hex('#ffd23f'),
  rug1: hex('#a63a2c'),
  rug2: hex('#d8573e'),
  rug3: hex('#f0905e'),
  pot: hex('#c8643a'),
  potDark: hex('#94452a'),
  curtain1: hex('#8e2a2a'),
  curtain2: hex('#b83a34'),
  curtain3: hex('#d9533f'),
  gold: hex('#ffd23f'),
  goldDark: hex('#c8901c'),
  closetWall: hex('#2b3f46'),
  closetStripe: hex('#31484f'),
  stone: hex('#e4d6b8'),
  stoneLight: hex('#f6ecd4'),
  stoneDark: hex('#a8987a')
}

class Canvas {
  readonly png: PNG
  constructor(
    readonly w: number,
    readonly h: number
  ) {
    this.png = new PNG({ width: w, height: h })
  }
  px(x: number, y: number, c: RGB): void {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return
    const i = (y * this.w + x) * 4
    this.png.data[i] = c[0]
    this.png.data[i + 1] = c[1]
    this.png.data[i + 2] = c[2]
    this.png.data[i + 3] = 255
  }
  rect(x: number, y: number, w: number, h: number, c: RGB): void {
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) this.px(xx, yy, c)
  }
  /** Ellipse pleine (centre, rayons), avec une couleur par "anneau" de l'extérieur vers le centre. */
  ellipse(cx: number, cy: number, rx: number, ry: number, rings: RGB[]): void {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        const d = ((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2
        if (d > 1) continue
        const ring = Math.min(rings.length - 1, Math.floor((1 - Math.sqrt(d)) * rings.length * 1.6))
        this.px(x, y, rings[ring]!)
      }
    }
  }
  /** Pixel avec transparence (les autres méthodes dessinent opaque). */
  pxa(x: number, y: number, c: RGB, a: number): void {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return
    const i = (y * this.w + x) * 4
    this.png.data[i] = c[0]
    this.png.data[i + 1] = c[1]
    this.png.data[i + 2] = c[2]
    this.png.data[i + 3] = a
  }
  save(file: string): void {
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, PNG.sync.write(this.png))
  }
}

/** Parquet : lames de 4 px de haut, joints décalés d'une rangée à l'autre. */
function floor(c: Canvas, top: number): void {
  c.rect(0, top, c.w, c.h - top, C.floor)
  for (let y = top, row = 0; y < c.h; y += 4, row++) {
    c.rect(0, y, c.w, 1, C.floorLight)
    if (y + 3 < c.h) c.rect(0, y + 3, c.w, 1, C.floorSeam)
    for (let x = (row % 2) * 13 + 5; x < c.w; x += 26) c.rect(x, y, 1, 3, C.floorSeam)
  }
}

function room(): Canvas {
  const W = 104
  const H = 64
  const FLOOR = 46
  const c = new Canvas(W, H)
  // Mur : papier peint à rayures fines et petits losanges.
  c.rect(0, 0, W, FLOOR, C.wall)
  for (let x = 2; x < W; x += 8) c.rect(x, 0, 1, FLOOR, C.wallStripe)
  for (let y = 5; y < FLOOR - 4; y += 8)
    for (let x = 6; x < W; x += 8) {
      c.px(x, y, C.wallDot)
      c.px(x - 1, y + 1, C.wallDot)
      c.px(x + 1, y + 1, C.wallDot)
      c.px(x, y + 2, C.wallDot)
    }
  c.rect(0, 0, W, 2, C.wallShade)
  // Plinthe puis parquet.
  c.rect(0, FLOOR - 3, W, 3, C.board)
  c.rect(0, FLOOR - 3, W, 1, C.boardLight)
  floor(c, FLOOR)

  // Fenêtre : nuit étoilée et lune, cadre en bois, rebord.
  const wx = 8
  const wy = 7
  const ww = 30
  const wh = 26
  c.rect(wx - 1, wy - 1, ww + 2, wh + 2, C.ink)
  c.rect(wx, wy, ww, wh, C.wood)
  c.rect(wx + 2, wy + 2, ww - 4, wh - 4, C.sky1)
  c.rect(wx + 2, wy + 2 + 8, ww - 4, 6, C.sky2)
  c.rect(wx + 2, wy + 2 + 14, ww - 4, wh - 4 - 14, C.sky3)
  // Tramage entre les bandes du ciel.
  for (let x = wx + 2; x < wx + ww - 2; x += 2) {
    c.px(x, wy + 9, C.sky2)
    c.px(x + 1, wy + 15, C.sky3)
  }
  for (const [sx, sy] of [
    [wx + 5, wy + 5],
    [wx + 11, wy + 9],
    [wx + 6, wy + 17],
    [wx + 21, wy + 19],
    [wx + 15, wy + 4],
    [wx + 24, wy + 12]
  ] as const)
    c.px(sx, sy, C.star)
  c.px(wx + 11, wy + 8, C.sky3)
  c.px(wx + 11, wy + 10, C.sky3)
  // Lune.
  c.rect(wx + 20, wy + 4, 4, 5, C.moon)
  c.rect(wx + 19, wy + 5, 1, 3, C.moon)
  c.rect(wx + 22, wy + 4, 2, 3, C.sky1)
  // Croisillon et rebord.
  c.rect(wx + ww / 2 - 1, wy, 2, wh, C.wood)
  c.rect(wx, wy + wh / 2 - 1, ww, 2, C.wood)
  c.rect(wx - 3, wy + wh, ww + 6, 2, C.wood)
  c.rect(wx - 3, wy + wh + 2, ww + 6, 1, C.woodDark)
  c.rect(wx - 3, wy + wh + 3, ww + 6, 1, C.wallShade)
  // Petit cactus sur le rebord.
  const kx = wx + ww - 6
  const ky = wy + wh
  c.rect(kx, ky - 3, 4, 3, C.pot)
  c.rect(kx, ky - 1, 4, 1, C.potDark)
  c.rect(kx + 1, ky - 8, 2, 5, C.green)
  c.rect(kx + 1, ky - 8, 1, 5, C.greenDark)
  c.rect(kx + 3, ky - 6, 1, 2, C.green)
  c.px(kx + 2, ky - 9, C.pink)

  // Affiche "code" au mur : écran sombre et lignes colorées.
  const px = 64
  const py = 9
  c.rect(px - 1, py - 1, 26, 20, C.ink)
  c.rect(px, py, 24, 18, C.woodDark)
  c.rect(px + 1, py + 1, 22, 16, C.screen)
  const lines: Array<[number, number, RGB]> = [
    [0, 6, C.pink],
    [2, 9, C.blue],
    [2, 5, C.green],
    [4, 8, C.orange],
    [2, 4, C.blue],
    [0, 3, C.pink]
  ]
  lines.forEach(([indent, len, col], i) => {
    c.rect(px + 3 + indent, py + 3 + i * 2, len, 1, col)
    if (i === 3) c.rect(px + 3 + indent + len + 1, py + 3 + i * 2, 3, 1, C.yellow)
  })
  c.rect(px + 3, py + 15, 1, 1, C.star) // curseur

  // Plante verte dans un pot, au sol à gauche.
  const gx = 4
  const gy = FLOOR + 6
  c.rect(gx + 1, gy - 6, 8, 6, C.pot)
  c.rect(gx, gy - 7, 10, 2, C.pot)
  c.rect(gx + 1, gy - 1, 8, 1, C.potDark)
  c.rect(gx, gy - 7, 10, 1, C.potDark)
  // Tige puis feuilles accrochées de part et d'autre, de plus en plus petites vers le haut.
  c.rect(gx + 4, gy - 19, 2, 12, C.greenDark)
  for (const [dy, len, side] of [
    [-10, 5, -1],
    [-12, 5, 1],
    [-15, 4, -1],
    [-17, 4, 1],
    [-20, 3, -1]
  ] as const) {
    const x0 = side < 0 ? gx + 4 - len : gx + 6
    c.rect(x0, gy + dy, len, 2, C.leaf)
    c.rect(x0, gy + dy + 1, len, 1, C.greenDark)
    c.px(side < 0 ? x0 : x0 + len - 1, gy + dy - 1, C.leaf)
  }
  c.rect(gx + 4, gy - 21, 2, 2, C.leaf)

  // Lampe sur pied, à droite.
  const lx = 94
  c.rect(lx + 2, 22, 1, FLOOR + 6 - 22, C.ink)
  c.rect(lx - 1, FLOOR + 5, 7, 2, C.ink)
  c.rect(lx - 2, 15, 9, 7, C.yellow)
  c.rect(lx - 2, 21, 9, 1, C.goldDark)
  c.rect(lx - 1, 14, 7, 1, C.yellow)
  c.rect(lx - 2, 16, 1, 5, C.goldDark)

  // Tapis rond sous le pet.
  c.ellipse(52, 56, 25, 5.5, [C.rug1, C.rug2, C.rug3, C.rug2])
  return c
}

function closet(): Canvas {
  const W = 72
  const H = 56
  const FLOOR = 42
  const c = new Canvas(W, H)
  c.rect(0, 0, W, FLOOR, C.closetWall)
  for (let x = 3; x < W; x += 6) c.rect(x, 0, 1, FLOOR, C.closetStripe)
  c.rect(0, FLOOR - 2, W, 2, C.board)
  c.rect(0, FLOOR - 2, W, 1, C.boardLight)
  floor(c, FLOOR)
  // Rideaux de théâtre de chaque côté, plis verticaux.
  const folds = [C.curtain1, C.curtain2, C.curtain3, C.curtain2]
  for (const side of [0, 1]) {
    for (let i = 0; i < 12; i++) {
      const x = side === 0 ? i : W - 1 - i
      const len = FLOOR + 3 - Math.max(0, i - 7) * 3
      c.rect(x, 0, 1, len, folds[i % folds.length]!)
    }
  }
  // Lambrequin et galon doré.
  c.rect(0, 0, W, 5, C.curtain2)
  for (let x = 0; x < W; x += 4) c.rect(x, 5, 2, 1, C.curtain2)
  c.rect(0, 4, W, 1, C.gold)
  c.rect(0, 0, W, 1, C.curtain1)
  // Estrade ronde.
  c.ellipse(36, 51, 20, 3.5, [C.ink, C.ink])
  c.rect(16, 47, 40, 4, C.stoneDark)
  c.ellipse(36, 50, 20, 3.5, [C.stoneDark, C.stoneDark])
  c.ellipse(36, 47, 20, 3.5, [C.stoneDark, C.stone, C.stoneLight])
  return c
}

/** Coffre en bois cerclé d'or, fermé ou ouvert (lumière qui sort). Fond transparent. */
function chest(open: boolean): Canvas {
  const c = new Canvas(24, 24)
  const wood = hex('#a8703f')
  const woodLight = hex('#c88a52')
  const woodDark = hex('#6b4426')
  const inside = hex('#2a160c')
  const glow = hex('#fff1a8')
  const top = 11 // haut du corps
  // Corps.
  c.rect(1, top, 22, 12, C.ink)
  c.rect(2, top + 1, 20, 10, wood)
  c.rect(2, top + 1, 20, 1, woodLight)
  for (const y of [top + 4, top + 8]) c.rect(2, y, 20, 1, woodDark)
  c.rect(1, 23, 22, 1, C.ink)
  if (!open) {
    // Couvercle bombé.
    c.rect(2, 4, 20, 8, C.ink)
    c.rect(1, 6, 22, 6, C.ink)
    c.rect(3, 5, 18, 6, wood)
    c.rect(2, 7, 20, 4, wood)
    c.rect(3, 5, 18, 1, woodLight)
    c.rect(2, 11, 20, 1, woodDark)
  } else {
    // Couvercle basculé en arrière : on voit son revers, et l'intérieur qui brille.
    c.rect(2, 0, 20, 6, C.ink)
    c.rect(3, 1, 18, 4, woodDark)
    c.rect(3, 4, 18, 1, wood)
    c.rect(1, 6, 22, 6, C.ink)
    c.rect(2, 7, 20, 4, inside)
    c.rect(4, 8, 16, 3, glow)
    c.rect(6, 7, 12, 1, glow)
  }
  // Cerclages et serrure dorés.
  for (const x of [5, 17]) {
    c.rect(x, open ? 1 : 5, 2, open ? 4 : 6, C.goldDark)
    c.rect(x, top + 1, 2, 10, C.goldDark)
    c.rect(x, top + 1, 1, 10, C.gold)
  }
  if (!open) {
    c.rect(10, 9, 4, 5, C.ink)
    c.rect(11, 10, 2, 3, C.gold)
    c.px(11, 11, C.ink)
  } else {
    c.rect(10, top + 1, 4, 3, C.ink)
    c.rect(11, top + 1, 2, 2, C.gold)
  }
  // Transparence autour (le canvas démarre transparent ; on ne touche qu'aux pixels dessinés).
  return c
}

/** Rayons de lumière, opacité par paliers, dans la couleur d'une rareté. */
/**
 * Rayons de l'ouverture : 4 images de 48×48 côte à côte (bande de 192×48). Chaque image est
 * tournée d'un quart de période de plus : jouées en boucle, les rayons tournent "en pixel art",
 * sans faire pivoter l'image (ce qui la brouillerait). Couleurs pleines, assombries vers le bord.
 */
function rays(color: string): Canvas {
  const c = new Canvas(48 * 4, 48)
  const base = hex(color)
  const shade = (f: number): RGB => [Math.round(base[0] * f), Math.round(base[1] * f), Math.round(base[2] * f)]
  const tones = [base, shade(0.78), shade(0.56)]
  for (let f = 0; f < 4; f++)
    for (let y = 0; y < 48; y++)
      for (let x = 0; x < 48; x++) {
        const dx = x + 0.5 - 24
        const dy = y + 0.5 - 24
        const d = Math.hypot(dx, dy)
        // 16 secteurs, un sur deux allumé : période d'1/8 de tour, parcourue en 4 images.
        const a = (Math.atan2(dy, dx) / (Math.PI * 2) + 1 + f / 32) % 1
        const ray = Math.floor(a * 16) % 2 === 0
        if (d < 6) c.pxa(f * 48 + x, y, base, 255)
        else if (ray && d < 24) c.pxa(f * 48 + x, y, tones[d < 11 ? 0 : d < 17 ? 1 : 2]!, 255)
      }
  return c
}

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'assets', 'ui')
room().save(join(root, 'room.png'))
closet().save(join(root, 'closet.png'))
chest(false).save(join(root, 'chest-closed.png'))
chest(true).save(join(root, 'chest-open.png'))
const RARITY_COLORS = { common: '#c9d6cf', rare: '#5fb4ff', epic: '#c08cff', legendary: '#ffd23f' }
for (const [rarity, color] of Object.entries(RARITY_COLORS)) rays(color).save(join(root, `rays-${rarity}.png`))
console.log('UI art written to', root)
