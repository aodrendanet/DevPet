// Effets de récompense dessinés au-dessus du pet, dans sa fenêtre : pièces qui jaillissent,
// "+12", "LEVEL UP!", confettis, onde d'évolution.
//
// Légèreté : un canvas à part (le canvas du pet n'est jamais redessiné pour ça) et une boucle
// requestAnimationFrame qui ne tourne QUE pendant un effet (1 à 2 s), puis s'arrête d'elle-même :
// au repos, zéro travail. Tout est dessiné en carrés de la taille d'un pixel du sprite, pour
// rester dans le style pixel art du pet.
import type { TreatKind } from '@shared/friends'
import type { PetFx } from '@shared/game'
import { wrap } from '@game/chatter'
import { GLYPH_H, GLYPH_W, glyph, textWidth } from './pixel-font'

type RGB = string
const GOLD = '#ffce40'
const GOLD_LIGHT = '#fff1a8'
const GOLD_DARK = '#c88e1e'
const OUTLINE = '#2e2244'
const WHITE = '#ffffff'
const CONFETTI = ['#ff6b8b', '#6bd4ff', '#ffd34d', '#8ff0a4', '#c592ff', '#ff9f4d']
const FLAMES = ['#ff8c28', '#ffec78', '#ff5a3c']
/** Couleurs des confettis selon la rareté (la 1re sert aussi pour le texte). */
const RARITY_FX = {
  common: ['#d8e6df', '#9fb8ad', '#ffffff'],
  rare: ['#6bd4ff', '#a6ecff', '#3a8fd8'],
  epic: ['#d29bff', '#ff8fd8', '#9c6bff'],
  legendary: ['#ffd23f', '#ff9a3c', '#fff1a8', '#e2583e']
} as const

const TREAT_FX: Record<TreatKind, { text: string; colors: readonly string[] }> = {
  heart: { text: 'LOVE!', colors: ['#ff8fb1', '#e2583e', '#ffd9e4'] },
  coffee: { text: 'COFFEE!', colors: ['#d9a066', '#a8703f', '#fff8e8'] },
  cookie: { text: 'COOKIE!', colors: ['#ffc878', '#a8703f', '#6b4426'] },
  flower: { text: 'FLOWER!', colors: ['#ff8fb1', '#7cc35a', '#ffd23f'] },
  star: { text: 'STAR!', colors: ['#ffd23f', '#fff1a8', '#ff9a3c'] }
}

interface Particle {
  kind: 'coin' | 'spark' | 'confetti' | 'ring' | 'text' | 'heart'
  /** Position en unités de sprite, relative au coin haut-gauche de la fenêtre. */
  x: number
  y: number
  vx: number
  vy: number
  /** Gravité (unités/s²). */
  g: number
  age: number
  life: number
  /** Délai avant apparition (s). */
  delay: number
  color: RGB
  w: number
  h: number
  text: string
}

export interface FxAnchor {
  /** Coin haut-gauche du pet dans la fenêtre, et sa taille (pixels CSS). */
  x: number
  y: number
  width: number
  height: number
}

/** Durée d'une bulle de dialogue (ms). */
const BUBBLE_MS = 3800

export class FxLayer {
  private readonly ctx: CanvasRenderingContext2D
  private particles: Particle[] = []
  /** Bulle affichée, et phrase qui attend la fin d'un effet. */
  private bubble: string[] | null = null
  private queued: string | null = null
  private bubbleTimer: ReturnType<typeof setTimeout> | null = null
  private raf = 0
  private last = 0
  private dpr = 1
  /** Taille d'un pixel de sprite en pixels PHYSIQUES (entier). */
  private px = 1
  private anchor: FxAnchor = { x: 0, y: 0, width: 32, height: 32 }

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly random: () => number = Math.random
  ) {
    const ctx = canvas.getContext('2d', { alpha: true })
    if (!ctx) throw new Error('Canvas 2D indisponible')
    this.ctx = ctx
  }

  /** Taille de la fenêtre (CSS), densité, taille d'un pixel de sprite (physique) et place du pet. */
  resize(cssWidth: number, cssHeight: number, dpr: number, spritePixel: number, anchor: FxAnchor): void {
    this.dpr = dpr
    this.px = Math.max(1, Math.round(spritePixel))
    this.anchor = { ...anchor }
    this.canvas.width = Math.round(cssWidth * dpr)
    this.canvas.height = Math.round(cssHeight * dpr)
    this.canvas.style.width = `${cssWidth}px`
    this.canvas.style.height = `${cssHeight}px`
  }

  get active(): boolean {
    return this.particles.length > 0
  }

  /** Coupe tout (pet masqué). */
  clear(): void {
    this.particles = []
    this.bubble = this.queued = null
    if (this.bubbleTimer) clearTimeout(this.bubbleTimer)
    this.bubbleTimer = null
    if (this.raf) cancelAnimationFrame(this.raf)
    this.raf = 0
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height)
  }

  // ------------------------------------------------------------------ repères (unités de sprite)
  private get unitCss(): number {
    return this.px / this.dpr
  }
  private get widthU(): number {
    return this.canvas.width / this.px
  }
  private get petCenterU(): number {
    return (this.anchor.x + this.anchor.width / 2) / this.unitCss
  }
  private get petTopU(): number {
    return (this.anchor.y + this.anchor.height * 0.3) / this.unitCss
  }
  private get petMidU(): number {
    return (this.anchor.y + this.anchor.height * 0.6) / this.unitCss
  }

  private add(p: Partial<Particle> & Pick<Particle, 'kind' | 'x' | 'y' | 'life'>): void {
    this.particles.push({ vx: 0, vy: 0, g: 0, age: 0, delay: 0, color: WHITE, w: 1, h: 1, text: '', ...p })
  }
  private rand(min: number, max: number): number {
    return min + this.random() * (max - min)
  }

  private burst(n: number, kind: 'confetti' | 'spark' | 'coin', speed: number, colors: readonly RGB[], delay = 0): void {
    for (let i = 0; i < n; i++) {
      const angle = this.rand(-Math.PI * 0.95, -Math.PI * 0.05) // vers le haut, en éventail
      const v = this.rand(speed * 0.55, speed)
      const flat = this.random() < 0.5
      this.add({
        kind,
        x: this.petCenterU + this.rand(-3, 3),
        y: this.petTopU,
        vx: Math.cos(angle) * v,
        vy: Math.sin(angle) * v,
        g: kind === 'spark' ? 30 : 110,
        life: kind === 'spark' ? this.rand(0.5, 0.9) : this.rand(1.1, 1.7),
        delay: delay + this.rand(0, 0.15),
        color: colors[Math.floor(this.random() * colors.length)]!,
        w: flat ? 2 : 1,
        h: flat ? 1 : 2
      })
    }
  }

  private sparkleAround(n: number, delay = 0): void {
    for (let i = 0; i < n; i++) {
      this.add({
        kind: 'spark',
        x: this.petCenterU + this.rand(-14, 14),
        y: this.petMidU + this.rand(-14, 8),
        vy: -4,
        life: this.rand(0.5, 0.9),
        delay: delay + this.rand(0, 0.8),
        color: this.random() < 0.5 ? WHITE : GOLD_LIGHT
      })
    }
  }

  /** Texte qui monte doucement ; jamais plus haut que le bord de la fenêtre. */
  private text(text: string, y: number, color: RGB, delay = 0, life = 1.6): void {
    const rise = 6 * life
    this.add({ kind: 'text', text, x: this.petCenterU, y: Math.max(y, 2 + rise * 0.5), vy: -rise * 0.5 / life, life, delay, color })
  }

  /** Lance un effet (les effets se cumulent). */
  play(fx: PetFx): void {
    const top = this.petTopU
    switch (fx.kind) {
      case 'coins':
        this.text(`+${fx.amount}`, top - 15, GOLD)
        this.burst(Math.min(6, 2 + Math.floor(fx.amount / 10)), 'coin', 45, [GOLD])
        break
      case 'level-up':
        // Deux lignes montent ensemble : il faut plus d'une hauteur de lettre entre elles.
        this.text('LEVEL UP!', 4, GOLD_LIGHT, 0, 2)
        this.text(`LV ${fx.level}`, 17, WHITE, 0.25, 1.8)
        this.burst(26, 'confetti', 70, CONFETTI)
        this.burst(8, 'spark', 45, [WHITE, GOLD_LIGHT])
        break
      case 'evolve':
        for (const d of [0, 0.25, 0.5]) this.add({ kind: 'ring', x: this.petCenterU, y: this.petMidU, life: 0.8, delay: d, color: d === 0.25 ? GOLD_LIGHT : WHITE })
        this.text('EVOLVED!', 4, '#ffb3f0', 0.2, 2.2)
        this.burst(36, 'confetti', 80, CONFETTI, 0.2)
        this.sparkleAround(14)
        break
      case 'achievement':
        this.text('ACHIEVEMENT', 4, '#9ff0b0', 0, 2)
        this.text(`+${fx.reward}`, 17, GOLD, 0.3, 1.8)
        this.burst(4, 'coin', 55, [GOLD], 0.3)
        this.sparkleAround(8)
        break
      case 'purchase':
        this.text('NEW!', top - 9, '#9fe4ff', 0, 1.6)
        this.burst(18, 'confetti', 65, CONFETTI)
        this.sparkleAround(10)
        break
      case 'streak':
        this.text(`${fx.days} DAY STREAK`, 4, '#ffb070', 0, 2)
        this.burst(20, 'confetti', 65, FLAMES)
        break
      case 'quest':
        this.text('QUEST DONE', 4, '#9fe4ff', 0, 2)
        this.text(`+${fx.reward}`, 17, GOLD, 0.3, 1.8)
        this.burst(5, 'coin', 55, [GOLD], 0.3)
        this.sparkleAround(8)
        break
      case 'treat':
        // Attention d'un ami : le mot, et une pluie de la bonne couleur.
        this.text(TREAT_FX[fx.treat].text, top - 9, TREAT_FX[fx.treat].colors[0]!, 0, 2)
        this.burst(18, 'confetti', 60, TREAT_FX[fx.treat].colors)
        this.sparkleAround(8)
        break
      case 'bloom':
        this.text('IN BLOOM!', top - 9, '#ffb3d0', 0, 2)
        this.burst(24, 'confetti', 60, ['#ff8fb1', '#fff8e8', '#7cc35a', '#ffd23f'])
        this.sparkleAround(10)
        break
      case 'pet':
        for (let i = 0; i < 4; i++)
          this.add({
            kind: 'heart',
            x: this.petCenterU + this.rand(-12, 10),
            y: this.petTopU + this.rand(-2, 6),
            vy: -12,
            life: 1.1,
            delay: i * 0.12,
            color: '#ff6f8f'
          })
        break
      case 'say':
        this.say(fx.text)
        return
      case 'chest': {
        // Coffre ouvert dans la boutique : le pet fête la trouvaille, plus fort si elle est rare.
        const colors = RARITY_FX[fx.rarity]
        const big = fx.rarity === 'epic' || fx.rarity === 'legendary'
        this.text(fx.rarity === 'legendary' ? 'LEGENDARY!' : fx.rarity === 'epic' ? 'EPIC!' : 'NEW!', top - 9, colors[0]!, 0, 1.8)
        this.burst(big ? 34 : 18, 'confetti', big ? 80 : 65, colors)
        this.sparkleAround(big ? 16 : 8)
        if (fx.rarity === 'legendary') this.add({ kind: 'ring', x: this.petCenterU, y: this.petMidU, life: 0.8, color: colors[0]! })
        break
      }
    }
    this.start()
  }

  /**
   * Bulle de dialogue : dessinée une fois, effacée une fois, sans boucle entre les deux. Si un effet
   * est en cours, elle attend qu'il finisse (les textes se recouvriraient).
   */
  private say(text: string): void {
    if (this.particles.length > 0) {
      this.queued = text
      return
    }
    this.queued = null
    this.bubble = wrap(text)
    if (this.bubbleTimer) clearTimeout(this.bubbleTimer)
    this.bubbleTimer = setTimeout(() => {
      this.bubble = this.bubbleTimer = null
      this.render()
    }, BUBBLE_MS)
    this.render()
  }

  private drawBubble(lines: readonly string[]): void {
    const w = Math.max(...lines.map(textWidth)) + 8
    const h = lines.length * (GLYPH_H + 2) + 5
    const tip = Math.round(this.anchor.y / this.unitCss) + 2
    const x = Math.round(this.petCenterU - w / 2)
    const y = Math.max(1, tip - h - 3)
    // Coins coupés : un cadre plein, puis le fond plus petit d'un pixel.
    for (const [inset, color] of [[0, OUTLINE], [1, '#fff8e8']] as const) {
      this.cell(x + inset, y + 1 + inset, w - inset * 2, h - 2 - inset * 2, color)
      this.cell(x + 1 + inset, y + inset, w - 2 - inset * 2, h - inset * 2, color)
    }
    const cx = Math.round(this.petCenterU)
    for (let i = 0; i < 3; i++) {
      this.cell(cx - 3 + i, y + h - 1 + i, 7 - i * 2, 2, OUTLINE)
      if (i < 2) this.cell(cx - 2 + i, y + h - 1 + i, 5 - i * 2, 1, '#fff8e8')
    }
    lines.forEach((line, row) => {
      const x0 = Math.round(this.petCenterU - textWidth(line) / 2)
      for (let i = 0; i < line.length; i++) {
        const g = glyph(line[i]!)
        for (let j = 0; j < GLYPH_W * GLYPH_H; j++)
          if (g[j]) this.cell(x0 + i * (GLYPH_W + 1) + (j % GLYPH_W), y + 4 + row * (GLYPH_H + 2) + Math.floor(j / GLYPH_W), 1, 1, OUTLINE)
      }
    })
  }

  private start(): void {
    if (this.raf) return
    this.last = performance.now()
    this.raf = requestAnimationFrame(this.frame)
  }

  private readonly frame = (now: number): void => {
    const dt = Math.min(0.05, (now - this.last) / 1000)
    this.last = now
    // Mise à jour, et retrait des particules mortes (compactage sur place : pas de nouveau tableau).
    let n = 0
    for (const p of this.particles) {
      if (p.delay > 0) p.delay -= dt
      else {
        p.age += dt
        p.vy += p.g * dt
        if (p.kind === 'confetti') p.vx *= 1 - 1.5 * dt // les confettis freinent et flottent
        p.x += p.vx * dt
        p.y += p.vy * dt
      }
      if (p.age < p.life) this.particles[n++] = p
    }
    this.particles.length = n
    this.render()
    this.raf = n > 0 ? requestAnimationFrame(this.frame) : 0
    if (n === 0 && this.queued) this.say(this.queued)
  }

  private render(): void {
    const { ctx } = this
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height)
    for (const p of this.particles) {
      if (p.delay > 0) continue
      const t = p.age / p.life
      ctx.globalAlpha = t > 0.7 ? Math.max(0, (1 - t) / 0.3) : 1 // fondu sur le dernier tiers
      switch (p.kind) {
        case 'coin':
          this.coin(p)
          break
        case 'spark':
          // Scintille : visible une frame sur deux dans la 2e moitié de sa vie.
          if (t < 0.5 || Math.floor(p.age * 16) % 2 === 0) this.spark(p.x, p.y, p.color, t < 0.3 ? 1 : 0)
          break
        case 'confetti':
          // Tourne sur lui-même : alterne horizontal / vertical.
          this.cell(p.x, p.y, Math.floor(p.age * 10) % 2 ? p.h : p.w, Math.floor(p.age * 10) % 2 ? p.w : p.h, p.color)
          break
        case 'ring':
          this.ring(p.x, p.y, 4 + t * 26, p.color)
          break
        case 'heart':
          this.heart(p.x + Math.sin(p.age * 5) * 1.5, p.y, p.color)
          break
        case 'text':
          this.drawText(p.text, p.x, p.y - (t < 0.12 ? (0.12 - t) * -20 : 0), p.color)
          break
      }
    }
    ctx.globalAlpha = 1
    if (this.bubble) this.drawBubble(this.bubble)
  }

  // ------------------------------------------------------------------ primitives pixel art
  /** Rectangle en unités de sprite, calé sur la grille des pixels physiques. */
  private cell(x: number, y: number, w: number, h: number, color: RGB): void {
    this.ctx.fillStyle = color
    this.ctx.fillRect(Math.round(x) * this.px, Math.round(y) * this.px, w * this.px, h * this.px)
  }

  private coin(p: Particle): void {
    // Pièce qui tourne : largeur 4 → 2 → 1 → 2.
    const w = [4, 2, 1, 2][Math.floor(p.age * 12) % 4]!
    const x = Math.round(p.x - w / 2)
    const y = Math.round(p.y)
    this.cell(x - 1, y, w + 2, 4, OUTLINE)
    this.cell(x, y - 1, w, 6, OUTLINE)
    this.cell(x, y, w, 4, GOLD)
    if (w > 1) this.cell(x, y + 3, w, 1, GOLD_DARK)
    this.cell(x, y, 1, 1, GOLD_LIGHT)
  }

  private heart(x: number, y: number, color: RGB): void {
    this.cell(x - 1, y - 1, 4, 5, OUTLINE)
    this.cell(x + 2, y - 1, 4, 5, OUTLINE)
    this.cell(x, y + 3, 5, 2, OUTLINE)
    this.cell(x + 1, y + 5, 3, 1, OUTLINE)
    this.cell(x, y, 2, 1, color)
    this.cell(x + 3, y, 2, 1, color)
    this.cell(x, y + 1, 5, 2, color)
    this.cell(x + 1, y + 3, 3, 1, color)
    this.cell(x + 2, y + 4, 1, 1, color)
    this.cell(x, y, 1, 1, WHITE)
  }

  private spark(x: number, y: number, color: RGB, big: 0 | 1): void {
    this.cell(x, y, 1, 1, color)
    this.cell(x - 1 - big, y, 1 + big, 1, color)
    this.cell(x + 1, y, 1 + big, 1, color)
    this.cell(x, y - 1 - big, 1, 1 + big, color)
    this.cell(x, y + 1, 1, 1 + big, color)
  }

  private ring(cx: number, cy: number, r: number, color: RGB): void {
    const steps = Math.max(12, Math.round(r * 5))
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * Math.PI * 2
      this.cell(cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.8, 1, 1, color)
    }
  }

  private drawText(text: string, cx: number, y: number, color: RGB): void {
    const w = textWidth(text)
    // Centré sur le pet, mais sans sortir de la fenêtre.
    let x = Math.round(cx - w / 2)
    x = Math.max(1, Math.min(x, Math.floor(this.widthU) - w - 1))
    const yy = Math.round(y)
    // Deux passes : contour sombre (lisible sur tout fond), puis les lettres.
    for (const pass of [0, 1]) {
      for (let i = 0; i < text.length; i++) {
        const g = glyph(text[i]!)
        const gx = x + i * (GLYPH_W + 1)
        for (let j = 0; j < GLYPH_W * GLYPH_H; j++) {
          if (!g[j]) continue
          const px = gx + (j % GLYPH_W)
          const py = yy + Math.floor(j / GLYPH_W)
          if (pass === 0) this.cell(px - 1, py - 1, 3, 3, OUTLINE)
          else this.cell(px, py, 1, 1, py - yy < 2 ? color : shade(color))
        }
      }
    }
  }
}

/** Bas des lettres un peu plus sombre (dégradé pixel art). */
const SHADES = new Map<string, string>()
function shade(hex: string): string {
  let s = SHADES.get(hex)
  if (!s) {
    const n = parseInt(hex.slice(1), 16)
    const f = (v: number): string => Math.round(v * 0.82).toString(16).padStart(2, '0')
    s = `#${f(n >> 16)}${f((n >> 8) & 255)}${f(n & 255)}`
    SHADES.set(hex, s)
  }
  return s
}
