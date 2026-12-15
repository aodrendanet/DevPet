// Machine à états du pet. Module PUR : pas de DOM, pas de temps réel, hasard injecté.
//
//            ┌──────── timer ───────┐
//            ▼                      │
//   idle ──► walk ──► idle ──► sit ─┘        (choix aléatoires, durées aléatoires)
//    ▲
//    │   falling ── sorti de l'écran (World.exit) ──► away ── arrive() ──► falling
//    │   n'importe quel état ── grab() ──► dragged ── release() ──► falling ──► (landing) ──► idle
//
// Par-dessus, l'HUMEUR (envoyée par le main, voir shared/mood.ts) oriente les choix "libres" :
//   coding → type (tape sur son clavier) · focus → marche jusqu'au coin droit puis type
//   sleep → sleep · sad → sad (assis, triste) ou marche lente · normal → comportement ci-dessus
// Et deux RÉACTIONS ponctuelles : happy (saute de joie), panic (court dans tous les sens).
// Un changement d'humeur interrompt tout de suite les états "libres" ; jamais un drag ou une chute.
//
// L'état est un objet mutable modifié en place (zéro allocation par frame). Le rendu, lui,
// ne fait que LIRE cet état pour choisir l'animation et la position.
import type { PetMood, PetReaction } from '@shared/mood'
import type { Arrival, Launch } from '@shared/travel'
import { type Arena, type Body, EXIT_SPEED, GRAVITY, floorY, hasLeft, maxX, stepFalling } from './physics'

export type PetStateName =
  | 'idle'
  | 'walk'
  | 'sit'
  | 'dragged'
  | 'falling'
  | 'landing'
  | 'type'
  | 'sleep'
  | 'sad'
  | 'happy'
  | 'panic'
  | 'away'
export type AnimationName =
  | 'idle'
  | 'walk'
  | 'sit'
  | 'drag'
  | 'fall'
  | 'land'
  | 'type'
  | 'sleep'
  | 'happy'
  | 'sad'
  | 'panic'

/** Source de hasard dans [0, 1[ (Math.random en prod, suite fixe dans les tests). */
export type Rng = () => number

export interface PetModel {
  state: PetStateName
  /** Secondes restantes dans l'état courant (idle/walk/sit/landing). */
  timer: number
  /** Sens du regard : 1 = droite, -1 = gauche. */
  dir: 1 | -1
  body: Body
  mood: PetMood
  /** Destination d'une marche dirigée (focus → coin), null = promenade libre. */
  targetX: number | null
}

export interface World extends Arena {
  walkSpeed: number
}

/** Durées [min, max] en secondes pour chaque état automatique. */
export const DURATIONS = {
  idle: [1.5, 4],
  walk: [2, 6],
  sit: [4, 10],
  landing: [0.25, 0.25],
  // États d'humeur : longs, puis on re-décide (l'humeur a pu changer entre-temps).
  type: [20, 40],
  sleep: [30, 60],
  sad: [6, 12],
  happy: [1.6, 1.6],
  panic: [3, 3]
} as const

/** Vitesse de marche relative selon l'humeur / la réaction. */
export const SPEED_FACTOR = { sad: 0.5, panic: 3 } as const

/** Impact vertical (px/s) au-delà duquel le pet "s'écrase" (animation d'atterrissage). */
export const HARD_LANDING_SPEED = 600
/** Pas de temps max (s) pour la physique de chute. */
export const MAX_PHYSICS_STEP = 1 / 120

const between = (rng: Rng, [min, max]: readonly [number, number]): number => min + (max - min) * rng()

function enter(pet: PetModel, state: PetStateName, rng: Rng): void {
  pet.state = state
  pet.timer = state in DURATIONS ? between(rng, DURATIONS[state as keyof typeof DURATIONS]) : 0
  // Changement de direction au hasard au début de chaque marche libre.
  if ((state === 'walk' && pet.targetX === null) || state === 'panic') pet.dir = rng() < 0.5 ? -1 : 1
}

export function createPet(world: World, rng: Rng, mood: PetMood = 'normal'): PetModel {
  const pet: PetModel = {
    state: 'idle',
    timer: 0,
    dir: 1,
    body: { x: maxX(world) * rng(), y: floorY(world), vx: 0, vy: 0 },
    mood,
    targetX: null
  }
  decide(pet, world, rng)
  return pet
}

/** États où le pet est "libre" : un changement d'humeur peut l'interrompre. */
const FREE_STATES: ReadonlySet<PetStateName> = new Set(['idle', 'walk', 'sit', 'type', 'sleep', 'sad'])

/** Le coin où le pet se met en focus (côté horloge, en bas à droite). */
const focusCorner = (world: World): number => maxX(world)

/** Choisit le prochain état libre selon l'humeur. */
function decide(pet: PetModel, world: World, rng: Rng): void {
  pet.targetX = null
  switch (pet.mood) {
    case 'sleep':
      return enter(pet, 'sleep', rng)
    case 'coding':
      return enter(pet, 'type', rng)
    case 'focus': {
      const corner = focusCorner(world)
      if (Math.abs(pet.body.x - corner) < 1) return enter(pet, 'type', rng)
      pet.targetX = corner
      pet.dir = corner > pet.body.x ? 1 : -1
      return enter(pet, 'walk', rng)
    }
    case 'sad': {
      const r = rng()
      return enter(pet, r < 0.6 ? 'sad' : r < 0.9 ? 'walk' : 'idle', rng)
    }
    case 'normal':
      return enter(pet, 'idle', rng)
  }
}

/** Le main a changé l'humeur : on l'applique tout de suite si le pet est libre. */
export function setMood(pet: PetModel, mood: PetMood, world: World, rng: Rng): void {
  if (mood === pet.mood) return
  pet.mood = mood
  if (FREE_STATES.has(pet.state)) decide(pet, world, rng)
}

/** Réaction ponctuelle (ignorée en plein drag ou en pleine chute). */
export function react(pet: PetModel, reaction: PetReaction, rng: Rng): void {
  if (pet.state === 'dragged' || pet.state === 'falling' || pet.state === 'away') return
  pet.targetX = null
  enter(pet, reaction, rng)
}

/** Après la fin de idle : on choisit la suite (60 % marcher, 25 % s'asseoir, 15 % rester). */
function pickAfterIdle(rng: Rng): PetStateName {
  const r = rng()
  if (r < 0.6) return 'walk'
  if (r < 0.85) return 'sit'
  return 'idle'
}

export function update(pet: PetModel, dt: number, world: World, rng: Rng): void {
  if (pet.state === 'away') return // chez un ami : plus rien à simuler ici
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
      pet.timer -= dt
      if (pet.timer <= 0) {
        // Humeur normale : promenade aléatoire ; sinon l'humeur décide.
        if (pet.mood === 'normal') enter(pet, pickAfterIdle(rng), rng)
        else decide(pet, world, rng)
      }
      break

    case 'sit':
    case 'landing':
    case 'type':
    case 'sleep':
    case 'sad':
    case 'happy':
      pet.timer -= dt
      if (pet.timer <= 0) {
        if (pet.mood === 'normal') enter(pet, 'idle', rng)
        else decide(pet, world, rng)
      }
      break

    case 'walk':
    case 'panic': {
      const speed =
        world.walkSpeed *
        (pet.state === 'panic' ? SPEED_FACTOR.panic : pet.mood === 'sad' ? SPEED_FACTOR.sad : 1)
      const right = maxX(world)
      if (pet.targetX !== null) {
        // Marche dirigée (focus) : on s'arrête pile sur la cible.
        const target = Math.min(Math.max(pet.targetX, 0), right)
        const step = speed * dt
        if (Math.abs(target - b.x) <= step) {
          b.x = target
          pet.targetX = null
          enter(pet, 'type', rng)
        } else {
          pet.dir = target > b.x ? 1 : -1
          b.x += pet.dir * step
        }
        break
      }
      b.x += pet.dir * speed * dt
      // Demi-tour aux bords de l'écran.
      if (b.x <= 0) {
        b.x = 0
        pet.dir = 1
      } else if (b.x >= right) {
        b.x = right
        pet.dir = -1
      }
      pet.timer -= dt
      if (pet.timer <= 0) {
        if (pet.mood === 'normal') enter(pet, 'idle', rng)
        else decide(pet, world, rng)
      }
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
        if (world.exit && hasLeft(b, world)) {
          pet.state = 'away'
          break
        }
        if (impact !== null) {
          if (impact > HARD_LANDING_SPEED) enter(pet, 'landing', rng)
          else if (pet.mood === 'normal') enter(pet, 'idle', rng)
          else decide(pet, world, rng)
        }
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
  pet.targetX = null
  pet.timer = 0
  pet.body.vx = 0
  pet.body.vy = 0
}

/** Caresse (clic sans déplacement) : il se repose au sol et saute de joie. */
export function cuddle(pet: PetModel, world: World, rng: Rng): void {
  if (pet.state !== 'dragged') return
  pet.body.y = floorY(world)
  enter(pet, 'happy', rng)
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

/** Comment il est sorti : de quoi reprendre son vol sur l'écran d'un ami. */
export const launchOf = (pet: PetModel, world: World): Launch => ({
  side: pet.body.vx < 0 ? 'left' : 'right',
  speed: Math.round(Math.abs(pet.body.vx)),
  lift: Math.round(pet.body.vy),
  height: Math.min(1, Math.max(0, pet.body.y / Math.max(1, floorY(world))))
})

/**
 * Vitesse d'entrée (px/s) : trop lente, il resterait à cheval sur le bord ; trop rapide, il
 * traverserait l'écran et ressortirait aussitôt de l'autre côté.
 */
const ENTRY_SPEED = { min: 300, max: 1300 } as const

/** Le pet arrive du dehors, en vol, par un bord de l'écran. */
export function arrive(pet: PetModel, a: Pick<Arrival, 'from' | 'speed' | 'lift' | 'height'>, world: World): void {
  const inward = a.from === 'left' ? 1 : -1
  pet.state = 'falling'
  pet.timer = 0
  pet.targetX = null
  pet.dir = inward
  pet.body.x = a.from === 'left' ? -world.petWidth : world.width
  pet.body.y = a.height * floorY(world)
  pet.body.vx = inward * Math.min(ENTRY_SPEED.max, Math.max(ENTRY_SPEED.min, a.speed))
  pet.body.vy = a.lift
}

/** Le pet rentre chez lui : un grand bond par-dessus le bord le plus proche (avec `world.exit`). */
export function leap(pet: PetModel, world: World): void {
  const b = pet.body
  const right = maxX(world)
  const toLeft = b.x < right / 2
  const distance = toLeft ? b.x : right - b.x
  // Assez vite pour passer le bord malgré le freinage de l'air, assez haut pour ne pas retomber avant.
  const speed = Math.max(1300, EXIT_SPEED + 200 + distance * 0.75)
  pet.state = 'falling'
  pet.timer = 0
  pet.targetX = null
  b.vx = toLeft ? -speed : speed
  b.vy = -Math.min(1800, (GRAVITY * distance) / speed / 1.3 + 350)
}

/** Le pet bouge-t-il ? */
export function isMoving(pet: PetModel): boolean {
  return pet.state === 'walk' || pet.state === 'panic' || pet.state === 'falling' || pet.state === 'dragged'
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
  if (pet.state === 'away') return Infinity
  if (pet.state === 'dragged' || pet.state === 'falling') return 'frame'
  const untilStateEnd = Math.max(0, pet.timer) * 1000
  const wake = Math.min(msUntilNextAnimFrame, untilStateEnd)
  // Marche dirigée : pas de timer, seule l'arrivée compte → réveil à chaque pas.
  if (pet.state === 'walk' && pet.targetX !== null) return Math.min(msUntilNextAnimFrame, 1000 / WALK_STEP_FPS)
  return pet.state === 'walk' || pet.state === 'panic' ? Math.min(wake, 1000 / WALK_STEP_FPS) : wake
}

const ANIMATIONS: Record<PetStateName, AnimationName> = {
  idle: 'idle',
  walk: 'walk',
  sit: 'sit',
  dragged: 'drag',
  falling: 'fall',
  landing: 'land',
  type: 'type',
  sleep: 'sleep',
  sad: 'sad',
  happy: 'happy',
  panic: 'panic',
  away: 'fall'
}

/** Association état → nom d'animation dans la spritesheet. */
export const animationFor = (state: PetStateName): AnimationName => ANIMATIONS[state]
