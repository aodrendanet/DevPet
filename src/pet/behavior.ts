// Machine à états du pet (Phase 1). Module PUR : pas de DOM, pas de temps réel, hasard injecté.
//
//            ┌──────── timer ───────┐
//            ▼                      │
//   idle ──► walk ──► idle ──► sit ─┘        (choix aléatoires, durées aléatoires)
//    ▲
//    │   n'importe quel état ── grab() ──► dragged ── release() ──► falling ──► (landing) ──► idle
//
// L'état est un objet mutable modifié en place (zéro allocation par frame). Le rendu, lui,
// ne fait que LIRE cet état pour choisir l'animation et la position.
import { type Arena, type Body, floorY, maxX, stepFalling } from './physics'

export type PetStateName = 'idle' | 'walk' | 'sit' | 'dragged' | 'falling' | 'landing'
export type AnimationName = 'idle' | 'walk' | 'sit' | 'drag' | 'fall' | 'land'

/** Source de hasard dans [0, 1[ (Math.random en prod, suite fixe dans les tests). */
export type Rng = () => number

export interface PetModel {
  state: PetStateName
  /** Secondes restantes dans l'état courant (idle/walk/sit/landing). */
  timer: number
  /** Sens du regard : 1 = droite, -1 = gauche. */
  dir: 1 | -1
  body: Body
}

export interface World extends Arena {
  walkSpeed: number
}

/** Durées [min, max] en secondes pour chaque état automatique. */
export const DURATIONS = {
  idle: [1.5, 4],
  walk: [2, 6],
  sit: [4, 10],
  landing: [0.25, 0.25]
} as const

/** Impact vertical (px/s) au-delà duquel le pet "s'écrase" (animation d'atterrissage). */
export const HARD_LANDING_SPEED = 600
/** Pas de temps max (s) pour la physique de chute. */
export const MAX_PHYSICS_STEP = 1 / 120

const between = (rng: Rng, [min, max]: readonly [number, number]): number => min + (max - min) * rng()

function enter(pet: PetModel, state: PetStateName, rng: Rng): void {
  pet.state = state
  if (state === 'idle' || state === 'walk' || state === 'sit' || state === 'landing') {
    pet.timer = between(rng, DURATIONS[state])
  } else {
    pet.timer = 0
  }
  // Changement de direction au hasard au début de chaque marche.
  if (state === 'walk') pet.dir = rng() < 0.5 ? -1 : 1
}

export function createPet(world: World, rng: Rng): PetModel {
  const pet: PetModel = {
    state: 'idle',
    timer: 0,
    dir: 1,
    body: { x: maxX(world) * rng(), y: floorY(world), vx: 0, vy: 0 }
  }
  enter(pet, 'idle', rng)
  return pet
}

/** Après la fin de idle : on choisit la suite (60 % marcher, 25 % s'asseoir, 15 % rester). */
function pickAfterIdle(rng: Rng): PetStateName {
  const r = rng()
  if (r < 0.6) return 'walk'
  if (r < 0.85) return 'sit'
  return 'idle'
}

export function update(pet: PetModel, dt: number, world: World, rng: Rng): void {
  const b = pet.body
  const floor = floorY(world)

  // Robustesse : si l'écran a changé (résolution, barre des tâches), le pet peut se retrouver
  // en l'air ou sous le sol. On le recale avant toute logique.
  if (pet.state !== 'dragged' && pet.state !== 'falling') {
    b.x = Math.min(Math.max(b.x, 0), maxX(world))
    if (b.y > floor) b.y = floor
    else if (b.y < floor - 0.5) {
      b.vx = 0
      b.vy = 0
      pet.state = 'falling'
    }
  }

  switch (pet.state) {
    case 'idle':
    case 'sit':
    case 'landing':
      pet.timer -= dt
      if (pet.timer <= 0) enter(pet, pet.state === 'idle' ? pickAfterIdle(rng) : 'idle', rng)
      break

    case 'walk': {
      b.x += pet.dir * world.walkSpeed * dt
      // Demi-tour aux bords de l'écran.
      const right = maxX(world)
      if (b.x <= 0) {
        b.x = 0
        pet.dir = 1
      } else if (b.x >= right) {
        b.x = right
        pet.dir = -1
      }
      pet.timer -= dt
      if (pet.timer <= 0) enter(pet, 'idle', rng)
      break
    }

    case 'falling': {
      // Le pet regarde dans le sens où il vole.
      if (Math.abs(b.vx) > 50) pet.dir = b.vx > 0 ? 1 : -1
      // Sous-pas fixes : si la boucle a dormi (gros dt), on n'intègre pas 1 s de chute d'un coup.
      let remaining = dt
      while (remaining > 0 && pet.state === 'falling') {
        const h = Math.min(remaining, MAX_PHYSICS_STEP)
        remaining -= h
        const impact = stepFalling(b, h, world)
        if (impact !== null) enter(pet, impact > HARD_LANDING_SPEED ? 'landing' : 'idle', rng)
      }
      break
    }

    case 'dragged':
      // La position est pilotée par la souris (dragTo), rien à faire ici.
      break
  }
}

export function grab(pet: PetModel): void {
  pet.state = 'dragged'
  pet.timer = 0
  pet.body.vx = 0
  pet.body.vy = 0
}

/** Déplace le pet pendant le drag, sans le laisser sortir de l'overlay. */
export function dragTo(pet: PetModel, x: number, y: number, world: World): void {
  if (pet.state !== 'dragged') return
  pet.body.x = Math.min(Math.max(x, 0), maxX(world))
  pet.body.y = Math.min(Math.max(y, 0), floorY(world))
}

export function release(pet: PetModel, vx: number, vy: number): void {
  if (pet.state !== 'dragged') return
  pet.state = 'falling'
  pet.body.vx = vx
  pet.body.vy = vy
}

/** Le pet bouge-t-il ? */
export function isMoving(pet: PetModel): boolean {
  return pet.state === 'walk' || pet.state === 'falling' || pet.state === 'dragged'
}

/**
 * Cadence de la marche : le pet avance PAR PAS, comme un pet pixel art classique. Chaque pas
 * déplace la fenêtre ; 12 pas/s suffisent visuellement (l'animation de marche est à 8 fps) et
 * coûtent 5× moins qu'une glisse à 60 fps.
 */
export const WALK_STEP_FPS = 12

/**
 * Quand la boucle doit-elle rappeler `update` ? (voir loop.ts)
 *  - drag / chute : à chaque rafraîchissement d'écran ('frame'), pour suivre la souris et la gravité ;
 *  - marche : au prochain pas (ou plus tôt si la frame d'animation ou l'état change avant) ;
 *  - immobile : seulement à la prochaine frame d'animation ou à la fin de l'état.
 */
export function nextWake(pet: PetModel, msUntilNextAnimFrame: number): 'frame' | number {
  if (pet.state === 'dragged' || pet.state === 'falling') return 'frame'
  const untilStateEnd = Math.max(0, pet.timer) * 1000
  const wake = Math.min(msUntilNextAnimFrame, untilStateEnd)
  return pet.state === 'walk' ? Math.min(wake, 1000 / WALK_STEP_FPS) : wake
}

const ANIMATIONS: Record<PetStateName, AnimationName> = {
  idle: 'idle',
  walk: 'walk',
  sit: 'sit',
  dragged: 'drag',
  falling: 'fall',
  landing: 'land'
}

/** Association état → nom d'animation dans la spritesheet. */
export const animationFor = (state: PetStateName): AnimationName => ANIMATIONS[state]
