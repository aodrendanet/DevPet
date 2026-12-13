// Auras et traînées (exclusivités des coffres). Module PUR : produit des "cellules" (carrés en
// pixels de sprite) que pet/ambient-layer.ts (bureau) et l'aperçu des fenêtres dessinent.
//
// Repères :
//  - aura : relative au coin haut-gauche de la frame du pet (32×32), pieds sur la ligne 31 ;
//  - traînée : coordonnées "monde" en pixels de sprite (les particules restent où elles sont
//    nées pendant que le pet avance), converties par celui qui dessine.
//
// Légèreté : l'aura ne dépend que du temps (aucun état), et n'est redessinée que quand le pet
// l'est déjà (changement de frame) ; la traînée n'existe que pendant la marche et ~1 s après.
import { GLYPH_H, GLYPH_W, glyph } from './pixel-font'

export interface Cell {
  x: number
  y: number
  w: number
  h: number
  color: string
  /** Opacité (1 par défaut). */
  alpha: number
}

/** Images par seconde des auras (leur "temps" avance par crans, comme le pixel art). */
export const AURA_FPS = 6
const FRAME = 32
const CX = 16
const CY = 19
const FEET = 31

const RAINBOW = ['#e2583e', '#ff9a3c', '#ffd23f', '#7cc35a', '#5fb4ff', '#b07cff']

/** Hachage entier simple et stable (motifs pseudo-aléatoires sans état). */
function hash(a: number, b: number): number {
  let h = (a * 374761393 + b * 668265263) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return (h ^ (h >>> 16)) >>> 0
}

const cell = (x: number, y: number, color: string, w = 1, h = 1, alpha = 1): Cell => ({
  x: Math.round(x),
  y: Math.round(y),
  w,
  h,
  color,
  alpha
})

export const AURAS = ['fireflies', 'snowfall', 'pixel-flames', 'rainbow-ring'] as const
export const TRAILS = ['footprints', 'leaf-trail', 'stardust', 'code-trail', 'rainbow-trail'] as const

/** Cellules de l'aura `id` au temps `t` (s). Aura inconnue → aucune cellule. */
export function auraCells(id: string, t: number): Cell[] {
  const phase = Math.floor(t * AURA_FPS)
  const out: Cell[] = []
  switch (id) {
    case 'fireflies':
      // Cinq lucioles en orbite, qui clignotent chacune à son rythme.
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 + phase * 0.22
        const x = CX + Math.cos(a) * 15
        const y = CY - 3 + Math.sin(a) * 9 + ((phase + i) % 4 < 2 ? 0 : -1)
        if ((phase + i * 3) % 9 === 0) continue
        if ((phase + i) % 2 === 0) {
          for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]] as const) out.push(cell(x + dx, y + dy, '#c8f04a', 1, 1, 0.55))
        }
        out.push(cell(x, y, '#fff7a0'))
      }
      break
    case 'snowfall':
      // Flocons qui tombent autour du pet, à deux vitesses, avec un léger balancement.
      for (let i = 0; i < 12; i++) {
        const speed = 1 + (i % 2)
        const x = ((i * 7 + 3) % 42) - 5 + ((phase + i) % 6 < 3 ? 0 : 1)
        const y = ((i * 11 + phase * speed) % 40) - 8
        out.push(cell(x, y, i % 3 === 0 ? '#cfe9ff' : '#fff8e8'))
      }
      break
    case 'pixel-flames':
      // Flammes qui lèchent les flancs et le sol, et quelques braises qui montent.
      for (let i = 0; i < 9; i++) {
        const x = i < 4 ? 1 + i * 2 : i === 4 ? 16 : 22 + (i - 5) * 2 + 1
        const base = i === 4 ? 6 : 9 - Math.abs(i < 4 ? 3 - i : i - 5) * 2
        const h = Math.max(1, base - 3 + (hash(i, phase) % 4))
        for (let j = 0; j < h; j++) {
          const color = j < h * 0.4 ? '#e2583e' : j < h * 0.8 ? '#ff9a3c' : '#ffd23f'
          out.push(cell(x, FEET - j, color, 2, 1))
        }
      }
      for (let i = 0; i < 3; i++) {
        const life = (phase + i * 5) % 14
        out.push(cell(3 + ((hash(i, Math.floor((phase + i * 5) / 14)) % 26) | 0), FEET - 4 - life, '#ffd23f', 1, 1, 1 - life / 14))
      }
      break
    case 'rainbow-ring':
      // Cercle magique au sol, dont les couleurs tournent, et des étincelles qui en montent.
      for (let i = 0; i < 40; i++) {
        const a = (i / 40) * Math.PI * 2
        if (i % 2 === 1) continue
        const color = RAINBOW[(Math.floor((i / 40) * 12) + phase) % RAINBOW.length]!
        out.push(cell(CX + Math.cos(a) * 18, FEET - 0.5 + Math.sin(a) * 3.5, color))
      }
      for (let i = 0; i < 4; i++) {
        const life = (phase + i * 4) % 16
        const x = CX + Math.cos((i / 4) * Math.PI * 2 + 0.6) * 17
        out.push(cell(x, FEET - 2 - life, RAINBOW[(i + phase) % RAINBOW.length]!, 1, 1, 1 - life / 16))
      }
      break
  }
  return out
}

interface Particle {
  x: number
  y: number
  vx: number
  vy: number
  g: number
  age: number
  life: number
  color: string
  w: number
  h: number
  /** Traînée de code : le symbole affiché. */
  glyph: string
  /** Bande arc-en-ciel : une colonne de 6 couleurs. */
  band: boolean
  sway: number
}

const LEAVES = ['#7cc35a', '#5ea94a', '#ffb347', '#d8743a']
const STARS = ['#fff8e8', '#ffd23f', '#a6ecff']
const CODE_COLORS = ['#ff8fb1', '#5fb4ff', '#7cc35a', '#ff9a3c']
const CODE_GLYPHS = ['{', '}', ';', '<', '>', '/']

/** Particules de traînée, en coordonnées monde (pixels de sprite). */
export class Trail {
  private particles: Particle[] = []
  private lastX = NaN
  private travelled = 0
  private spawnAcc = 0
  private step = 0

  constructor(private readonly rng: () => number = Math.random) {}

  /** Des particules sont encore visibles (il faut continuer d'animer). */
  get active(): boolean {
    return this.particles.length > 0
  }

  clear(): void {
    this.particles = []
    this.lastX = NaN
  }

  private rand(min: number, max: number): number {
    return min + this.rng() * (max - min)
  }

  private add(p: Partial<Particle> & Pick<Particle, 'x' | 'y' | 'life' | 'color'>): void {
    this.particles.push({ vx: 0, vy: 0, g: 0, age: 0, w: 1, h: 1, glyph: '', band: false, sway: 0, ...p })
  }

  /**
   * Avance de `dt` secondes. `frameX/frameY` : coin haut-gauche de la frame du pet (monde, pixels
   * de sprite) ; `walking` : le pet marche (seule la marche laisse une traînée).
   */
  update(dt: number, id: string | null, walking: boolean, frameX: number, frameY: number): void {
    const dx = Number.isNaN(this.lastX) ? 0 : frameX - this.lastX
    this.lastX = frameX
    // Les particules vivantes vieillissent ; on retire les mortes (compactage sur place).
    let n = 0
    for (const p of this.particles) {
      p.age += dt
      p.vy += p.g * dt
      p.x += p.vx * dt + (p.sway ? Math.sin(p.age * 7 + p.sway) * p.sway * dt : 0)
      p.y += p.vy * dt
      if (p.age < p.life) this.particles[n++] = p
    }
    this.particles.length = n
    // Une téléportation (fenêtre recalée, pet lâché loin) ne doit pas dessiner une traînée géante.
    if (!id || !walking || dx === 0 || Math.abs(dx) > 12) {
      this.spawnAcc = 0
      return
    }
    const dir = dx > 0 ? 1 : -1
    // Le dos du pet (il regarde dans le sens de la marche) et le sol.
    const backX = frameX + (dir > 0 ? 6 : 25)
    const feetY = frameY + FEET
    this.travelled += Math.abs(dx)
    switch (id) {
      case 'footprints':
        while (this.travelled >= 5) {
          this.travelled -= 5
          this.step++
          this.add({ x: frameX + (dir > 0 ? 10 : 20), y: feetY - (this.step % 2), w: 2, life: 1.6, color: '#3b2a20' })
        }
        break
      case 'rainbow-trail': {
        // Une colonne de 6 couleurs par pixel parcouru : une bande continue derrière le pet.
        const cols = Math.min(12, Math.floor(this.travelled))
        this.travelled -= cols
        for (let i = 0; i < cols; i++) {
          const x = Math.round(backX - dir * i)
          this.add({ x, y: frameY + 15 + (Math.floor(x / 3) % 2), life: 1.1, color: '', band: true })
        }
        break
      }
      default: {
        const rate = id === 'leaf-trail' ? 7 : id === 'stardust' ? 14 : id === 'code-trail' ? 2.5 : 0
        this.spawnAcc += rate * dt
        while (this.spawnAcc >= 1) {
          this.spawnAcc -= 1
          if (id === 'leaf-trail')
            this.add({
              x: backX + this.rand(-1, 1),
              y: frameY + this.rand(16, 26),
              vx: -dir * this.rand(1, 4),
              vy: this.rand(1, 3),
              g: 5,
              sway: this.rand(2, 5),
              w: this.rng() < 0.5 ? 2 : 1,
              life: this.rand(0.8, 1.2),
              color: LEAVES[Math.floor(this.rng() * LEAVES.length)]!
            })
          else if (id === 'stardust')
            this.add({
              x: backX + this.rand(-2, 1),
              y: frameY + this.rand(8, 28),
              vy: -this.rand(1, 4),
              life: this.rand(0.5, 0.9),
              color: STARS[Math.floor(this.rng() * STARS.length)]!,
              // Quelques grosses étoiles en croix.
              w: this.rng() < 0.2 ? 3 : 1
            })
          else if (id === 'code-trail')
            this.add({
              x: backX - dir * 2,
              y: frameY + this.rand(8, 20),
              vy: this.rand(1, 3),
              g: 4,
              life: 1.2,
              color: CODE_COLORS[Math.floor(this.rng() * CODE_COLORS.length)]!,
              glyph: CODE_GLYPHS[Math.floor(this.rng() * CODE_GLYPHS.length)]!
            })
        }
      }
    }
  }

  /** Cellules à dessiner ; `originX/Y` : coin haut-gauche de la zone de dessin (monde). */
  cells(originX: number, originY: number): Cell[] {
    const out: Cell[] = []
    for (const p of this.particles) {
      const t = p.age / p.life
      const alpha = t > 0.6 ? Math.max(0, (1 - t) / 0.4) : 1
      const x = p.x - originX
      const y = p.y - originY
      if (p.band) {
        RAINBOW.forEach((color, i) => out.push(cell(x, y + i, color, 1, 1, alpha)))
      } else if (p.glyph) {
        const g = glyph(p.glyph)
        for (let j = 0; j < GLYPH_W * GLYPH_H; j++)
          if (g[j]) out.push(cell(x + (j % GLYPH_W), y + Math.floor(j / GLYPH_W), p.color, 1, 1, alpha))
      } else if (p.w === 3 && p.h === 1 && p.color !== '#3b2a20') {
        // Étoile en croix.
        out.push(cell(x - 1, y, p.color, 3, 1, alpha), cell(x, y - 1, p.color, 1, 3, alpha))
      } else {
        out.push(cell(x, y, p.color, p.w, p.h, alpha))
      }
    }
    return out
  }
}

/** Taille de la frame du pet (les aperçus en ont besoin pour se caler). */
export const AMBIENT_FRAME = FRAME
