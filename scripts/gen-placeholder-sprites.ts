// Génère le pet placeholder (un petit blob en pixel art) + l'icône du tray.
//   npm run gen:sprites
//
// Sorties :
//   assets/pets/default/spritesheet.png   (4 colonnes × 11 lignes de frames 32×32)
//   assets/pets/default/spritesheet.json  (manifeste lu par src/pet/spritesheet.ts)
//   assets/pets/default/evolutions/stage{2,3,4}.png  (corps des évolutions, même grille)
//   assets/pets/default/cosmetics/<id>.png           (cosmétiques, même grille, calés sur la tête)
//   resources/tray/icon.png               (32×32)
//
// Ce script n'est là que pour avoir un pet AVANT tes vrais sprites. Le jour où tu dessines les
// tiens (Aseprite…), remplace simplement le PNG (et ajuste le JSON si la grille change).
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import pngjs from 'pngjs'

const { PNG } = pngjs

type RGBA = readonly [number, number, number, number]
const BASE = {
  outline: [46, 34, 68, 255],
  body: [255, 168, 82, 255],
  shade: [226, 128, 62, 255],
  light: [255, 214, 150, 255],
  belly: [255, 226, 178, 255],
  foot: [196, 104, 52, 255],
  eye: [34, 24, 46, 255],
  shine: [255, 255, 255, 255],
  cheek: [255, 122, 122, 255],
  mouth: [122, 42, 56, 255],
  key: [70, 64, 88, 255],
  keyTop: [200, 194, 220, 255],
  sweat: [140, 204, 255, 255],
  spark: [255, 232, 110, 255],
  zzz: [236, 232, 250, 255],
  leaf: [92, 184, 92, 255],
  leafDark: [52, 128, 66, 255],
  petal: [255, 120, 170, 255],
  gold: [255, 206, 64, 255],
  goldDark: [204, 142, 30, 255],
  capBlue: [70, 120, 220, 255],
  capDark: [44, 78, 160, 255],
  red: [224, 72, 72, 255],
  redDark: [160, 40, 52, 255],
  lens: [24, 20, 36, 255],
  white: [250, 250, 255, 255],
  party1: [120, 200, 255, 255],
  party2: [255, 140, 200, 255]
} satisfies Record<string, RGBA>

/** Palette courante (les évolutions changent la couleur du corps). */
let C: Record<keyof typeof BASE, RGBA> = BASE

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

type Eyes = 'open' | 'blink' | 'wide' | 'happy' | 'squeeze' | 'sad' | 'down'

interface Spec {
  cx: number
  cy: number
  rx: number
  ry: number
  feet?: Array<[number, number, number?, number?]>
  arms?: Array<[number, number, number, number]>
  eyes: Eyes
  mouth?: 'smile' | 'o' | 'none' | 'frown'
  /** Décalage horizontal du visage (le pet regarde à droite). */
  face?: number
  /** Accessoires dessinés PAR-DESSUS le pet (clavier, Zzz, gouttes…). */
  props?: (f: Frame) => void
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
    case 'sad': // paupière tombante vers l'extérieur
      f.rect(x, y + 1, 2, 2, C.eye)
      f.set(mirror ? x + 2 : x - 1, y + 1, C.eye)
      break
    case 'down': // regarde vers le bas (le clavier)
      f.rect(x, y + 1, 2, 2, C.eye)
      f.set(x + 1, y + 2, C.shine)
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
  else if (spec.mouth === 'frown') {
    f.set(fx - 1, ey + 5, C.mouth)
    f.set(fx, ey + 4, C.mouth)
    f.set(fx + 1, ey + 4, C.mouth)
    f.set(fx + 2, ey + 5, C.mouth)
  } else if (spec.mouth !== 'none') {
    f.set(fx - 1, ey + 4, C.mouth)
    f.set(fx, ey + 5, C.mouth)
    f.set(fx + 1, ey + 5, C.mouth)
    f.set(fx + 2, ey + 4, C.mouth)
  }
  spec.props?.(f)
  stageExtra?.(f, spec)
  return f
}

/** Détail ajouté par l'évolution courante (pousse, fleur, étoile), dessiné sur la tête. */
let stageExtra: ((f: Frame, spec: Spec) => void) | null = null

/** Géométrie de la tête d'une frame : sert à caler évolutions et cosmétiques. */
function head(spec: Spec): { cx: number; top: number; fx: number; ey: number; neckY: number } {
  return {
    cx: Math.round(spec.cx),
    // Première ligne du corps (le contour est juste au-dessus).
    top: Math.ceil(spec.cy - spec.ry - 0.5),
    fx: Math.round(spec.cx + (spec.face ?? spec.rx * 0.3)),
    ey: Math.round(spec.cy - spec.ry * 0.25),
    neckY: Math.round(spec.cy + spec.ry * 0.4)
  }
}

// ---------------------------------------------------------------- accessoires
/** Mini-clavier posé devant le pet (à droite), avec ses deux "mains" dont une appuie. */
const keyboard =
  (press: 0 | 1) =>
  (f: Frame): void => {
    // Clavier vu de trois quarts : plateau + rangée de touches.
    f.rect(15, 25, 17, 6, C.outline)
    f.rect(16, 26, 15, 4, C.key)
    for (let x = 17; x < 30; x += 2) {
      f.set(x, 27, C.keyTop)
      f.set(x + 1, 28, C.keyTop)
    }
    // Mains (petits ronds orange) : celle qui tape descend d'un pixel.
    const hand = (x: number, down: boolean): void => {
      const y = down ? 24 : 23
      f.rect(x - 1, y - 1, 5, 4, C.outline)
      f.rect(x, y, 3, 2, C.body)
      f.set(x, y, C.light)
    }
    hand(18, press === 0)
    hand(25, press === 1)
  }

/** Lettre Z de 4×4 (pour le sommeil). */
const zed = (f: Frame, x: number, y: number): void => {
  // Contour sombre + cœur clair : lisible sur fond clair comme sombre.
  f.rect(x - 1, y - 1, 6, 6, C.outline)
  f.rect(x, y, 4, 1, C.zzz)
  f.set(x + 2, y + 1, C.zzz)
  f.set(x + 1, y + 2, C.zzz)
  f.rect(x, y + 3, 4, 1, C.zzz)
}

const sparkle = (f: Frame, x: number, y: number): void => {
  f.set(x, y, C.spark)
  f.set(x - 1, y, C.spark)
  f.set(x + 1, y, C.spark)
  f.set(x, y - 1, C.spark)
  f.set(x, y + 1, C.spark)
}

const drop = (f: Frame, x: number, y: number): void => {
  f.rect(x - 1, y - 1, 3, 2, C.outline)
  f.rect(x - 2, y + 1, 5, 3, C.outline)
  f.set(x, y, C.sweat)
  f.rect(x - 1, y + 1, 3, 2, C.sweat)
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
  },
  // ---- Phase 3 : humeurs (facultatives pour un pet personnalisé, voir spritesheet.ts)
  {
    name: 'type', // assis, tape sur son mini-clavier
    fps: 4,
    loop: true,
    frames: [
      { cx: 13, cy: 22.5, rx: 11, ry: 8, eyes: 'down', mouth: 'none', face: 3, props: keyboard(0) },
      { cx: 13, cy: 22.7, rx: 11.2, ry: 7.8, eyes: 'down', mouth: 'none', face: 3, props: keyboard(1) },
      { cx: 13, cy: 22.5, rx: 11, ry: 8, eyes: 'down', mouth: 'none', face: 3, props: keyboard(0) },
      { cx: 13, cy: 22.5, rx: 11, ry: 8, eyes: 'blink', mouth: 'none', face: 3, props: keyboard(1) }
    ]
  },
  {
    name: 'sleep', // aplati, yeux fermés, Zzz qui montent
    fps: 1.5,
    loop: true,
    frames: [
      { cx: 15, cy: 24, rx: 12.5, ry: 6.5, eyes: 'blink', mouth: 'none', props: (f) => zed(f, 25, 10) },
      { cx: 15, cy: 24.2, rx: 12.8, ry: 6.3, eyes: 'blink', mouth: 'none', props: (f) => zed(f, 26, 7) },
      { cx: 15, cy: 24, rx: 12.5, ry: 6.5, eyes: 'blink', mouth: 'none', props: (f) => (zed(f, 27, 2), zed(f, 22, 11)) }
    ]
  },
  {
    name: 'happy', // saute de joie, étincelles
    fps: 8,
    loop: true,
    frames: [
      { cx: 16, cy: 23, rx: 12, ry: 7.5, feet: [[8, 29], [20, 29]], eyes: 'happy' },
      {
        cx: 16, cy: 16, rx: 10, ry: 10, feet: [[10, 26, 3, 2], [19, 26, 3, 2]], arms: [[4, 6, 3, 6], [25, 6, 3, 6]],
        eyes: 'happy', mouth: 'o', props: (f) => (sparkle(f, 3, 3), sparkle(f, 28, 2))
      },
      {
        cx: 16, cy: 14, rx: 10, ry: 10, feet: [[10, 24, 3, 2], [19, 24, 3, 2]], arms: [[4, 3, 3, 6], [25, 3, 3, 6]],
        eyes: 'happy', mouth: 'o', props: (f) => (sparkle(f, 2, 8), sparkle(f, 29, 7))
      },
      { cx: 16, cy: 19, rx: 10.5, ry: 9.5, feet, eyes: 'happy' }
    ]
  },
  {
    name: 'sad', // assis, tête basse, larme
    fps: 1.5,
    loop: true,
    frames: [
      { cx: 16, cy: 23, rx: 11.5, ry: 7.5, feet: [[21, 29, 5, 2]], eyes: 'sad', mouth: 'frown', face: 2 },
      {
        cx: 16, cy: 23.2, rx: 11.7, ry: 7.3, feet: [[21, 29, 5, 2]], eyes: 'sad', mouth: 'frown', face: 2,
        props: (f) => f.onBody(15, 23, C.sweat)
      }
    ]
  },
  {
    name: 'panic', // court, bras en l'air, gouttes de sueur
    fps: 10,
    loop: true,
    frames: [
      { ...base, feet: [[8, 29], [20, 28]], arms: [[4, 9, 3, 5], [25, 7, 3, 5]], eyes: 'wide', mouth: 'o', props: (f) => drop(f, 5, 4) },
      { ...base, cy: 19.5, feet: [[10, 29], [19, 29]], arms: [[4, 7, 3, 5], [25, 9, 3, 5]], eyes: 'wide', mouth: 'o', props: (f) => drop(f, 27, 3) },
      { ...base, feet: [[9, 28], [21, 29]], arms: [[4, 9, 3, 5], [25, 7, 3, 5]], eyes: 'wide', mouth: 'o', props: (f) => drop(f, 4, 6) },
      { ...base, cy: 19.5, feet: [[10, 29], [19, 29]], arms: [[4, 7, 3, 5], [25, 9, 3, 5]], eyes: 'wide', mouth: 'o', props: (f) => drop(f, 28, 5) }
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
const root = resolve(import.meta.dirname, '..')
const petDir = resolve(root, 'assets/pets/default')

/** Dessine toutes les frames avec `render` et écrit la feuille. */
function writeSheet(path: string, render: (spec: Spec) => Frame): void {
  const placed = ANIMS.flatMap((a, row) => a.frames.map((spec, col) => ({ f: render(spec), ox: col * FW, oy: row * FH })))
  writePng(path, cols * FW, ANIMS.length * FH, placed)
}

writeSheet(resolve(petDir, 'spritesheet.png'), draw)

// ---------------------------------------------------------------- évolutions (10 h, 50 h, 100 h)
// Chaque stade est une spritesheet COMPLÈTE du corps (même grille) : un pet personnalisé peut
// donc changer complètement d'allure en évoluant. Ici : une pousse, puis une fleur (corps rose),
// puis une étoile (corps doré).
const sprout = (f: Frame, spec: Spec): void => {
  const { cx, top } = head(spec)
  f.rect(cx, top - 3, 1, 3, C.leafDark)
  f.rect(cx - 2, top - 4, 2, 2, C.leaf)
  f.rect(cx + 1, top - 5, 2, 2, C.leaf)
  f.set(cx + 2, top - 5, C.light)
}
const flower = (f: Frame, spec: Spec): void => {
  const { cx, top } = head(spec)
  f.rect(cx, top - 3, 1, 3, C.leafDark)
  f.rect(cx + 1, top - 3, 2, 1, C.leaf)
  for (const [dx, dy] of [[-1, -5], [1, -5], [0, -6], [0, -4], [-2, -5], [2, -5]] as const) f.set(cx + dx, top + dy, C.petal)
  f.set(cx, top - 5, C.gold)
}
const star = (f: Frame, spec: Spec): void => {
  const { cx, top } = head(spec)
  f.rect(cx, top - 2, 1, 2, C.goldDark)
  for (const [dx, dy] of [[0, -6], [-1, -5], [0, -5], [1, -5], [-2, -4], [-1, -4], [0, -4], [1, -4], [2, -4], [-1, -3], [1, -3]] as const) {
    f.set(cx + dx, top + dy, C.gold)
  }
  f.set(cx, top - 4, C.white)
  f.set(cx - 4, top - 6, C.white)
  f.set(cx + 4, top - 3, C.white)
}
const STAGE_LOOKS: Array<{ stage: number; palette: Partial<Record<keyof typeof BASE, RGBA>>; extra: (f: Frame, spec: Spec) => void }> = [
  { stage: 2, palette: {}, extra: sprout },
  {
    stage: 3,
    palette: { body: [255, 156, 176, 255], shade: [224, 112, 142, 255], light: [255, 208, 218, 255], belly: [255, 230, 234, 255], foot: [190, 88, 120, 255] },
    extra: flower
  },
  {
    stage: 4,
    palette: { body: [255, 204, 86, 255], shade: [222, 158, 42, 255], light: [255, 236, 162, 255], belly: [255, 244, 204, 255], foot: [186, 124, 32, 255] },
    extra: star
  }
]
for (const look of STAGE_LOOKS) {
  C = { ...BASE, ...look.palette }
  stageExtra = look.extra
  writeSheet(resolve(petDir, `evolutions/stage${look.stage}.png`), draw)
}
C = BASE
stageExtra = null

// ---------------------------------------------------------------- cosmétiques (boutique)
// Calques transparents sur la même grille, calés frame par frame sur la tête/le cou du corps.
const COSMETICS: Record<string, (f: Frame, spec: Spec) => void> = {
  cap: (f, spec) => {
    const { cx, top } = head(spec)
    f.rect(cx - 6, top - 2, 11, 3, C.capBlue)
    f.rect(cx - 4, top - 3, 7, 1, C.capBlue)
    f.set(cx - 2, top - 2, C.white)
    f.rect(cx + 4, top, 6, 1, C.capDark) // visière vers l'avant (le pet regarde à droite)
  },
  'party-hat': (f, spec) => {
    const { cx, top } = head(spec)
    for (let r = 0; r < 7; r++) {
      const half = Math.floor(r / 2)
      f.rect(cx - half, top - 7 + r, half * 2 + 1, 1, r % 2 ? C.party2 : C.party1)
    }
    f.rect(cx - 1, top - 9, 3, 2, C.gold)
  },
  headphones: (f, spec) => {
    const { cx, top, ey } = head(spec)
    const l = Math.round(spec.cx - spec.rx)
    const r = Math.round(spec.cx + spec.rx) - 1
    f.rect(l + 2, top - 1, r - l - 3, 1, C.key)
    f.rect(l + 1, top, 1, 2, C.key)
    f.rect(r - 1, top, 1, 2, C.key)
    f.rect(l - 1, ey - 1, 3, 5, C.red)
    f.rect(r - 1, ey - 1, 3, 5, C.red)
    f.set(cx, top - 1, C.keyTop)
  },
  crown: (f, spec) => {
    const { cx, top } = head(spec)
    f.rect(cx - 4, top - 2, 9, 3, C.gold)
    for (const dx of [-4, 0, 4]) f.rect(cx + dx, top - 4, 1, 2, C.gold)
    f.set(cx, top - 1, C.petal)
    f.rect(cx - 4, top, 9, 1, C.goldDark)
  },
  shades: (f, spec) => {
    const { fx, ey } = head(spec)
    f.rect(fx - 5, ey - 1, 4, 3, C.lens)
    f.rect(fx + 1, ey - 1, 4, 3, C.lens)
    f.rect(fx - 1, ey, 2, 1, C.lens)
    f.rect(fx - 8, ey, 3, 1, C.lens)
    f.set(fx - 4, ey - 1, C.white)
    f.set(fx + 2, ey - 1, C.white)
  },
  scarf: (f, spec) => {
    const { neckY } = head(spec)
    // Bande qui suit la largeur du corps à hauteur du cou.
    for (let y = neckY; y < neckY + 2; y++) {
      for (let x = 0; x < FW; x++) {
        const nx = (x + 0.5 - spec.cx) / spec.rx
        const ny = (y + 0.5 - spec.cy) / spec.ry
        if (nx * nx + ny * ny <= 1) f.set(x, y, y === neckY ? C.red : C.redDark)
      }
    }
    const tail = Math.round(spec.cx - spec.rx * 0.5)
    f.rect(tail, neckY + 2, 2, 3, C.red)
  },
  bowtie: (f, spec) => {
    const { fx, neckY } = head(spec)
    const y = neckY + 1
    f.rect(fx - 3, y - 1, 2, 3, C.red)
    f.rect(fx + 2, y - 1, 2, 3, C.red)
    f.rect(fx - 1, y, 3, 1, C.redDark)
  }
}
for (const [id, paint] of Object.entries(COSMETICS)) {
  writeSheet(resolve(petDir, `cosmetics/${id}.png`), (spec) => {
    const f = new Frame()
    paint(f, spec)
    f.outline()
    return f
  })
}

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
