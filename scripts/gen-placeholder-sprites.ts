// Génère le pet placeholder (un petit blob en pixel art) + l'icône du tray.
//   npm run gen:sprites
//
// Sorties :
//   assets/pets/default/spritesheet.png   (4 colonnes × 6 lignes de frames 32×32)
//   assets/pets/default/spritesheet.json  (manifeste lu par src/pet/spritesheet.ts)
//   resources/tray/icon.png               (32×32)
//
// Ce script n'est là que pour avoir un pet AVANT tes vrais sprites. Le jour où tu dessines les
// tiens (Aseprite…), remplace simplement le PNG (et ajuste le JSON si la grille change).
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import pngjs from 'pngjs'

const { PNG } = pngjs

type RGBA = readonly [number, number, number, number]
const C = {
  outline: [46, 34, 68, 255],
  body: [255, 168, 82, 255],
  shade: [226, 128, 62, 255],
  light: [255, 214, 150, 255],
  belly: [255, 226, 178, 255],
  foot: [196, 104, 52, 255],
  eye: [34, 24, 46, 255],
  shine: [255, 255, 255, 255],
  cheek: [255, 122, 122, 255],
  mouth: [122, 42, 56, 255]
} satisfies Record<string, RGBA>

const FW = 32
const FH = 32

/** Une frame = un tableau de pixels (null = transparent). */
class Frame {
  readonly px: (RGBA | null)[] = new Array(FW * FH).fill(null)

  set(x: number, y: number, c: RGBA): void {
    if (x >= 0 && y >= 0 && x < FW && y < FH) this.px[y * FW + x] = c
  }
  get(x: number, y: number): RGBA | null {
    return x >= 0 && y >= 0 && x < FW && y < FH ? this.px[y * FW + x] : null
  }
  rect(x: number, y: number, w: number, h: number, c: RGBA): void {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c)
  }
  /** Corps ellipsoïdal avec ombrage simple (lumière en haut à gauche). */
  blob(cx: number, cy: number, rx: number, ry: number): void {
    for (let y = 0; y < FH; y++) {
      for (let x = 0; x < FW; x++) {
        const nx = (x + 0.5 - cx) / rx
        const ny = (y + 0.5 - cy) / ry
        const d = nx * nx + ny * ny
        if (d > 1) continue
        let c: RGBA = C.body
        if (ny > 0.55 || (d > 0.75 && nx > 0.4)) c = C.shade
        if (nx < -0.25 && ny < -0.35 && d > 0.45) c = C.light
        if ((nx / 0.55) ** 2 + ((ny - 0.4) / 0.45) ** 2 <= 1) c = C.belly
        this.set(x, y, c)
      }
    }
  }
  /** Contour : tout pixel vide qui touche un pixel plein devient un pixel de contour. */
  outline(): void {
    const filled = this.px.map((p) => p !== null)
    const at = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < FW && y < FH && filled[y * FW + x]
    for (let y = 0; y < FH; y++)
      for (let x = 0; x < FW; x++)
        if (!filled[y * FW + x] && (at(x - 1, y) || at(x + 1, y) || at(x, y - 1) || at(x, y + 1)))
          this.set(x, y, C.outline)
  }
  /** Ne dessine que par-dessus le corps (évite des joues qui dépassent). */
  onBody(x: number, y: number, c: RGBA): void {
    const p = this.get(x, y)
    if (p && p !== C.outline) this.set(x, y, c)
  }
}

type Eyes = 'open' | 'blink' | 'wide' | 'happy' | 'squeeze'

interface Spec {
  cx: number
  cy: number
  rx: number
  ry: number
  feet?: Array<[number, number, number?, number?]>
  arms?: Array<[number, number, number, number]>
  eyes: Eyes
  mouth?: 'smile' | 'o' | 'none'
  /** Décalage horizontal du visage (le pet regarde à droite). */
  face?: number
}

function eye(f: Frame, x: number, y: number, kind: Eyes, mirror: boolean): void {
  switch (kind) {
    case 'open':
      f.rect(x, y, 2, 3, C.eye)
      f.set(x, y, C.shine)
      break
    case 'wide':
      f.rect(x, y - 1, 3, 4, C.eye)
      f.set(x, y - 1, C.shine)
      break
    case 'blink':
      f.rect(x, y + 2, 2, 1, C.eye)
      break
    case 'happy': // ^
      f.set(x, y + 2, C.eye)
      f.set(x + 1, y + 1, C.eye)
      f.set(x + 2, y + 2, C.eye)
      break
    case 'squeeze': // > <
      if (mirror) {
        f.set(x + 2, y, C.eye)
        f.set(x + 1, y + 1, C.eye)
        f.set(x + 2, y + 2, C.eye)
      } else {
        f.set(x, y, C.eye)
        f.set(x + 1, y + 1, C.eye)
        f.set(x, y + 2, C.eye)
      }
      break
  }
}

function draw(spec: Spec): Frame {
  const f = new Frame()
  const { cx, cy, rx, ry } = spec
  for (const [x, y, w = 4, h = 2] of spec.feet ?? []) f.rect(x, y, w, h, C.foot)
  for (const [x, y, w, h] of spec.arms ?? []) f.rect(x, y, w, h, C.body)
  f.blob(cx, cy, rx, ry)
  f.outline()

  // Visage décalé vers la droite (sens du regard).
  const fx = Math.round(cx + (spec.face ?? rx * 0.3))
  const ey = Math.round(cy - ry * 0.25)
  eye(f, fx - 4, ey, spec.eyes, false)
  eye(f, fx + 2, ey, spec.eyes, true)
  f.onBody(fx - 6, ey + 3, C.cheek)
  f.onBody(fx - 5, ey + 3, C.cheek)
  f.onBody(fx + 5, ey + 3, C.cheek)
  f.onBody(fx + 6, ey + 3, C.cheek)
  if (spec.mouth === 'o') f.rect(fx, ey + 4, 2, 2, C.mouth)
  else if (spec.mouth !== 'none') {
    f.set(fx - 1, ey + 4, C.mouth)
    f.set(fx, ey + 5, C.mouth)
    f.set(fx + 1, ey + 5, C.mouth)
    f.set(fx + 2, ey + 4, C.mouth)
  }
  return f
}

// ---------------------------------------------------------------- animations
// Repère : le bas de la frame (y = 31) est le sol ; les pieds occupent y = 29–30.
const base = { cx: 16, cy: 20.5, rx: 10.5, ry: 9.5 }
const feet: Spec['feet'] = [
  [9, 29],
  [19, 29]
]

const ANIMS: Array<{ name: string; fps: number; loop: boolean; frames: Spec[] }> = [
  {
    name: 'idle', // respiration + clignement
    fps: 4,
    loop: true,
    frames: [
      { ...base, feet, eyes: 'open' },
      { ...base, cy: 21, rx: 11, ry: 9, feet, eyes: 'open' },
      { ...base, feet, eyes: 'open' },
      { ...base, feet, eyes: 'blink' }
    ]
  },
  {
    name: 'walk', // pieds alternés + rebond
    fps: 8,
    loop: true,
    frames: [
      { ...base, feet: [[8, 29], [20, 28]], eyes: 'open' },
      { ...base, cy: 19.5, feet: [[10, 29], [19, 29]], eyes: 'open' },
      { ...base, feet: [[9, 28], [21, 29]], eyes: 'open' },
      { ...base, cy: 19.5, feet: [[10, 29], [19, 29]], eyes: 'open' }
    ]
  },
  {
    name: 'sit', // aplati, content
    fps: 2,
    loop: true,
    frames: [
      { cx: 16, cy: 22.5, rx: 12, ry: 8, feet: [[22, 29, 5, 2]], eyes: 'happy' },
      { cx: 16, cy: 22.7, rx: 12.4, ry: 7.8, feet: [[22, 29, 5, 2]], eyes: 'happy' }
    ]
  },
  {
    name: 'drag', // étiré, pieds qui pendent, surpris
    fps: 6,
    loop: true,
    frames: [
      { cx: 16, cy: 16, rx: 9, ry: 11, feet: [[11, 26, 3, 3], [18, 27, 3, 3]], eyes: 'wide', mouth: 'o', face: 2 },
      { cx: 16, cy: 16, rx: 9, ry: 11, feet: [[11, 27, 3, 3], [18, 26, 3, 3]], eyes: 'wide', mouth: 'o', face: 2 }
    ]
  },
  {
    name: 'fall', // bras en l'air
    fps: 8,
    loop: true,
    frames: [
      { cx: 16, cy: 18, rx: 10, ry: 10, feet, arms: [[4, 8, 3, 6], [25, 8, 3, 6]], eyes: 'wide', mouth: 'o' },
      { cx: 16, cy: 18, rx: 10, ry: 10, feet, arms: [[4, 10, 3, 6], [25, 10, 3, 6]], eyes: 'wide', mouth: 'o' }
    ]
  },
  {
    name: 'land', // écrasé puis reprend forme (non bouclé)
    fps: 8,
    loop: false,
    frames: [
      { cx: 16, cy: 24, rx: 13, ry: 6.5, feet: [[7, 29], [21, 29]], eyes: 'squeeze', mouth: 'none' },
      { cx: 16, cy: 22, rx: 11.5, ry: 8.5, feet, eyes: 'blink' }
    ]
  }
]

// ---------------------------------------------------------------- écriture
function writePng(path: string, width: number, height: number, frames: Array<{ f: Frame; ox: number; oy: number }>): void {
  const png = new PNG({ width, height })
  png.data.fill(0)
  for (const { f, ox, oy } of frames) {
    for (let y = 0; y < FH; y++) {
      for (let x = 0; x < FW; x++) {
        const c = f.get(x, y)
        if (!c) continue
        const i = ((oy + y) * width + ox + x) * 4
        png.data[i] = c[0]
        png.data[i + 1] = c[1]
        png.data[i + 2] = c[2]
        png.data[i + 3] = c[3]
      }
    }
  }
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, PNG.sync.write(png))
  console.log(`✓ ${path} (${width}×${height})`)
}

const cols = Math.max(...ANIMS.map((a) => a.frames.length))
const placed = ANIMS.flatMap((a, row) => a.frames.map((spec, col) => ({ f: draw(spec), ox: col * FW, oy: row * FH })))
const root = resolve(import.meta.dirname, '..')
writePng(resolve(root, 'assets/pets/default/spritesheet.png'), cols * FW, ANIMS.length * FH, placed)

const manifest = {
  frameWidth: FW,
  frameHeight: FH,
  animations: Object.fromEntries(
    ANIMS.map((a, row) => [a.name, { row, frames: a.frames.length, fps: a.fps, loop: a.loop }])
  )
}
const manifestPath = resolve(root, 'assets/pets/default/spritesheet.json')
writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n')
console.log(`✓ ${manifestPath}`)

// Icône du tray : le pet de face, plus gros.
writePng(resolve(root, 'resources/tray/icon.png'), FW, FH, [
  { f: draw({ cx: 16, cy: 17, rx: 13.5, ry: 12.5, eyes: 'open', face: 1 }), ox: 0, oy: 0 }
])
