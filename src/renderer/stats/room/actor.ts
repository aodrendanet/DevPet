// Le pet dans sa pièce : il se promène, s'assoit, dort dans son lit la nuit, tape au clavier quand
// tu codes, et réagit aux caresses. Purement décoratif : rien ici ne touche à la partie.
import manifest from '@assets/pets/default/spritesheet.json'
import { FLOOR, ROOM_H, ROOM_W, depthOf, furnitureById } from '@game/furniture'
import type { PlacedItem } from '@shared/room'
import { Trail, auraCells } from '@pet/ambient'
import { petLayerUrls } from '../PetPreview'
import { imageOf } from './draw'

type Anim = keyof typeof manifest.animations
const FRAME = manifest.frameWidth
const SPEED = 17
const MIN_Y = FLOOR + 9
const MAX_Y = ROOM_H - 2
const MARGIN = 14

export interface PetLook {
  stage: number
  cosmetics: readonly string[]
  aura: string | null
  trail: string | null
}

export interface ActorWorld {
  items: readonly PlacedItem[]
  /** C'est l'heure de dormir. */
  night: boolean
  coding: boolean
}

const rand = (min: number, max: number): number => min + Math.random() * (max - min)

export class PetActor {
  /** Position des pieds. */
  y = 84
  private dir = 1
  private anim: Anim = 'idle'
  private animTime = 0
  /** Temps restant dans l'état courant (s). */
  private left = 2
  private target: { x: number; y: number; then: Anim; bed?: PlacedItem } | null = null
  private bed: PlacedItem | null = null
  /** Cœurs d'une caresse. */
  private particles: Array<{ x: number; y: number; age: number; life: number }> = []
  private readonly trail = new Trail()

  constructor(public x = 70) {}

  look: PetLook = { stage: 1, cosmetics: [], aura: null, trail: null }

  get depth(): number {
    return this.bed ? depthOf(this.bed) + 0.6 : this.y
  }

  private play(anim: Anim, seconds: number): void {
    if (anim !== this.anim) this.animTime = 0
    this.anim = anim
    this.left = seconds
  }

  /** Caresse : le pet sourit et des cœurs montent. */
  pet(): void {
    this.target = null
    this.play('happy', 1.6)
    for (let i = 0; i < 4; i++)
      this.particles.push({ x: this.x + rand(-12, 10), y: this.y - 22 + rand(-4, 4), age: -i * 0.15, life: 1.3 })
  }

  contains(x: number, y: number): boolean {
    return Math.abs(x - this.x) <= 12 && y <= this.y && y >= this.y - 26
  }

  update(dt: number, world: ActorWorld): void {
    this.animTime += dt
    this.left -= dt
    for (const p of this.particles) p.age += dt
    this.particles = this.particles.filter((p) => p.age < p.life)

    // Le lit a été déplacé ou rangé pendant la sieste : on se lève.
    // (le plan est recopié à chaque envoi du main : on compare les places, pas les objets)
    const bed = this.bed
    if (bed && !world.items.some((it) => it.id === bed.id && it.x === bed.x && it.y === bed.y && !it.flip === !bed.flip)) this.leaveBed()

    if (this.target) this.walk(dt)
    else if (this.left <= 0) this.decide(world)

    this.trail.update(dt, this.look.trail, this.anim === 'walk', this.x - FRAME / 2, this.y - FRAME)
  }

  private leaveBed(): void {
    this.bed = null
    this.y = Math.min(MAX_Y, Math.max(MIN_Y, this.y + 8))
    this.play('idle', 1)
  }

  private walk(dt: number): void {
    const to = this.target!
    const dx = to.x - this.x
    const dy = to.y - this.y
    const distance = Math.hypot(dx, dy)
    const step = SPEED * dt
    if (distance <= step) {
      this.x = to.x
      this.y = to.y
      this.target = null
      this.bed = to.bed ?? null
      this.play(to.then, to.then === 'sleep' ? 60 : rand(3, 7))
      return
    }
    if (Math.abs(dx) > 1) this.dir = dx > 0 ? 1 : -1
    this.x += (dx / distance) * step
    this.y += (dy / distance) * step
    if (this.anim !== 'walk') this.play('walk', Infinity)
  }

  private decide({ items, night, coding }: ActorWorld): void {
    const find = (test: (it: PlacedItem) => boolean): PlacedItem | undefined => items.find(test)
    if (coding) {
      // Devant l'ordinateur s'il y en a un, sinon sur place.
      const screen = find((it) => it.id === 'computer') ?? find((it) => it.id === 'desk')
      const def = screen && furnitureById(screen.id)
      if (screen && def) {
        const x = this.clampX(screen.x + def.w / 2)
        if (Math.abs(this.x - x) > 3 || this.bed) {
          this.bed = null
          this.target = { x, y: 86, then: 'type' }
          return
        }
      }
      if (this.bed) this.leaveBed()
      this.play('type', 5)
      return
    }
    if (night) {
      if (this.bed) return this.play('sleep', 60)
      // Le plus beau lit de la pièce.
      const price = (it: PlacedItem): number => furnitureById(it.id)!.price
      const bed = items.filter((it) => furnitureById(it.id)?.bed).sort((a, b) => price(b) - price(a))[0]
      const spot = bed && furnitureById(bed.id)!
      if (bed && spot) {
        const bx = bed.flip ? spot.w - spot.bed!.x : spot.bed!.x
        this.target = { x: bed.x + bx, y: bed.y + spot.bed!.y, then: 'sleep', bed }
      } else this.play('sleep', 60)
      return
    }
    if (this.bed) return this.leaveBed()
    const roll = Math.random()
    if (roll < 0.6 && this.anim !== 'walk')
      this.target = { x: this.clampX(rand(MARGIN, ROOM_W - MARGIN)), y: rand(MIN_Y + 4, MAX_Y), then: Math.random() < 0.3 ? 'sit' : 'idle' }
    else this.play(roll < 0.85 ? 'idle' : 'sit', rand(2, 5))
  }

  private clampX(x: number): number {
    return Math.min(ROOM_W - MARGIN, Math.max(MARGIN, x))
  }

  draw(ctx: CanvasRenderingContext2D, t: number): void {
    const left = Math.round(this.x) - FRAME / 2
    const top = Math.round(this.y) - FRAME
    // Ombre au sol.
    if (!this.bed) {
      ctx.globalAlpha = 0.25
      ctx.fillStyle = '#0a1715'
      ctx.fillRect(left + 7, top + 31, 18, 2)
      ctx.fillRect(left + 9, top + 33, 14, 1)
      ctx.globalAlpha = 1
    }
    const cells = [
      ...this.trail.cells(0, 0),
      ...(this.look.aura ? auraCells(this.look.aura, t).map((c) => ({ ...c, x: c.x + left, y: c.y + top })) : [])
    ]
    for (const c of cells) {
      ctx.globalAlpha = c.alpha
      ctx.fillStyle = c.color
      ctx.fillRect(Math.round(c.x), Math.round(c.y), c.w, c.h)
    }
    ctx.globalAlpha = 1

    const a = manifest.animations[this.anim]
    const n = Math.floor(this.animTime * a.fps)
    const frame = a.loop ? n % a.frames : Math.min(n, a.frames - 1)
    ctx.save()
    if (this.dir < 0) {
      ctx.translate(left * 2 + FRAME, 0)
      ctx.scale(-1, 1)
    }
    for (const url of petLayerUrls(this.look.stage, this.look.cosmetics)) {
      const img = imageOf(url)
      if (img) ctx.drawImage(img, frame * FRAME, a.row * FRAME, FRAME, FRAME, left, top, FRAME, FRAME)
    }
    ctx.restore()
  }

  /** Cœurs : dessinés par-dessus la nuit, pour rester bien visibles. */
  drawParticles(ctx: CanvasRenderingContext2D): void {
    for (const p of this.particles) {
      if (p.age < 0) continue
      const k = p.age / p.life
      const x = Math.round(p.x + Math.sin(p.age * 4) * 1.5)
      const y = Math.round(p.y - k * 12)
      ctx.globalAlpha = k > 0.7 ? (1 - k) / 0.3 : 1
      ctx.fillStyle = '#ff6f8f'
      ctx.fillRect(x, y, 2, 2)
      ctx.fillRect(x + 3, y, 2, 2)
      ctx.fillRect(x, y + 1, 5, 2)
      ctx.fillRect(x + 1, y + 3, 3, 1)
      ctx.fillRect(x + 2, y + 4, 1, 1)
    }
    ctx.globalAlpha = 1
  }
}
