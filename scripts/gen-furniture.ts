// Dessine les images de la pièce : meubles, papiers peints, sols (npm run gen:furniture).
//  - assets/furniture/<id>.png : un meuble, à la taille donnée par game/furniture.ts ;
//  - assets/room/<id>.png : papier peint (160×62) ou sol (160×34).
// Le contour d'encre est ajouté automatiquement autour de chaque meuble : le dessin laisse donc
// 1 pixel vide sur les bords. Les vitres restent transparentes (le ciel est dessiné par le code).
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { PNG } from 'pngjs'
import { FLOOR, FURNITURE, ROOM_H, ROOM_W, SURFACES } from '../src/game/furniture'
import { SPECIES } from '../src/game/garden'

const INK = '#10201c'
const rgb = (h: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number]

class Art {
  readonly png: PNG
  constructor(
    readonly w: number,
    readonly h: number
  ) {
    this.png = new PNG({ width: w, height: h })
  }
  px(x: number, y: number, c: string): this {
    if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.png.data.set([...rgb(c), 255], (y * this.w + x) * 4)
    return this
  }
  opaque(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < this.w && y < this.h && this.png.data[(y * this.w + x) * 4 + 3]! > 0
  }
  /** Rectangle plein. */
  r(x: number, y: number, w: number, h: number, c: string): this {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) this.px(i, j, c)
    return this
  }
  /** Rectangle avec liseré clair en haut et ombre en bas. */
  box(x: number, y: number, w: number, h: number, c: string, light: string, dark: string): this {
    return this.r(x, y, w, h, c).r(x, y, w, 1, light).r(x, y + h - 1, w, 1, dark)
  }
  /** Ellipse pleine. */
  e(cx: number, cy: number, rx: number, ry: number, c: string): this {
    for (let j = Math.floor(cy - ry); j <= cy + ry; j++)
      for (let i = Math.floor(cx - rx); i <= cx + rx; i++)
        if (((i + 0.5 - cx) / rx) ** 2 + ((j + 0.5 - cy) / ry) ** 2 <= 1) this.px(i, j, c)
    return this
  }
  clear(x: number, y: number, w: number, h: number): this {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) this.png.data.fill(0, (j * this.w + i) * 4, (j * this.w + i) * 4 + 4)
    return this
  }
  outline(): this {
    const edge: Array<[number, number]> = []
    for (let y = 0; y < this.h; y++)
      for (let x = 0; x < this.w; x++)
        if (!this.opaque(x, y) && (this.opaque(x - 1, y) || this.opaque(x + 1, y) || this.opaque(x, y - 1) || this.opaque(x, y + 1)))
          edge.push([x, y])
    for (const [x, y] of edge) this.px(x, y, INK)
    return this
  }
  save(file: string): void {
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, PNG.sync.write(this.png))
  }
}

// Teintes communes.
const W = { base: '#a8703f', light: '#c98f58', dark: '#7d4f2b', deep: '#5e3d24' } // bois
const P = { base: '#c8643a', light: '#e08352', dark: '#94452a' } // terre cuite
const G = { base: '#5ea94a', light: '#86cc62', dark: '#3f7f3a' } // feuilles
const S = { base: '#5d6f78', light: '#8699a2', dark: '#3d4c55' } // métal

const pot = (a: Art, x: number, y: number, w: number, h: number): Art =>
  a.r(x + 1, y + 2, w - 2, h - 2, P.base).r(x + 1, y + h - 1, w - 2, 1, P.dark).box(x, y, w, 2, P.light, P.light, P.base).r(x + 2, y + 3, 1, h - 5, P.light)

/** Cadre de fenêtre : bois plein, vitres percées ensuite par `panes`. */
const frame = (a: Art, w: number, h: number): Art =>
  a.r(3, 1, w - 6, h - 5, W.base).r(3, 1, w - 6, 1, W.light).r(3, 1, 1, h - 5, W.light).r(1, h - 4, w - 2, 2, W.light).r(1, h - 2, w - 2, 1, W.dark)

const DRAW: Record<string, (a: Art, w: number, h: number) => void> = {
  'window-wood': (a, w, h) => void frame(a, w, h),
  'window-round': (a) => {
    a.e(14, 14, 13, 13, W.base).e(14, 13.5, 12, 12, W.light).e(14, 14, 11.5, 11.5, W.base)
    for (const [x, y] of [[13, 2], [13, 25], [2, 13], [25, 13]] as const) a.r(x, y, 2, 1, '#ffd23f')
  },
  'window-bay': (a, w, h) => {
    frame(a, w, h)
    a.r(1, 1, w - 2, 2, W.dark).r(1, 1, w - 2, 1, W.base)
  },
  'poster-code': (a) => {
    a.r(1, 1, 24, 18, W.dark).r(2, 2, 22, 16, '#132529')
    const lines: Array<[number, number, string]> = [[0, 6, '#ff8fb1'], [2, 9, '#5fb4ff'], [2, 5, '#7cc35a'], [4, 8, '#ff9a3c'], [2, 4, '#5fb4ff'], [0, 3, '#ff8fb1']]
    lines.forEach(([x, len, c], i) => a.r(4 + x, 4 + i * 2, len, 1, c))
    a.r(17, 10, 3, 1, '#ffd23f').r(8, 14, 1, 1, '#fff8e8')
  },
  'poster-beetle': (a) => {
    a.r(1, 1, 18, 21, '#c8901c').r(1, 1, 18, 1, '#ffd23f').r(2, 2, 16, 19, '#8a6414').r(3, 3, 14, 17, '#f0e0bc')
    a.r(7, 5, 1, 3, INK).r(12, 5, 1, 3, INK).r(6, 4, 1, 1, '#e2583e').r(13, 4, 1, 1, '#e2583e')
    a.e(10, 12.5, 5, 5, '#ff9a3c').e(10, 11, 5, 3.6, '#e2583e').r(9, 8, 2, 4, '#9c2f2a').r(8, 13, 1, 1, INK).r(11, 13, 1, 1, INK)
    a.r(6, 18, 8, 1, '#b39b6e')
  },
  corkboard: (a) => {
    a.r(1, 1, 25, 17, W.dark).r(2, 2, 23, 15, '#c79a62')
    for (let i = 0; i < 26; i++) a.px(3 + ((i * 7) % 21), 3 + ((i * 5) % 13), '#b0834e')
    a.r(4, 4, 6, 6, '#ffe27a').r(5, 6, 4, 1, '#c8901c').r(5, 8, 3, 1, '#c8901c').r(12, 3, 5, 7, '#fff8e8').r(13, 5, 3, 1, '#5fb4ff').r(13, 7, 2, 1, '#5fb4ff')
    a.r(18, 8, 6, 6, '#ff8fb1').r(19, 10, 4, 1, '#b8446a').r(6, 12, 8, 4, '#a6ecff').r(7, 13, 5, 1, '#2f6fbf')
    for (const [x, y] of [[7, 4], [14, 3], [21, 8], [10, 12]] as const) a.px(x, y, '#e2583e')
  },
  bunting: (a, w) => {
    const colors = ['#e2583e', '#ffd23f', '#5fb4ff', '#7cc35a', '#ff8fb1', '#b07cff']
    for (let i = 0; i < 6; i++) {
      const x = 2 + i * 7 + (i > 2 ? 1 : 0)
      const y = 2 + [0, 1, 2, 2, 1, 0][i]!
      for (let j = 0; j < 4; j++) a.r(x + j, y + j, 7 - j * 2, 1, colors[i]!)
      a.px(x + 1, y, '#fff8e8')
    }
    for (let x = 1; x < w - 1; x++) a.px(x, 1 + Math.round(2 * Math.sin((x / w) * Math.PI)), '#f0e0bc')
  },
  'wall-clock': (a) => void a.e(7.5, 7.5, 6.5, 6.5, W.base).e(7.5, 7.5, 5.2, 5.2, '#fff8e8').r(7, 3, 1, 1, '#5d6f69').r(7, 11, 1, 1, '#5d6f69').r(3, 7, 1, 1, '#5d6f69').r(11, 7, 1, 1, '#5d6f69'),
  'wall-shelf': (a, w) => void a.r(1, 1, w - 2, 2, W.light).r(1, 2, w - 2, 1, W.base).r(5, 3, 2, 2, W.dark).r(w - 7, 3, 2, 2, W.dark),
  landscape: (a, w, h) => {
    a.r(1, 1, w - 2, h - 2, '#c8901c').r(1, 1, w - 2, 1, '#ffd23f').r(2, 2, w - 4, h - 4, '#8a6414').r(3, 3, w - 6, h - 6, '#ffc9a0').r(3, 3, w - 6, 4, '#ff9f7a')
    a.e(22, 8, 2.6, 2.6, '#fff1a8')
    for (let i = 0; i < 9; i++) a.r(11 - i, 7 + i, 1 + i * 2, 1, '#6a5a8f').r(19 - Math.max(0, i - 2), 9 + i, 1 + Math.max(0, i - 2) * 2, i < 8 ? 1 : 0, '#8676ad')
    a.r(10, 8, 3, 1, '#fff8e8').r(11, 7, 1, 1, '#fff8e8').r(3, 15, w - 6, 4, G.dark).r(3, 15, w - 6, 1, G.base)
    for (const x of [5, 8, 24, 27]) a.r(x, 13, 1, 4, '#2c5a35').r(x - 1, 15, 3, 1, '#2c5a35')
  },
  'floor-lamp': (a, _w, h) => {
    a.r(6, 10, 1, h - 13, S.dark).r(3, h - 3, 7, 2, S.base).r(3, h - 3, 7, 1, S.light)
    a.r(3, 1, 7, 2, '#ffe07a').r(2, 3, 9, 4, '#ffd23f').r(1, 7, 11, 3, '#ffd23f').r(1, 9, 11, 1, '#c8901c').r(2, 3, 1, 6, '#fff1a8')
  },
  'fairy-lights': (a, w) => {
    for (let x = 1; x < w - 1; x++) a.px(x, 2 + Math.round(3 * Math.abs(Math.sin((x / (w - 1)) * Math.PI * 2))), '#2c4a3f')
  },
  'neon-sign': (a, w, h) => {
    a.r(1, 1, w - 2, h - 2, '#241a38').r(1, 1, w - 2, 1, '#3a2b58')
    const on = '#ff6fd0'
    for (let i = 0; i < 4; i++) a.r(8 - i, 5 + i, 2, 1, on).r(8 - i, 11 - i, 2, 1, on).r(22 + i, 5 + i, 2, 1, on).r(22 + i, 11 - i, 2, 1, on)
    for (let i = 0; i < 7; i++) a.r(17 - Math.floor(i / 2), 5 + i, 2, 1, '#7fe8ff')
  },
  'desk-lamp': (a) => void a.r(2, 11, 7, 2, '#2f6fbf').r(2, 11, 7, 1, '#5fb4ff').r(4, 7, 1, 4, S.light).r(3, 4, 1, 3, S.light).r(4, 3, 3, 1, S.light).r(5, 1, 5, 2, '#5fb4ff').r(5, 3, 6, 2, '#2f6fbf').r(6, 5, 4, 1, '#fff1a8'),
  'lava-lamp': (a) => void a.r(3, 1, 3, 2, S.light).r(2, 3, 5, 3, '#6d43b8').r(1, 6, 7, 5, '#6d43b8').r(2, 11, 5, 1, '#6d43b8').r(2, 12, 5, 2, S.light).r(1, 14, 7, 2, S.base).r(2, 5, 1, 5, '#8f67da'),
  candle: (a) => void a.r(2, 4, 3, 5, '#fff1d8').r(2, 4, 1, 5, '#ffffff').r(3, 3, 1, 1, INK).r(1, 8, 5, 2, '#c8901c').r(1, 8, 5, 1, '#ffd23f'),
  fireplace: (a, w, h) => {
    a.r(1, 1, w - 2, 4, W.base).r(1, 1, w - 2, 1, W.light).r(1, 4, w - 2, 1, W.dark)
    a.r(3, 5, w - 6, h - 6, '#9c4a3c')
    for (let y = 6; y < h - 2; y += 4) {
      a.r(3, y + 3, w - 6, 1, '#6f3028')
      for (let x = 3 + ((y / 4) % 2 < 1 ? 5 : 1); x < w - 3; x += 8) a.r(x, y, 1, 3, '#6f3028')
    }
    a.e(w / 2, 22, 13, 9, '#6f3028').r(10, 21, 26, h - 23, '#6f3028').e(w / 2, 22, 11, 7, '#1c1210').r(12, 21, 22, h - 23, '#1c1210')
    a.r(15, h - 6, 16, 3, W.deep).r(17, h - 7, 12, 2, W.dark).r(1, h - 3, w - 2, 2, '#7d8a8c').r(1, h - 3, w - 2, 1, '#a9b5b5')
  },
  basket: (a, w, h) => {
    a.e(w / 2, 6, 17, 5, '#8f6a3e').e(w / 2, 6, 15, 4, '#d8573e').e(w / 2, 5.5, 12, 2.6, '#f0805e')
    a.r(3, 7, w - 6, 4, '#c79a62').r(5, 11, w - 10, 2, '#a87c48')
    for (let x = 4; x < w - 4; x += 4) a.r(x, 7, 2, 2, '#a87c48').r(x + 2, 9, 2, 2, '#a87c48')
    void h
  },
  bed: (a, w, h) => {
    a.r(w - 6, 1, 5, h - 3, W.base).r(w - 6, 1, 5, 1, W.light).r(w - 6, 1, 1, h - 3, W.light).r(1, 9, 4, h - 11, W.base).r(1, 9, 4, 1, W.light)
    a.r(5, 12, w - 11, 10, '#fff8e8').r(w - 20, 8, 13, 6, '#ffffff').r(w - 20, 13, 13, 1, '#c9d6cf')
    a.r(5, 13, w - 26, 9, '#3f78b8').r(5, 13, w - 26, 2, '#5fb4ff').r(w - 24, 13, 3, 9, '#a6ecff')
    for (let x = 9; x < w - 26; x += 7) a.r(x, 17 + (x % 2), 2, 2, '#ffd23f')
    a.r(4, 22, w - 9, 3, W.base).r(4, 24, w - 9, 1, W.dark).r(2, 25, 3, 2, W.deep).r(w - 5, 25, 3, 2, W.deep)
    void h
  },
  tent: (a, w, h) => {
    for (let y = 1; y < h - 1; y++) {
      const half = 2 + Math.round((y / (h - 2)) * (w / 2 - 3))
      a.r(w / 2 - half, y, half * 2, 1, '#f0a03c').r(w / 2 - half, y, Math.ceil(half * 0.45), 1, '#ffbf5e')
      const open = Math.round(((y - 8) / (h - 10)) * 17)
      if (open > 0) a.r(w / 2 - open, y, open * 2, 1, '#4a2c1c').r(w / 2 - open - 2, y, 2, 1, '#c8702a').r(w / 2 + open, y, 2, 1, '#c8702a')
    }
    a.r(w / 2 - 1, 1, 2, 4, W.dark).r(14, h - 4, w - 28, 3, '#5fb4ff').r(14, h - 4, w - 28, 1, '#a6ecff')
  },
  'coffee-table': (a, w, h) => void a.r(1, 1, w - 2, 4, W.base).r(1, 1, w - 2, 2, W.light).r(1, 4, w - 2, 1, W.dark).r(4, 5, 3, h - 6, W.dark).r(w - 7, 5, 3, h - 6, W.dark),
  desk: (a, w, h) => {
    a.r(1, 1, w - 2, 4, W.base).r(1, 1, w - 2, 2, W.light).r(1, 4, w - 2, 1, W.dark).r(3, 5, 3, h - 6, W.dark)
    a.r(w - 19, 5, 16, h - 6, W.base).r(w - 19, 5, 1, h - 6, W.light).r(w - 4, 5, 1, h - 6, W.dark)
    for (const y of [7, 12, 17]) a.r(w - 17, y, 12, 4, W.light).r(w - 17, y + 3, 12, 1, W.dark).r(w - 12, y + 1, 2, 1, '#ffd23f')
  },
  bookshelf: (a, w, h) => {
    a.r(1, 1, w - 2, h - 2, W.base).r(1, 1, w - 2, 1, W.light).r(1, 1, 1, h - 2, W.light)
    const cols = ['#e2583e', '#5fb4ff', '#ffd23f', '#7cc35a', '#b07cff', '#fff8e8', '#ff9a3c', '#2f6fbf']
    for (let s = 0; s < 4; s++) {
      const y = 3 + s * 10
      a.r(3, y, w - 6, 8, W.deep)
      let x = 4
      for (let i = 0; x < w - 5; i++) {
        const k = (s * 5 + i * 3) % 8
        const bw = 2 + ((s + i) % 2)
        if ((s === 1 && i === 5) || (s === 3 && i === 2)) {
          x += 4
          continue
        }
        const bh = 5 + ((s * 3 + i * 2) % 3)
        if (x + bw <= w - 4) a.r(x, y + 8 - bh, bw, bh, cols[k]!).r(x, y + 8 - bh + 1, bw, 1, '#fff1d8')
        x += bw
      }
    }
    a.r(2, h - 3, w - 4, 2, W.dark)
  },
  dresser: (a, w, h) => {
    a.r(1, 1, w - 2, h - 4, '#5c8f8a').r(1, 1, w - 2, 2, '#86b8b0').r(1, h - 4, w - 2, 1, '#3d6662').r(3, h - 3, 3, 2, W.deep).r(w - 6, h - 3, 3, 2, W.deep)
    for (const y of [4, 10, 16]) a.r(3, y, w - 6, 5, '#6fa39d').r(3, y + 4, w - 6, 1, '#3d6662').r(9, y + 2, 2, 1, '#ffd23f').r(w - 11, y + 2, 2, 1, '#ffd23f')
  },
  armchair: (a, w, h) => {
    a.r(6, 1, w - 12, 18, '#b8446a').r(6, 1, w - 12, 2, '#e07a9a').r(8, 5, w - 16, 10, '#cf5b80')
    a.r(1, 11, 7, 13, '#b8446a').r(1, 11, 7, 2, '#e07a9a').r(w - 8, 11, 7, 13, '#b8446a').r(w - 8, 11, 7, 2, '#e07a9a')
    a.r(8, 16, w - 16, 5, '#e07a9a').r(8, 21, w - 16, 3, '#8f2f50').r(1, 23, 7, 1, '#8f2f50').r(w - 8, 23, 7, 1, '#8f2f50').r(3, h - 5, 3, 4, W.deep).r(w - 6, h - 5, 3, 4, W.deep)
  },
  'bean-bag': (a) => void a.e(14, 12, 13, 6.5, '#6d43b8').e(13, 8, 9, 7, '#6d43b8').e(11, 7, 6, 4.5, '#8f67da').e(16, 13, 8, 3, '#593399').r(12, 1, 3, 1, '#593399'),
  'trophy-case': (a, w, h) => {
    a.r(1, 1, w - 2, h - 2, W.dark).r(1, 1, w - 2, 2, W.base).r(3, 4, w - 6, h - 13, '#2d4a52')
    for (const y of [15, 27]) a.r(3, y, w - 6, 1, '#a6ecff')
    const cup = (x: number, y: number, c: string, d: string): void => void a.r(x, y, 5, 3, c).r(x + 1, y + 3, 3, 1, c).r(x + 2, y + 4, 1, 2, d).r(x + 1, y + 6, 3, 1, d).r(x - 1, y, 1, 2, d).r(x + 5, y, 1, 2, d).r(x + 1, y, 1, 2, '#fff8e8')
    cup(6, 8, '#ffd23f', '#c8901c')
    cup(18, 8, '#c9d6cf', '#8699a2')
    cup(12, 20, '#ffd23f', '#c8901c')
    a.r(5, 22, 4, 5, '#5fb4ff').r(6, 23, 2, 2, '#fff8e8').r(21, 22, 4, 5, '#e2583e').r(22, 23, 2, 2, '#fff8e8')
    for (let i = 0; i < 9; i++) a.px(w - 6 - i, 5 + i, '#4d7480').px(w - 5 - i, 5 + i, '#4d7480')
    a.r(3, h - 9, w - 6, 6, W.base).r(3, h - 4, w - 6, 1, W.deep).r(w / 2 - 1, h - 7, 2, 1, '#ffd23f')
  },
  computer: (a) => void a.r(1, 1, 20, 12, S.dark).r(1, 1, 20, 1, S.light).r(3, 3, 16, 8, '#0f2226').r(9, 13, 4, 2, S.base).r(5, 15, 12, 2, S.light).r(5, 16, 12, 1, S.base),
  radio: (a) => {
    a.r(11, 1, 1, 3, S.light).r(1, 4, 15, 8, '#e2583e').r(1, 4, 15, 1, '#ff8a6e').r(1, 11, 15, 1, '#9c2f2a').e(5, 8, 2.6, 2.6, '#3a1f1c').r(4, 7, 1, 1, '#8a5a50')
    a.r(9, 6, 6, 2, '#ffe9a8').r(12, 6, 1, 2, '#e2583e').r(9, 9, 2, 1, '#fff8e8').r(13, 9, 2, 1, '#fff8e8')
  },
  'server-rack': (a, w, h) => {
    a.r(1, 1, w - 2, h - 3, S.dark).r(1, 1, w - 2, 1, S.light).r(3, h - 2, 3, 1, INK).r(w - 6, h - 2, 3, 1, INK)
    for (let y = 4; y < h - 7; y += 6) a.r(3, y, w - 6, 5, '#22303a').r(3, y, w - 6, 1, S.base).r(11, y + 2, 7, 1, S.base).r(11, y + 4, 7, 1, '#18232b')
  },
  aquarium: (a, w, h) => {
    a.r(1, 1, w - 2, 2, S.light).r(1, 3, w - 2, 17, '#2f7fb8').r(1, 3, w - 2, 3, '#5fb4e0').r(1, 18, w - 2, 2, '#e4c98a')
    a.r(1, 20, w - 2, 2, S.base).r(2, 22, w - 4, h - 24, W.base).r(2, 22, w - 4, 1, W.light).r(w / 2, 22, 1, h - 24, W.dark).r(w / 2 - 4, 26, 2, 1, '#ffd23f').r(w / 2 + 3, 26, 2, 1, '#ffd23f').r(3, h - 2, 3, 1, W.deep).r(w - 6, h - 2, 3, 1, W.deep)
    a.r(5, 11, 1, 7, G.base).r(7, 9, 1, 9, G.light).r(9, 13, 1, 5, G.base).r(30, 12, 1, 6, G.base).r(32, 10, 1, 8, G.light).e(24, 18, 4, 2.4, '#7d8a8c')
  },
  arcade: (a, w, h) => {
    a.r(1, 1, w - 2, h - 2, '#3b2a6b').r(1, 1, 2, h - 2, '#5a43a0').r(2, 2, w - 4, 6, '#ff6fd0').r(3, 3, w - 6, 4, '#ffd23f')
    for (const [x, c] of [[5, '#e2583e'], [9, '#2f6fbf'], [13, '#e2583e'], [17, '#2f6fbf']] as const) a.r(x, 4, 2, 2, c)
    a.r(3, 9, w - 6, 13, '#150f28').r(1, 23, w - 2, 6, '#6d43b8').r(1, 23, w - 2, 1, '#8f67da').r(5, 24, 1, 3, S.light).r(4, 23, 3, 2, '#e2583e').r(12, 25, 2, 2, '#ffd23f').r(16, 25, 2, 2, '#7cc35a')
    a.r(7, 32, 10, 8, '#2a1d4f').r(9, 34, 1, 4, '#ffd23f').r(14, 34, 1, 4, '#ffd23f').r(1, h - 3, w - 2, 2, '#241a38')
  },
  plant: (a, _w, h) => {
    a.r(8, 8, 2, 13, G.dark)
    for (const [x, y, l, d] of [[2, 14, 6, 0], [10, 12, 6, 1], [3, 8, 5, 0], [10, 6, 5, 1], [6, 2, 3, 0]] as const)
      a.r(x, y, l, 3, G.base).r(x, y, l, 1, G.light).r(x, y + 2, l, 1, G.dark).px(d ? x + l : x - 1, y + 1, G.base)
    pot(a, 4, h - 9, 10, 8)
  },
  cactus: (a, _w, h) => {
    a.r(6, 2, 5, h - 9, G.base).r(6, 2, 1, h - 9, G.light).r(10, 2, 1, h - 9, G.dark).r(2, 7, 2, 5, G.base).r(2, 11, 4, 2, G.base).r(12, 5, 2, 5, G.base).r(11, 9, 3, 2, G.dark)
    for (const [x, y] of [[8, 5], [8, 9], [8, 13], [3, 8], [13, 6]] as const) a.px(x, y, '#e8f4c8')
    a.r(7, 1, 3, 1, '#ff8fb1').px(8, 2, '#ffd23f')
    pot(a, 3, h - 8, 11, 7)
  },
  'lemon-tree': (a, w, h) => {
    a.r(13, 20, 3, 17, W.dark).r(13, 20, 1, 17, W.base)
    a.e(14, 12, 12.5, 10.5, G.dark).e(14, 11, 12, 9, G.base).e(10, 7, 5, 3.5, G.light).e(19, 11, 4, 2.6, G.light)
    for (const [x, y] of [[6, 11], [12, 15], [20, 16], [17, 6], [9, 4], [22, 9]] as const) a.r(x, y, 3, 2, '#ffd23f').px(x, y, '#fff1a8')
    pot(a, 7, h - 9, 14, 8)
    void w
  },
  succulent: (a) => {
    a.r(2, 3, 5, 2, G.base).r(1, 2, 1, 2, G.light).r(7, 2, 1, 2, G.light).r(4, 1, 1, 3, '#b7e08a').r(3, 2, 1, 2, G.light).r(5, 2, 1, 2, G.light)
    a.r(1, 5, 7, 1, '#fff8e8').r(2, 6, 5, 3, '#c9d6cf').r(2, 8, 5, 1, '#8699a2')
  },
  bonsai: (a) => {
    a.r(8, 8, 2, 5, W.dark).r(9, 6, 4, 2, W.dark).e(6, 5, 5, 3, G.dark).e(6, 4.2, 4.6, 2.4, G.base).e(13, 5, 4.6, 2.8, G.dark).e(13, 4, 4, 2.2, G.base).r(4, 3, 3, 1, G.light).r(12, 3, 3, 1, G.light)
    a.r(2, 12, 15, 3, '#2f6fbf').r(2, 12, 15, 1, '#5fb4ff').r(4, 15, 2, 1, '#1d4a86').r(13, 15, 2, 1, '#1d4a86')
  },
  flowers: (a) => {
    a.r(5, 6, 1, 5, G.base).r(3, 7, 1, 3, G.dark).r(7, 6, 1, 4, G.dark)
    const flower = (x: number, y: number, c: string): void => void a.r(x, y + 1, 3, 1, c).r(x + 1, y, 1, 3, c).px(x + 1, y + 1, '#ffd23f')
    flower(4, 1, '#ff8fb1')
    flower(1, 4, '#fff8e8')
    flower(7, 3, '#b07cff')
    a.r(3, 10, 5, 1, '#a6ecff').r(2, 11, 7, 4, '#5fb4ff').r(3, 15, 5, 1, '#2f6fbf').r(3, 11, 1, 3, '#d4f6ff')
  },
  'rug-round': (a, w, h) => void a.e(w / 2, h / 2, 27, 6.7, '#a63a2c').e(w / 2, h / 2, 22, 5.3, '#d8573e').e(w / 2, h / 2, 15, 3.6, '#f0905e').e(w / 2, h / 2, 8, 2, '#d8573e'),
  'rug-stripes': (a, w, h) => {
    const cols = ['#2f6fbf', '#fff1d8', '#5fb4ff', '#fff1d8']
    for (let y = 1; y < h - 1; y++) for (let x = 4 - Math.floor(y / 4); x < w - 5 + Math.floor(y / 4); x++) a.px(x, y, cols[Math.floor((x + w) / 5) % 4]!)
    a.r(3, h - 2, w - 6, 1, '#1d4a86')
  },
  'rug-leaf': (a, w, h) => {
    for (let x = 1; x < w - 1; x++) {
      const t = x / w
      const half = (h / 2 - 1) * Math.sin(Math.PI * Math.pow(t, 0.8))
      for (let y = Math.ceil(h / 2 - half); y < h / 2 + half; y++) a.px(x, y, Math.abs(x - Math.abs(y - h / 2) * 1.6) % 8 < 1 ? G.dark : G.base)
    }
    a.r(2, Math.floor(h / 2), w - 6, 1, G.light)
  },
  'rug-galaxy': (a, w, h) => {
    a.e(w / 2, h / 2, 31, 8.2, '#2a1d4f').e(w / 2, h / 2, 26, 6.6, '#3b2a6b').e(w / 2 + 3, h / 2, 17, 4, '#6d43b8').e(w / 2 + 2, h / 2, 8, 2, '#ff8fd8')
    for (let i = 0; i < 26; i++) {
      const x = 5 + ((i * 23) % (w - 10))
      const y = 2 + ((i * 7) % (h - 4))
      if (a.opaque(x, y)) a.px(x, y, i % 3 ? '#fff8e8' : '#ffd23f')
    }
  },
  mug: (a) => void a.r(1, 1, 5, 6, '#fff8e8').r(1, 1, 5, 1, '#6b4426').r(6, 2, 2, 1, '#c9d6cf').r(7, 3, 1, 1, '#c9d6cf').r(6, 4, 2, 1, '#c9d6cf').r(2, 3, 2, 2, '#e2583e').r(1, 6, 5, 1, '#c9d6cf'),
  books: (a) => void a.r(1, 6, 13, 3, '#2f6fbf').r(2, 7, 12, 1, '#fff1d8').r(2, 3, 11, 3, '#e2583e').r(2, 4, 10, 1, '#fff1d8').r(4, 1, 8, 2, '#7cc35a').r(5, 2, 7, 1, '#fff1d8'),
  duck: (a) => void a.r(2, 5, 8, 3, '#ffd23f').r(3, 8, 6, 1, '#c8901c').r(5, 1, 4, 4, '#ffd23f').r(1, 4, 2, 2, '#ffd23f').px(7, 2, INK).r(9, 3, 1, 1, '#ff9a3c').r(3, 5, 3, 1, '#ffe98a').r(5, 1, 2, 1, '#ffe98a'),
  globe: (a) => void a.e(6.5, 6, 5, 5, '#5fb4ff').r(3, 4, 3, 3, G.base).r(5, 3, 2, 2, G.base).r(8, 6, 3, 3, G.base).r(4, 2, 2, 1, '#a6ecff').r(6, 11, 1, 2, '#c8901c').r(3, 13, 7, 2, W.base).r(3, 13, 7, 1, W.light),
  teddy: (a) => void a.r(2, 1, 3, 3, W.base).r(9, 1, 3, 3, W.base).e(7, 5, 4.6, 3.8, W.light).e(7, 11, 4.5, 3.4, W.base).r(5, 10, 4, 3, '#e8c9a0').r(1, 9, 2, 3, W.base).r(11, 9, 2, 3, W.base).px(5, 4, INK).px(8, 4, INK).r(6, 6, 2, 1, INK).r(3, 13, 2, 1, W.dark).r(9, 13, 2, 1, W.dark).r(6, 8, 2, 1, '#e2583e')
}

// ─── Papiers peints et sols ──────────────────────────────────────────────────────────────────

/** Plinthe : deux teintes sur les 3 dernières lignes du mur. */
const skirting = (a: Art, c: string, light: string): void => void a.r(0, a.h - 3, a.w, 3, c).r(0, a.h - 3, a.w, 1, light)

/** Lames de parquet, joints décalés d'une rangée à l'autre. */
function planks(a: Art, base: string, light: string, seam: string): void {
  a.r(0, 0, a.w, a.h, base)
  for (let y = 0, row = 0; y < a.h; y += 5, row++) {
    a.r(0, y, a.w, 1, light).r(0, y + 4, a.w, 1, seam)
    for (let x = (row % 2) * 17 + 7; x < a.w; x += 34) a.r(x, y, 1, 4, seam)
  }
}

const SURFACE_DRAW: Record<string, (a: Art) => void> = {
  'wall-teal': (a) => {
    a.r(0, 0, a.w, a.h, '#2f5a60')
    for (let x = 3; x < a.w; x += 10) a.r(x, 0, 1, a.h, '#37666c')
    for (let y = 5; y < a.h - 6; y += 9) for (let x = 8; x < a.w; x += 10) for (const [dx, dy] of [[0, -1], [-1, 0], [1, 0], [0, 1]] as const) a.px(x + dx, y + dy, '#43767c')
    skirting(a, '#5e3d24', '#7a5032')
  },
  'wall-cream': (a) => {
    a.r(0, 0, a.w, a.h, '#ecdcb8')
    for (let x = 0; x < a.w; x += 12) a.r(x, 0, 5, a.h, '#dfc898').r(x + 8, 0, 1, a.h, '#f6ecd4')
    skirting(a, '#b08a58', '#cfa872')
  },
  'wall-rose': (a) => {
    a.r(0, 0, a.w, a.h, '#d98a9c')
    for (let y = 4, r = 0; y < a.h - 5; y += 8, r++) for (let x = 5 + (r % 2) * 6; x < a.w; x += 12) a.r(x, y, 2, 2, '#f5c0ca')
    skirting(a, '#fff1e6', '#ffffff')
  },
  'wall-brick': (a) => {
    a.r(0, 0, a.w, a.h, '#a4503f')
    for (let y = 0, r = 0; y < a.h; y += 5, r++) {
      for (let x = (r % 2) * 6; x < a.w; x += 12) {
        if ((x * 7 + r * 13) % 5 === 0) a.r(x + 1, y, 11, 4, '#b4604c')
        if ((x * 3 + r * 11) % 7 === 0) a.r(x + 1, y, 11, 4, '#924537')
        a.r(x, y, 1, 4, '#7a3a2f')
      }
      a.r(0, y + 4, a.w, 1, '#7a3a2f')
    }
    skirting(a, '#4b4038', '#63564c')
  },
  'wall-forest': (a) => {
    a.r(0, 0, a.w, a.h, '#39645a').r(0, 34, a.w, a.h - 34, '#315a50')
    for (let i = 0; i < 12; i++) {
      const x = i * 14 + 5
      const tall = 30 + ((i * 11) % 14)
      for (let j = 0; j < tall; j++) a.r(x - Math.floor((j % 11) / 2) - Math.floor(j / 11), a.h - 3 - tall + j, 2 * (Math.floor((j % 11) / 2) + Math.floor(j / 11)) + 1, 1, i % 2 ? '#2b5047' : '#264840')
    }
    for (let i = 0; i < 14; i++) a.px((i * 37) % a.w, 3 + ((i * 11) % 24), '#8fc7a0')
    skirting(a, '#4a3324', '#654834')
  },
  'wall-wood': (a) => {
    a.r(0, 0, a.w, a.h, '#9a6a3e')
    for (let y = 0, r = 0; y < a.h; y += 9, r++) {
      a.r(0, y, a.w, 2, '#b58250').r(0, y + 7, a.w, 2, '#6f4726')
      for (let i = 0; i < 6; i++) a.r(((i * 31 + r * 17) % 150) + 2, y + 4, 7, 1, '#865930')
      a.r((r * 53 + 20) % 150, y + 3, 3, 2, '#6f4726')
    }
    skirting(a, '#5a3a20', '#7a5032')
  },
  'wall-stars': (a) => {
    a.r(0, 0, a.w, a.h, '#2b2558').r(0, 26, a.w, a.h - 26, '#322b66')
    for (let i = 0; i < 46; i++) a.px((i * 47) % a.w, (i * 29) % (a.h - 4), i % 4 ? '#8d84cc' : '#ffe9a8')
    for (const [x, y] of [[18, 12], [70, 38], [112, 9], [146, 30], [44, 46]] as const) a.r(x - 1, y, 3, 1, '#ffd23f').r(x, y - 1, 1, 3, '#ffd23f')
    skirting(a, '#191438', '#453b80')
  },
  'wall-circuit': (a) => {
    a.r(0, 0, a.w, a.h, '#16433a')
    for (let i = 0; i < 16; i++) {
      const x = (i * 43) % a.w
      const y = 4 + ((i * 17) % (a.h - 14))
      const len = 12 + ((i * 7) % 16)
      a.r(x, y, len, 1, '#2f7a62').r(x + len, y, 1, 7, '#2f7a62').r(x - 1, y - 1, 3, 3, '#e0b34a').px(x, y, '#16433a').r(x + len - 1, y + 7, 3, 2, '#e0b34a')
    }
    for (const [x, y] of [[34, 16], [104, 34], [132, 8]] as const) {
      a.r(x, y, 11, 8, '#0c211d').r(x + 2, y + 2, 4, 1, '#4f8d7a')
      for (let k = 1; k < 11; k += 2) a.px(x + k, y - 1, '#c9d6cf').px(x + k, y + 8, '#c9d6cf')
    }
    skirting(a, '#0c211d', '#2f7a62')
  },
  'floor-oak': (a) => planks(a, '#a06a40', '#b47c4e', '#7d5030'),
  'floor-walnut': (a) => planks(a, '#5f3f30', '#704c3a', '#452c22'),
  'floor-tiles': (a) => {
    // Damier en légère perspective : les rangées s'agrandissent vers l'avant.
    const rows = [0, 4, 9, 15, 22, 30, 40]
    rows.slice(0, -1).forEach((y, r) => {
      const size = 12 + r * 2
      for (let i = -10; i < 12; i++) a.r(Math.round(a.w / 2 + i * size), y, size, rows[r + 1]! - y, (i + r) & 1 ? '#e8e2cf' : '#5d8a8c')
      a.r(0, y, a.w, 1, '#8aa6a0')
    })
  },
  'floor-carpet': (a) => {
    a.r(0, 0, a.w, a.h, '#7a5a8c')
    for (let y = 0; y < a.h; y += 2) for (let x = (y / 2) % 2 ? 1 : 3; x < a.w; x += 4) a.px(x, y, y % 4 ? '#6b4d7d' : '#8b6a9e')
    a.r(0, 0, a.w, 1, '#5b4069')
  },
  'floor-tatami': (a) => {
    a.r(0, 0, a.w, a.h, '#b9b36f')
    for (let y = 1; y < a.h; y += 2) a.r(0, y, a.w, 1, '#aaa45f')
    for (const y of [0, 11, 22, 33]) a.r(0, y, a.w, 1, '#4d5a35')
    for (let r = 0; r < 3; r++) for (let x = 20 + (r % 2) * 27; x < a.w; x += 54) a.r(x, r * 11, 1, 11, '#4d5a35')
  },
  'floor-grass': (a) => {
    a.r(0, 0, a.w, a.h, '#5a9a4a')
    for (let i = 0; i < 260; i++) {
      const x = (i * 61) % a.w
      const y = (i * 37) % a.h
      a.r(x, y, 1, 2, i % 3 ? '#4b863e' : '#74b85c')
      if (i % 37 === 0) a.r(x, y, 2, 1, '#fff8e8').px(x, y + 1, '#ffd23f')
    }
    a.r(0, 0, a.w, 1, '#3f7335')
  }
}

const assets = join(dirname(fileURLToPath(import.meta.url)), '..', 'assets')
for (const def of FURNITURE) {
  // Les plantes du jardin sont dessinées plus bas.
  if (def.grown) continue
  const art = new Art(def.w, def.h)
  const draw = DRAW[def.id]
  if (!draw) throw new Error(`No drawing for ${def.id}`)
  draw(art, def.w, def.h)
  if (def.id === 'window-round') {
    // Hublot : vitre ronde, percée pixel par pixel.
    for (let y = 0; y < 28; y++) for (let x = 0; x < 28; x++) if (Math.hypot(x + 0.5 - 14, y + 0.5 - 14) < 9.4) art.clear(x, y, 1, 1)
    art.r(13, 4, 2, 20, W.base).r(4, 13, 20, 2, W.base)
  } else for (const p of def.panes ?? []) art.clear(p.x, p.y, p.w, p.h)
  if (def.id !== 'fairy-lights') art.outline()
  art.save(join(assets, 'furniture', `${def.id}.png`))
}
for (const s of SURFACES) {
  const art = new Art(ROOM_W, s.type === 'wall' ? FLOOR : ROOM_H - FLOOR)
  const draw = SURFACE_DRAW[s.id]
  if (!draw) throw new Error(`No drawing for ${s.id}`)
  draw(art)
  art.save(join(assets, 'room', `${s.id}.png`))
}

// ─── Jardin : cinq étapes par espèce (assets/garden/<espèce>-<0..4>.png), la dernière sert de meuble.

interface PlantArt {
  /** Couleurs du pot (base, clair, foncé). */
  pot: [string, string, string]
  /** Tige et feuilles (clair, base). */
  leaf: [string, string]
  /** Couleur du bouton. */
  bud: string
  /** Hauteur de la tige à la floraison (pixels au-dessus du pot). */
  stem: number
  flower: (a: Art) => void
}

const PLANTS: Record<string, PlantArt> = {
  daisy: {
    pot: ['#c8643a', '#e08352', '#94452a'],
    leaf: [G.light, G.base],
    bud: '#fff8e8',
    stem: 8,
    flower: (a) => a.r(5, 3, 6, 6, '#fff8e8').r(7, 2, 2, 8, '#fff8e8').r(4, 5, 8, 2, '#fff8e8').r(5, 8, 6, 1, '#e0d8c0').r(6, 4, 4, 4, '#ffd23f').r(6, 7, 4, 1, '#e09a20')
  },
  tulip: {
    pot: ['#2f6fbf', '#5fb4ff', '#1f4a86'],
    leaf: [G.light, G.dark],
    bud: '#e2583e',
    stem: 8,
    flower: (a) => a.r(5, 2, 6, 7, '#e2583e').r(6, 2, 1, 1, '#e2583e').clear(6, 2, 1, 1).clear(9, 2, 1, 1).r(5, 3, 1, 5, '#ff8a6a').r(7, 2, 2, 6, '#ff6f4f').r(10, 3, 1, 6, '#9c2f2a').r(6, 9, 4, 1, '#9c2f2a')
  },
  glowcap: {
    pot: ['#5d6f78', '#8699a2', '#3d4c55'],
    leaf: ['#e8f6e0', '#a8c8b0'],
    bud: '#52e0c8',
    stem: 6,
    flower: (a) => {
      a.r(7, 8, 2, 8, '#e8f6e0').r(3, 12, 1, 4, '#c8e6d0').r(12, 11, 1, 5, '#c8e6d0')
      a.r(5, 4, 6, 1, '#a8fff0').r(4, 5, 8, 2, '#52e0c8').r(3, 7, 10, 2, '#2aa898').r(6, 5, 2, 2, '#e8fffa').r(10, 6, 1, 1, '#e8fffa')
      a.r(2, 10, 3, 1, '#52e0c8').r(1, 11, 5, 1, '#2aa898').r(11, 9, 3, 1, '#52e0c8').r(10, 10, 5, 1, '#2aa898')
    }
  },
  sunflower: {
    pot: ['#a8703f', '#c98f58', '#7d4f2b'],
    leaf: [G.light, G.dark],
    bud: '#ffb02e',
    stem: 10,
    flower: (a) => {
      a.e(8, 6, 5, 5, '#ffd23f')
      for (const [x, y] of [[8, 1], [7, 1], [3, 5], [3, 6], [12, 5], [12, 6], [4, 2], [11, 2], [4, 9], [11, 9]] as const) a.px(x, y, '#ffb02e')
      a.e(8, 6, 2.7, 2.7, '#6d4326').r(7, 5, 1, 1, '#a8703f').r(9, 6, 1, 1, '#a8703f')
    }
  },
  lavender: {
    pot: ['#f0e0bc', '#fff8e8', '#b39b6e'],
    leaf: ['#9cc08a', '#6a9468'],
    bud: '#8f67da',
    stem: 7,
    flower: (a) => {
      for (const [x, top, base] of [[4, 5, 15], [8, 2, 15], [12, 4, 15]] as const) {
        a.r(x, top + 6, 1, base - top - 5, '#6a9468')
        for (let i = 0; i < 6; i++) a.r(x - (i % 2), top + i, 2, 1, i % 2 ? '#b89af0' : '#8f67da')
        a.px(x, top - 1, '#d8c4ff')
      }
    }
  },
  moonlily: {
    pot: ['#3a4a86', '#6a80c8', '#232e5c'],
    leaf: ['#6ab8a0', '#3a7f78'],
    bud: '#c8d8ff',
    stem: 8,
    flower: (a) => {
      a.r(7, 5, 2, 5, '#e8f0ff').r(2, 3, 2, 2, '#c8d8ff').r(3, 5, 3, 2, '#e8f0ff').r(5, 7, 2, 2, '#c8d8ff').r(12, 3, 2, 2, '#c8d8ff').r(10, 5, 3, 2, '#e8f0ff').r(9, 7, 2, 2, '#c8d8ff')
      a.r(7, 1, 2, 4, '#ffffff').r(5, 2, 1, 4, '#8fa8f0').r(10, 2, 1, 4, '#8fa8f0').r(6, 3, 1, 5, '#ffffff').r(9, 3, 1, 5, '#e8f0ff').r(7, 6, 2, 2, '#ffe27a')
    }
  },
  emberfern: {
    pot: ['#3a2b2b', '#6a4a42', '#241818'],
    leaf: ['#e2783e', '#9c3a2a'],
    bud: '#ffb02e',
    stem: 8,
    flower: (a) => {
      for (let i = 0; i < 7; i++) {
        a.r(7 - i, 13 - Math.round(i * 1.4), 2, 2, i > 4 ? '#ffd23f' : i > 2 ? '#ff9a3c' : '#c8462e')
        a.r(7 + i, 12 - Math.round(i * 1.2), 2, 2, i > 4 ? '#ffd23f' : i > 2 ? '#ff9a3c' : '#c8462e')
      }
      for (let y = 2; y < 15; y++) a.r(7, y, 2, 1, y < 5 ? '#fff1a8' : y < 9 ? '#ffb02e' : '#e2583e')
      a.r(5, 5, 2, 1, '#ff9a3c').r(9, 4, 2, 1, '#ff9a3c').r(4, 8, 3, 1, '#e2583e').r(9, 8, 3, 1, '#e2583e')
    }
  },
  byteblossom: {
    pot: ['#c8901c', '#ffd23f', '#8a6414'],
    leaf: ['#7fe8ff', '#2f8fbf'],
    bud: '#ff6fd0',
    stem: 7,
    flower: (a) => {
      a.r(6, 1, 4, 3, '#ff6fd0').r(6, 8, 4, 3, '#ff6fd0').r(3, 4, 3, 4, '#b07cff').r(10, 4, 3, 4, '#b07cff')
      a.r(4, 2, 2, 2, '#7fe8ff').r(10, 2, 2, 2, '#7fe8ff').r(4, 8, 2, 2, '#7fe8ff').r(10, 8, 2, 2, '#7fe8ff')
      a.r(6, 4, 4, 4, '#fff8e8').r(7, 5, 2, 2, '#ffd23f').r(6, 1, 4, 1, '#ffb3e6').r(1, 1, 1, 1, '#7fe8ff').r(14, 10, 1, 1, '#ff6fd0')
    }
  }
}

function drawPlant(id: string, step: number): Art {
  const p = PLANTS[id]
  if (!p) throw new Error(`No drawing for plant ${id}`)
  const a = new Art(16, 24)
  const [base, light, dark] = p.pot
  const [leafLight, leaf] = p.leaf
  const top = step >= 4 ? 16 - p.stem : step === 3 ? 17 - p.stem : step === 2 ? 11 : step === 1 ? 13 : 16
  if (step > 0 && !(step === 4 && ['glowcap', 'lavender', 'emberfern'].includes(id))) {
    a.r(7, top, 1, 16 - top, leafLight).r(8, top, 1, 16 - top, leaf)
    if (step === 1) a.r(5, 12, 2, 1, leafLight).r(9, 12, 2, 1, leaf).r(5, 11, 1, 1, leafLight).r(10, 11, 1, 1, leaf)
    else a.r(4, 13, 3, 1, leafLight).r(3, 12, 2, 1, leafLight).r(9, 12, 3, 1, leaf).r(11, 11, 2, 1, leaf).r(5, 14, 2, 1, leaf)
    if (step === 2) a.r(5, 10, 2, 1, leafLight).r(9, 9, 2, 1, leaf).r(8, 10, 1, 1, leaf)
    if (step === 3) a.r(6, top - 3, 4, 4, p.bud).r(7, top - 4, 2, 1, p.bud).r(6, top, 4, 1, leaf)
  }
  if (step === 4) p.flower(a)
  a.r(4, 18, 8, 5, base).r(4, 18, 1, 4, light).r(11, 18, 1, 5, dark).r(4, 22, 8, 1, dark)
  a.r(3, 16, 10, 2, light).r(3, 17, 10, 1, base)
  if (step === 0) a.r(4, 15, 8, 1, '#5e3d24').r(7, 14, 2, 1, '#8a5c38')
  return a.outline()
}

for (const s of SPECIES)
  for (let step = 0; step < 5; step++) {
    const art = drawPlant(s.id, step)
    art.save(join(assets, 'garden', `${s.id}-${step}.png`))
    if (step === 4) art.save(join(assets, 'furniture', `grown-${s.id}.png`))
  }
// Pot vide : il attend une graine.
{
  const a = new Art(16, 24)
  a.r(4, 18, 8, 5, P.base).r(4, 18, 1, 4, P.light).r(11, 18, 1, 5, P.dark).r(4, 22, 8, 1, P.dark).r(3, 16, 10, 2, P.light).r(3, 17, 10, 1, P.base)
  a.outline().save(join(assets, 'garden', 'empty.png'))
}

/** Planche de contrôle : `tsx scripts/gen-furniture.ts planche.png`. */
const sheet = process.argv[2]
if (sheet) {
  const K = 4
  const out = new Art(300 * K, 380 * K)
  out.r(0, 0, out.w, out.h, '#7f9a94')
  const blit = (src: PNG, x0: number, y0: number): void => {
    for (let y = 0; y < src.height * K; y++)
      for (let x = 0; x < src.width * K; x++) {
        const i = (Math.floor(y / K) * src.width + Math.floor(x / K)) * 4
        if (src.data[i + 3]) out.png.data.set(src.data.subarray(i, i + 4), ((y0 * K + y) * out.w + x0 * K + x) * 4)
      }
  }
  let x = 2
  let y = 2
  let row = 0
  for (const def of FURNITURE) {
    if (x + def.w > 298) {
      x = 2
      y += row + 3
      row = 0
    }
    blit(PNG.sync.read(readFileSync(join(assets, 'furniture', `${def.id}.png`))), x, y)
    x += def.w + 3
    row = Math.max(row, def.h)
  }
  x = 2
  y += row + 4
  for (const s of SPECIES)
    for (let step = 0; step < 5; step++) {
      if (x + 16 > 298) {
        x = 2
        y += 26
      }
      blit(PNG.sync.read(readFileSync(join(assets, 'garden', `${s.id}-${step}.png`))), x, y)
      x += 18
    }
  out.save(sheet)
}
console.log(`${FURNITURE.length} furniture, ${SURFACES.length} surfaces written`)
