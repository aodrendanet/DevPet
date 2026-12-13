// Génère le pet placeholder (un petit scarabée en pixel art) + l'icône du tray.
//   npm run gen:sprites
//
// Sorties :
//   assets/pets/default/spritesheet.png   (4 colonnes × 11 lignes de frames 32×32)
//   assets/pets/default/spritesheet.json  (manifeste lu par src/pet/spritesheet.ts)
//   assets/pets/default/evolutions/stage{2,3,4}.png  (corps des évolutions, même grille)
//   assets/pets/default/cosmetics/<id>.png           (cosmétiques, même grille, calés sur la tête)
//   assets/pets/default/skins/<id>-<stade>.png       (corps recolorés, un par stade)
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
  party2: [255, 140, 200, 255],
  // Cosmétiques ajoutés avec la grande boutique
  knit: [92, 196, 168, 255],
  knitDark: [52, 140, 122, 255],
  fur: [70, 62, 84, 255],
  furPink: [255, 150, 190, 255],
  steel: [176, 184, 204, 255],
  steelDark: [112, 120, 146, 255],
  horn: [246, 236, 206, 255],
  wizard: [104, 72, 200, 255],
  wizardDark: [70, 44, 150, 255],
  brown: [134, 86, 56, 255],
  brownDark: [92, 56, 38, 255],
  heart: [255, 82, 128, 255],
  cyan: [96, 240, 255, 255],
  cyanDark: [24, 120, 170, 255],
  flame: [255, 140, 40, 255],
  flameHot: [255, 236, 120, 255],
  feather: [236, 240, 255, 255],
  featherShade: [184, 196, 232, 255],
  blue: [84, 140, 255, 255],
  rotor: [96, 96, 120, 255],
  // Carapace du bug (les évolutions et skins la recolorent avec le corps)
  shell: [214, 84, 62, 255],
  shellLight: [240, 128, 96, 255],
  spot: [255, 214, 150, 255],
  seam: [120, 40, 44, 255]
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
  /** Pixels de carapace de la frame (pour tracer la jointure). */
  readonly shell = new Set<number>()

  /**
   * Corps du bug : une boule (tête + ventre) coiffée d'une carapace qui couvre le dessus et le
   * dos (à gauche : le pet regarde à droite), avec des points clairs.
   */
  blob(cx: number, cy: number, rx: number, ry: number): void {
    for (let y = 0; y < FH; y++) {
      for (let x = 0; x < FW; x++) {
        const nx = (x + 0.5 - cx) / rx
        const ny = (y + 0.5 - cy) / ry
        const d = nx * nx + ny * ny
        if (d > 1) continue
        let c: RGBA = C.body
        if (ny > 0.55 || (d > 0.75 && nx > 0.4)) c = C.shade
        if ((nx / 0.55) ** 2 + ((ny - 0.4) / 0.45) ** 2 <= 1) c = C.belly
        // Carapace : bande du dessus + tout le dos.
        // Le visage est un ovale dégagé à l'avant ; tout ce qui l'entoure en haut et derrière est
        // de la carapace (bord courbe, comme un dôme de coccinelle).
        const face = ((nx - 0.32) / 0.74) ** 2 + ((ny - 0.2) / 0.82) ** 2 <= 1
        if (!face && ny < 0.55) {
          c = C.shell
          if (nx < -0.45 && ny < -0.2 && d > 0.35 && d < 0.75) c = C.shellLight // reflet
          this.shell.add(y * FW + x)
        }
        this.set(x, y, c)
      }
    }
    // Points de la carapace (positions relatives : ils suivent l'écrasement du corps).
    for (const [dx, dy] of [[-0.66, -0.12], [-0.22, -0.74], [-0.62, 0.34]] as const) {
      const x = Math.round(cx + dx * rx)
      const y = Math.round(cy + dy * ry)
      for (const [ox, oy] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) {
        if (this.shell.has((y + oy) * FW + x + ox)) this.set(x + ox, y + oy, C.spot)
      }
    }
  }
  /** Jointure sombre entre la carapace et la tête/le ventre. */
  seam(): void {
    for (const i of this.shell) {
      const x = i % FW
      const y = Math.floor(i / FW)
      for (const [nx, ny] of [[x + 1, y], [x, y + 1]] as const) {
        const p = this.get(nx, ny)
        if (p && p !== C.outline && !this.shell.has(ny * FW + nx)) {
          this.set(x, y, C.seam)
          break
        }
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
  f.seam()
  f.outline()
  antennae(f, spec)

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

/**
 * Antennes : deux tiges penchées vers l'avant, terminées par une boule. Écrasé (sommeil), le bug
 * les laisse retomber en arrière. L'évolution change leurs bouts (voir STAGE_LOOKS).
 */
function antennaTips(spec: Spec): Array<[number, number]> {
  const { cx, top } = head(spec)
  const droop = spec.ry < 7.5
  return [cx - 3, cx + 2].map((bx) => (droop ? [bx - 3, top - 3] : [bx + 1, top - 6]) as [number, number])
}
function antennae(f: Frame, spec: Spec): void {
  const { cx, top } = head(spec)
  const droop = spec.ry < 7.5
  for (const bx of [cx - 3, cx + 2]) {
    if (droop) {
      f.set(bx, top - 1, C.outline)
      f.set(bx - 1, top - 2, C.outline)
    } else {
      f.set(bx, top - 1, C.outline)
      f.set(bx, top - 2, C.outline)
      f.set(bx + 1, top - 3, C.outline)
    }
  }
  for (const [x, y] of antennaTips(spec)) {
    f.rect(x, y - 1, 2, 4, C.outline)
    f.rect(x - 1, y, 4, 2, C.outline)
    f.rect(x, y, 2, 2, C.shell)
    f.set(x, y, C.shellLight)
  }
}

/** Détail ajouté par l'évolution courante (feuilles, fleurs, étoiles au bout des antennes). */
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
function writeSheet(path: string, render: (spec: Spec, col: number, anim: string) => Frame): void {
  const placed = ANIMS.flatMap((a, row) =>
    a.frames.map((spec, col) => ({ f: render(spec, col, a.name), ox: col * FW, oy: row * FH }))
  )
  writePng(path, cols * FW, ANIMS.length * FH, placed)
}

writeSheet(resolve(petDir, 'spritesheet.png'), draw)

// ---------------------------------------------------------------- évolutions (10 h, 50 h, 100 h)
// Chaque stade est une spritesheet COMPLÈTE du corps (même grille) : un pet personnalisé peut
// donc changer complètement d'allure en évoluant. Ici : une pousse, puis une fleur (corps rose),
// puis une étoile (corps doré).
const sprout = (f: Frame, spec: Spec): void => {
  for (const [x, y] of antennaTips(spec)) {
    f.rect(x, y, 2, 2, C.leaf)
    f.set(x + 1, y, C.light)
    f.set(x + 2, y - 1, C.leaf) // petite feuille qui dépasse
    f.set(x + 3, y - 2, C.leafDark)
  }
}
const flower = (f: Frame, spec: Spec): void => {
  for (const [x, y] of antennaTips(spec)) {
    f.rect(x, y, 2, 2, C.gold)
    for (const [dx, dy] of [[0, -1], [1, -1], [-1, 0], [-1, 1], [2, 0], [2, 1], [0, 2], [1, 2]] as const) f.set(x + dx, y + dy, C.petal)
  }
}
const star = (f: Frame, spec: Spec): void => {
  for (const [x, y] of antennaTips(spec)) {
    f.rect(x, y, 2, 2, C.gold)
    for (const [dx, dy] of [[0, -2], [1, -2], [-2, 0], [-2, 1], [3, 0], [3, 1], [0, 3], [1, 3]] as const) f.set(x + dx, y + dy, C.gold)
    f.set(x, y, C.white)
  }
}
const STAGE_LOOKS: Array<{ stage: number; palette: Partial<Record<keyof typeof BASE, RGBA>>; extra: (f: Frame, spec: Spec) => void }> = [
  { stage: 2, palette: { shell: [72, 160, 84, 255], shellLight: [118, 200, 110, 255], seam: [36, 88, 50, 255], spot: [210, 244, 170, 255] }, extra: sprout },
  {
    stage: 3,
    palette: { body: [255, 156, 176, 255], shade: [224, 112, 142, 255], light: [255, 208, 218, 255], belly: [255, 230, 234, 255], foot: [190, 88, 120, 255], shell: [158, 62, 140, 255], shellLight: [200, 104, 180, 255], seam: [86, 28, 74, 255], spot: [255, 214, 236, 255] },
    extra: flower
  },
  {
    stage: 4,
    palette: { body: [255, 204, 86, 255], shade: [222, 158, 42, 255], light: [255, 236, 162, 255], belly: [255, 244, 204, 255], foot: [186, 124, 32, 255], shell: [68, 92, 196, 255], shellLight: [110, 138, 232, 255], seam: [34, 42, 110, 255], spot: [255, 214, 90, 255] },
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
// `col` = index de la frame dans l'animation : les objets "animés" s'en servent (hélice, flammes…).
// `outline: false` pour les objets ajourés (lunettes) : le contour automatique boucherait les trous.
type Paint = (f: Frame, spec: Spec, col: number, anim: string) => void
const COSMETICS: Record<string, { paint: Paint; outline?: boolean }> = {}
const cosmetic = (id: string, paint: Paint, outline = true): void => {
  COSMETICS[id] = { paint, outline }
}

/** Bords gauche/droit du corps sur la ligne y (pour les objets qui épousent la forme). */
const bodySpan = (spec: Spec, y: number): [number, number] | null => {
  const ny = (y + 0.5 - spec.cy) / spec.ry
  if (Math.abs(ny) > 1) return null
  const half = spec.rx * Math.sqrt(1 - ny * ny)
  return [Math.round(spec.cx - half), Math.round(spec.cx + half) - 1]
}
/** Rectangle creux (cadre de lunettes, monocle). */
const frameRect = (f: Frame, x: number, y: number, w: number, h: number, col: RGBA): void => {
  f.rect(x, y, w, 1, col)
  f.rect(x, y + h - 1, w, 1, col)
  f.rect(x, y, 1, h, col)
  f.rect(x + w - 1, y, 1, h, col)
}

// --- Tête
cosmetic('cap', (f, spec) => {
  const { cx, top } = head(spec)
  f.rect(cx - 6, top - 2, 11, 3, C.capBlue)
  f.rect(cx - 4, top - 3, 7, 1, C.capBlue)
  f.set(cx - 2, top - 2, C.white)
  f.rect(cx + 4, top, 6, 1, C.capDark) // visière vers l'avant (le pet regarde à droite)
})
cosmetic('beanie', (f, spec) => {
  const { cx, top } = head(spec)
  f.rect(cx - 5, top - 3, 11, 1, C.knit)
  f.rect(cx - 6, top - 2, 13, 2, C.knit)
  for (let x = cx - 5; x <= cx + 5; x += 2) f.set(x, top - 2, C.knitDark) // côtes du tricot
  f.rect(cx - 7, top, 15, 2, C.knitDark)
  f.rect(cx - 1, top - 5, 3, 2, C.white) // pompon
  f.set(cx - 4, top - 3, C.light)
})
cosmetic('party-hat', (f, spec) => {
  const { cx, top } = head(spec)
  for (let r = 0; r < 7; r++) {
    const half = Math.floor(r / 2)
    f.rect(cx - half, top - 7 + r, half * 2 + 1, 1, r % 2 ? C.party2 : C.party1)
  }
  f.rect(cx - 1, top - 9, 3, 2, C.gold)
})
cosmetic('cat-ears', (f, spec) => {
  const { cx, top } = head(spec)
  const ear = (x: number): void => {
    for (let r = 0; r < 4; r++) {
      const half = Math.floor(r / 2)
      f.rect(x - half, top - 4 + r, half * 2 + 1, 1, C.fur)
    }
    f.set(x, top - 2, C.furPink)
    f.set(x, top - 1, C.furPink)
  }
  ear(cx - 5)
  ear(cx + 4)
  f.rect(cx - 6, top, 12, 1, C.fur) // serre-tête
})
cosmetic('headphones', (f, spec) => {
  const { cx, top, ey } = head(spec)
  const l = Math.round(spec.cx - spec.rx)
  const r = Math.round(spec.cx + spec.rx) - 1
  f.rect(l + 2, top - 1, r - l - 3, 1, C.key)
  f.rect(l + 1, top, 1, 2, C.key)
  f.rect(r - 1, top, 1, 2, C.key)
  f.rect(l - 1, ey - 1, 3, 5, C.red)
  f.rect(r - 1, ey - 1, 3, 5, C.red)
  f.set(cx, top - 1, C.keyTop)
})
cosmetic('viking', (f, spec) => {
  const { cx, top } = head(spec)
  f.rect(cx - 4, top - 3, 9, 1, C.steel)
  f.rect(cx - 6, top - 2, 13, 2, C.steel)
  f.rect(cx - 7, top, 15, 1, C.steelDark)
  f.set(cx - 3, top - 2, C.white)
  f.rect(cx, top - 3, 1, 3, C.steelDark) // arête
  // Cornes recourbées vers le haut.
  for (const side of [-1, 1]) {
    const x = cx + side * 7
    f.set(x, top - 1, C.horn)
    f.set(x + side, top - 2, C.horn)
    f.set(x + side, top - 3, C.horn)
    f.set(x + side, top - 4, C.horn)
    f.set(x, top - 5, C.horn)
  }
})
cosmetic('propeller', (f, spec, col) => {
  const { cx, top } = head(spec)
  // Calotte en quartiers de couleur.
  f.rect(cx - 5, top - 2, 11, 2, C.red)
  f.rect(cx - 3, top - 3, 7, 1, C.blue)
  f.rect(cx - 2, top - 2, 2, 2, C.gold)
  f.rect(cx + 1, top - 2, 2, 2, C.blue)
  f.rect(cx, top - 5, 1, 2, C.rotor)
  // L'hélice tourne : grande (de face) une frame sur deux, petite (de profil) l'autre.
  if (col % 2 === 0) f.rect(cx - 4, top - 6, 9, 1, C.steel)
  else {
    f.rect(cx - 1, top - 6, 3, 1, C.steelDark)
    f.set(cx - 2, top - 7, C.steel)
    f.set(cx + 2, top - 5, C.steel)
  }
  f.set(cx, top - 6, C.gold)
})
cosmetic('wizard-hat', (f, spec, col) => {
  const { cx, top } = head(spec)
  f.rect(cx - 8, top, 17, 1, C.wizardDark) // bord
  // Cône penché vers l'arrière (à gauche : le pet regarde à droite).
  for (let r = 0; r < 9; r++) {
    const w = Math.max(1, 9 - r)
    const x = cx - Math.floor(w / 2) - Math.floor(r / 3)
    f.rect(x, top - 1 - r, w, 1, r === 1 ? C.gold : C.wizard)
  }
  // Étoiles qui scintillent.
  const twinkle = col % 2 === 0
  f.set(cx - 2, top - 4, twinkle ? C.spark : C.gold)
  f.set(cx + 1, top - 3, twinkle ? C.gold : C.white)
  f.set(cx - 3, top - 7, twinkle ? C.white : C.spark)
})
cosmetic('crown', (f, spec) => {
  const { cx, top } = head(spec)
  f.rect(cx - 4, top - 2, 9, 3, C.gold)
  for (const dx of [-4, 0, 4]) f.rect(cx + dx, top - 4, 1, 2, C.gold)
  f.set(cx, top - 1, C.petal)
  f.rect(cx - 4, top, 9, 1, C.goldDark)
})
cosmetic('halo', (f, spec, col) => {
  const { cx, top } = head(spec)
  // L'auréole flotte (monte et descend d'un pixel) et un reflet en fait le tour.
  const y = top - 5 - (col % 2)
  f.rect(cx - 3, y - 1, 7, 1, C.gold)
  f.rect(cx - 3, y + 1, 7, 1, C.goldDark)
  f.set(cx - 4, y, C.gold)
  f.set(cx + 4, y, C.gold)
  const shine = [cx - 2, cx, cx + 2, cx + 1][col % 4]!
  f.set(shine, y - 1, C.white)
}, false)

// --- Visage
cosmetic('nerd-glasses', (f, spec) => {
  const { fx, ey } = head(spec)
  frameRect(f, fx - 6, ey - 2, 5, 5, C.outline)
  frameRect(f, fx + 1, ey - 2, 5, 5, C.outline)
  f.rect(fx - 1, ey - 1, 2, 1, C.outline)
  f.rect(fx - 9, ey - 1, 3, 1, C.outline)
  f.set(fx - 5, ey - 1, C.white)
  f.set(fx + 2, ey - 1, C.white)
}, false)
cosmetic('shades', (f, spec) => {
  const { fx, ey } = head(spec)
  f.rect(fx - 5, ey - 1, 4, 3, C.lens)
  f.rect(fx + 1, ey - 1, 4, 3, C.lens)
  f.rect(fx - 1, ey, 2, 1, C.lens)
  f.rect(fx - 8, ey, 3, 1, C.lens)
  f.set(fx - 4, ey - 1, C.white)
  f.set(fx + 2, ey - 1, C.white)
})
cosmetic('mustache', (f, spec) => {
  const { fx, ey } = head(spec)
  const y = ey + 3
  f.rect(fx - 3, y, 7, 1, C.brownDark)
  f.rect(fx - 2, y + 1, 2, 1, C.brownDark)
  f.rect(fx + 1, y + 1, 2, 1, C.brownDark)
  f.set(fx - 4, y - 1, C.brownDark) // pointes en crocs
  f.set(fx + 4, y - 1, C.brownDark)
  f.set(fx - 1, y, C.brown)
  f.set(fx + 2, y, C.brown)
}, false)
cosmetic('heart-shades', (f, spec) => {
  const { fx, ey } = head(spec)
  const heartAt = (x: number): void => {
    f.set(x, ey - 1, C.heart)
    f.set(x + 2, ey - 1, C.heart)
    f.rect(x - 1, ey, 5, 1, C.heart)
    f.rect(x, ey + 1, 3, 1, C.heart)
    f.set(x + 1, ey + 2, C.heart)
    f.set(x, ey, C.white)
  }
  heartAt(fx - 4)
  heartAt(fx + 3)
  f.rect(fx - 1, ey, 2, 1, C.redDark)
  f.rect(fx - 8, ey, 3, 1, C.redDark)
})
cosmetic('monocle', (f, spec) => {
  const { fx, ey } = head(spec)
  frameRect(f, fx + 1, ey - 2, 5, 6, C.gold)
  f.set(fx + 2, ey - 1, C.white)
  // Chaînette qui pend jusqu'au cou.
  for (let i = 0; i < 4; i++) f.set(fx + 5 - (i >> 1), ey + 4 + i, i % 2 ? C.goldDark : C.gold)
}, false)
cosmetic('visor', (f, spec, col, anim) => {
  const { fx, ey } = head(spec)
  f.rect(fx - 8, ey - 1, 15, 4, C.cyanDark)
  // Ligne de balayage qui descend dans la visière.
  const n = ANIMS.find((a) => a.name === anim)!.frames.length
  const scan = ey - 1 + Math.floor((col / n) * 4)
  f.rect(fx - 6, scan, 12, 1, C.cyan)
  f.set(fx + 5, ey - 1, C.white)
})

// --- Cou
cosmetic('scarf', (f, spec) => {
  const { neckY } = head(spec)
  // Bande qui suit la largeur du corps à hauteur du cou.
  for (let y = neckY; y < neckY + 2; y++) {
    const span = bodySpan(spec, y)
    if (span) f.rect(span[0], y, span[1] - span[0] + 1, 1, y === neckY ? C.red : C.redDark)
  }
  const tail = Math.round(spec.cx - spec.rx * 0.5)
  f.rect(tail, neckY + 2, 2, 3, C.red)
})
cosmetic('bowtie', (f, spec) => {
  const { fx, neckY } = head(spec)
  const y = neckY + 1
  f.rect(fx - 3, y - 1, 2, 3, C.red)
  f.rect(fx + 2, y - 1, 2, 3, C.red)
  f.rect(fx - 1, y, 3, 1, C.redDark)
})
cosmetic('lanyard', (f, spec) => {
  const { fx, neckY } = head(spec)
  for (let i = 0; i < 3; i++) {
    f.set(fx - 4 + i, neckY + i, C.blue)
    f.set(fx + 3 - i, neckY + i, C.blue)
  }
  f.rect(fx - 2, neckY + 3, 4, 5, C.white)
  f.rect(fx - 2, neckY + 3, 4, 1, C.blue)
  f.set(fx - 1, neckY + 5, C.outline)
  f.set(fx, neckY + 5, C.outline)
  f.rect(fx - 1, neckY + 6, 3, 1, C.featherShade)
}, false)
cosmetic('medal', (f, spec) => {
  const { fx, neckY } = head(spec)
  for (let i = 0; i < 3; i++) {
    f.set(fx - 3 + i, neckY + i, C.red)
    f.set(fx + 2 - i, neckY + i, C.blue)
  }
  f.rect(fx - 2, neckY + 3, 4, 4, C.gold)
  f.rect(fx - 1, neckY + 4, 2, 2, C.goldDark)
  f.set(fx - 2, neckY + 3, C.white)
})
cosmetic('gold-chain', (f, spec) => {
  const { fx, neckY } = head(spec)
  const span = bodySpan(spec, neckY + 1)
  if (span) for (let x = span[0] + 1; x <= span[1] - 1; x++) f.set(x, neckY + 1 + (Math.abs(x - fx) < 4 ? 1 : 0), x % 2 ? C.gold : C.goldDark)
  f.rect(fx - 1, neckY + 3, 3, 3, C.gold)
  f.set(fx, neckY + 4, C.white)
}, false)

// --- Dos : DERRIÈRE le corps (seul ce qui dépasse se voit). Le dos est à gauche (le pet regarde à droite).
cosmetic('backpack', (f, spec) => {
  const left = Math.round(spec.cx - spec.rx)
  const y = Math.round(spec.cy - spec.ry * 0.3)
  f.rect(left - 5, y - 1, 9, 10, C.capBlue)
  f.rect(left - 5, y - 1, 9, 3, C.capDark) // rabat
  f.rect(left - 4, y + 4, 3, 3, C.party1) // poche
  f.set(left - 3, y + 2, C.gold) // boucle
  f.set(left - 4, y, C.white)
})
cosmetic('cape', (f, spec, col, anim) => {
  const moving = anim === 'walk' || anim === 'panic' || anim === 'fall' || anim === 'drag'
  const flutter = moving ? (col % 2) + 2 : col % 2
  const top = Math.round(spec.cy - spec.ry * 0.5)
  for (let y = top; y <= Math.min(30, Math.round(spec.cy + spec.ry)); y++) {
    const span = bodySpan(spec, Math.min(y, Math.round(spec.cy))) ?? [Math.round(spec.cx - spec.rx), 0]
    const spread = 1 + Math.round((y - top) / 2) + flutter
    // La cape part du dos et s'évase vers le bas ; les plis alternent deux rouges.
    for (let x = span[0] - spread; x <= spec.cx; x++) f.set(x, y, (x + y) % 4 === 0 ? C.redDark : C.red)
  }
})
cosmetic('wings', (f, spec, col, anim) => {
  const flap = anim === 'idle' || anim === 'sit' || anim === 'sleep' || anim === 'type' ? col % 2 : col % 2 ? 2 : -1
  const y0 = Math.round(spec.cy - spec.ry * 0.6) - flap
  const l = Math.round(spec.cx - spec.rx)
  const r = Math.round(spec.cx + spec.rx) - 1
  // Deux ailes en éventail (3 rangées de plumes), une de chaque côté.
  for (const [edge, dir] of [[l, -1], [r, 1]] as const) {
    for (let i = 0; i < 7; i++) {
      const len = 6 - Math.abs(i - 2)
      for (let k = 0; k < len; k++) f.set(edge + dir * (k + 1), y0 + i, k === len - 1 || i === 6 ? C.featherShade : C.feather)
    }
  }
})
cosmetic('jetpack', (f, spec, col, anim) => {
  const left = Math.round(spec.cx - spec.rx)
  const y = Math.round(spec.cy - spec.ry * 0.5)
  f.rect(left - 4, y, 3, 9, C.steel)
  f.rect(left - 1, y + 1, 3, 7, C.steelDark)
  f.set(left - 3, y + 1, C.white)
  f.rect(left - 4, y + 9, 3, 1, C.rotor)
  // Flamme qui vacille (plus grande en vol).
  const big = anim === 'fall' || anim === 'drag' || anim === 'happy' || anim === 'panic'
  const len = (big ? 4 : 2) + (col % 2)
  for (let i = 0; i < len; i++) f.rect(left - 4 + (i > 1 ? 1 : 0), y + 10 + i, i > 1 ? 1 : 3, 1, i === 0 ? C.flameHot : C.flame)
})

for (const [id, { paint, outline }] of Object.entries(COSMETICS)) {
  writeSheet(resolve(petDir, `cosmetics/${id}.png`), (spec, col, anim) => {
    const f = new Frame()
    paint(f, spec, col, anim)
    if (outline) f.outline()
    return f
  })
}

// ---------------------------------------------------------------- skins (couleurs du corps)
// Une skin = le corps complet recoloré, pour CHAQUE stade (la pousse, la fleur et l'étoile restent).
const galaxyStars = (f: Frame, spec: Spec, col: number): void => {
  const pts: Array<[number, number]> = [[-5, -3], [3, -5], [-2, 3], [6, 1], [-7, 2], [1, 5]]
  pts.forEach(([dx, dy], i) => {
    const x = Math.round(spec.cx + (dx * spec.rx) / 10)
    const y = Math.round(spec.cy + (dy * spec.ry) / 10)
    // Les étoiles s'allument à tour de rôle.
    f.onBody(x, y, (i + col) % 3 === 0 ? C.white : C.spark)
  })
}
// Carapaces brillantes (exclusivités des coffres) : un éclat qui glisse sur l'or, des reflets
// holographiques qui défilent d'une frame à l'autre.
const shellPixels = (f: Frame): number[] =>
  [...f.shell].filter((i) => {
    const p = f.px[i]
    return p === C.shell || p === C.shellLight
  })
const goldGlint = (f: Frame, _spec: Spec, col: number): void => {
  const pts = shellPixels(f).sort((a, b) => (a % FW) + Math.floor(a / FW) - ((b % FW) + Math.floor(b / FW)))
  if (pts.length === 0) return
  const i = pts[Math.floor(((col + 0.5) / 4) * pts.length)]!
  const x = i % FW
  const y = Math.floor(i / FW)
  f.onBody(x, y, C.white)
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) if (f.shell.has((y + dy) * FW + x + dx)) f.onBody(x + dx, y + dy, [255, 244, 176, 255])
}
const HOLO: RGBA[] = [
  [150, 220, 255, 255],
  [196, 170, 255, 255],
  [255, 170, 220, 255],
  [255, 230, 170, 255],
  [170, 255, 214, 255]
]
const holoBands = (f: Frame, _spec: Spec, col: number): void => {
  for (const i of shellPixels(f)) {
    const x = i % FW
    const y = Math.floor(i / FW)
    f.px[i] = HOLO[Math.floor((x + y + col * 3) / 3) % HOLO.length]!
  }
}
const SKINS: Array<{ id: string; palette: Partial<Record<keyof typeof BASE, RGBA>>; extra?: (f: Frame, spec: Spec, col: number) => void }> = [
  { id: 'mint', palette: { shell: [44, 132, 118, 255], shellLight: [80, 172, 150, 255], seam: [20, 70, 64, 255], spot: [204, 250, 230, 255], body: [130, 222, 180, 255], shade: [82, 180, 140, 255], light: [196, 246, 220, 255], belly: [222, 252, 236, 255], foot: [60, 150, 116, 255] } },
  { id: 'ocean', palette: { shell: [42, 72, 164, 255], shellLight: [74, 112, 204, 255], seam: [20, 32, 92, 255], spot: [214, 232, 255, 255], body: [110, 170, 255, 255], shade: [70, 124, 222, 255], light: [176, 212, 255, 255], belly: [214, 232, 255, 255], foot: [52, 96, 190, 255] } },
  { id: 'berry', palette: { shell: [120, 40, 140, 255], shellLight: [160, 82, 182, 255], seam: [66, 20, 82, 255], spot: [242, 200, 252, 255], body: [196, 120, 232, 255], shade: [150, 80, 196, 255], light: [228, 186, 250, 255], belly: [242, 220, 252, 255], foot: [120, 60, 168, 255] } },
  {
    id: 'midnight',
    palette: { shell: [34, 32, 66, 255], shellLight: [66, 64, 112, 255], seam: [16, 14, 36, 255], spot: [255, 236, 140, 255], body: [72, 78, 128, 255], shade: [50, 52, 96, 255], light: [118, 126, 180, 255], belly: [142, 150, 200, 255], foot: [36, 38, 74, 255], eye: [255, 236, 140, 255], cheek: [255, 120, 170, 255], mouth: [255, 200, 220, 255] }
  },
  {
    id: 'galaxy',
    palette: { shell: [40, 18, 92, 255], shellLight: [82, 50, 152, 255], seam: [20, 8, 50, 255], spot: [255, 232, 110, 255], body: [92, 52, 168, 255], shade: [62, 32, 124, 255], light: [148, 100, 220, 255], belly: [124, 84, 204, 255], foot: [48, 24, 96, 255], cheek: [255, 120, 200, 255] },
    extra: galaxyStars
  },
  {
    id: 'gold-shell',
    palette: { shell: [226, 168, 38, 255], shellLight: [255, 218, 96, 255], seam: [140, 90, 18, 255], spot: [255, 246, 200, 255], body: [255, 222, 168, 255], shade: [232, 178, 110, 255], light: [255, 240, 206, 255], belly: [255, 248, 228, 255], foot: [190, 130, 64, 255] },
    extra: goldGlint
  },
  {
    id: 'holo-shell',
    palette: { shell: [170, 200, 255, 255], shellLight: [220, 230, 255, 255], seam: [96, 92, 170, 255], spot: [255, 255, 255, 255] },
    extra: holoBands
  }
]
const STAGE_EXTRAS: Record<number, ((f: Frame, spec: Spec) => void) | null> = { 1: null, 2: sprout, 3: flower, 4: star }
for (const skin of SKINS) {
  C = { ...BASE, ...skin.palette }
  for (let stage = 1; stage <= 4; stage++) {
    stageExtra = STAGE_EXTRAS[stage] ?? null
    writeSheet(resolve(petDir, `skins/${skin.id}-${stage}.png`), (spec, col) => {
      const f = draw(spec)
      skin.extra?.(f, spec, col)
      return f
    })
  }
}
C = BASE
stageExtra = null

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
  { f: draw({ cx: 16, cy: 19.5, rx: 13, ry: 11.5, eyes: 'open', face: 1 }), ox: 0, oy: 0 }
])
