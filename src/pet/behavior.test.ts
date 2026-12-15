import { describe, expect, it } from 'vitest'
import {
  HARD_LANDING_SPEED,
  WALK_STEP_FPS,
  type PetModel,
  type Rng,
  type World,
  animationFor,
  arrive,
  createPet,
  cuddle,
  dragTo,
  grab,
  isMoving,
  launchOf,
  leap,
  nextWake,
  react,
  release,
  setMood,
  update
} from './behavior'
import { floorY, maxX } from './physics'

const world: World = { width: 1000, height: 600, petWidth: 96, petHeight: 96, walkSpeed: 40 }

/** Hasard déterministe : renvoie les valeurs données en boucle. */
const seq =
  (...values: number[]): Rng =>
  () => {
    const v = values.shift() ?? 0.5
    values.push(v)
    return v
  }

function petAt(state: PetModel['state'], x = 400, timer = 1): PetModel {
  return { state, timer, dir: 1, body: { x, y: floorY(world), vx: 0, vy: 0 }, mood: 'normal', targetX: null }
}

/** Fait tourner la simulation `seconds` secondes à 60 fps. */
function run(pet: PetModel, seconds: number, rng: Rng = seq(0.5), w: World = world): void {
  const dt = 1 / 60
  for (let t = 0; t < seconds; t += dt) update(pet, dt, w, rng)
}

describe('createPet', () => {
  it('place le pet au sol, dans l’écran, en idle', () => {
    const pet = createPet(world, seq(0.5))
    expect(pet.state).toBe('idle')
    expect(pet.body.y).toBe(floorY(world))
    expect(pet.body.x).toBeGreaterThanOrEqual(0)
    expect(pet.body.x).toBeLessThanOrEqual(maxX(world))
  })
})

describe('transitions automatiques', () => {
  it('idle → walk quand le tirage est < 0.6', () => {
    const pet = petAt('idle', 400, 0.01)
    update(pet, 0.02, world, seq(0.1))
    expect(pet.state).toBe('walk')
  })

  it('idle → sit quand le tirage est entre 0.6 et 0.85', () => {
    const pet = petAt('idle', 400, 0.01)
    update(pet, 0.02, world, seq(0.7))
    expect(pet.state).toBe('sit')
  })

  it('sit → idle à la fin du timer', () => {
    const pet = petAt('sit', 400, 0.01)
    update(pet, 0.02, world, seq(0.5))
    expect(pet.state).toBe('idle')
  })

  it('reste dans son état tant que le timer n’est pas écoulé', () => {
    const pet = petAt('sit', 400, 5)
    run(pet, 4)
    expect(pet.state).toBe('sit')
  })
})

describe('marche', () => {
  it('avance à walkSpeed dans la direction du regard', () => {
    const pet = petAt('walk', 400, 10)
    pet.dir = -1
    update(pet, 0.5, world, seq(0.5))
    expect(pet.body.x).toBeCloseTo(400 - world.walkSpeed * 0.5)
  })

  it('fait demi-tour au bord droit et ne sort pas de l’écran', () => {
    const pet = petAt('walk', maxX(world) - 1, 10)
    pet.dir = 1
    run(pet, 1)
    expect(pet.dir).toBe(-1)
    expect(pet.body.x).toBeLessThanOrEqual(maxX(world))
  })

  it('fait demi-tour au bord gauche', () => {
    const pet = petAt('walk', 1, 10)
    pet.dir = -1
    run(pet, 1)
    expect(pet.dir).toBe(1)
    expect(pet.body.x).toBeGreaterThanOrEqual(0)
  })
})

describe('drag & drop', () => {
  it('grab → dragged : la simulation ne bouge plus le pet', () => {
    const pet = petAt('walk', 400, 10)
    grab(pet)
    expect(pet.state).toBe('dragged')
    run(pet, 1)
    expect(pet.body.x).toBe(400)
    expect(isMoving(pet)).toBe(true)
  })

  it('dragTo borne la position à l’overlay', () => {
    const pet = petAt('idle')
    grab(pet)
    dragTo(pet, -50, 99999, world)
    expect(pet.body.x).toBe(0)
    expect(pet.body.y).toBe(floorY(world))
  })

  it('dragTo est ignoré si le pet n’est pas tenu', () => {
    const pet = petAt('idle', 400)
    dragTo(pet, 10, 10, world)
    expect(pet.body.x).toBe(400)
  })

  it('lâché en hauteur : il tombe puis atterrit durement (landing) puis revient en idle', () => {
    const pet = petAt('idle')
    grab(pet)
    dragTo(pet, 400, 0, world)
    release(pet, 0, 0)
    expect(pet.state).toBe('falling')
    const seen = new Set<string>()
    for (let i = 0; i < 600 && pet.state !== 'idle'; i++) {
      update(pet, 1 / 60, world, seq(0.5))
      seen.add(pet.state)
    }
    expect(seen.has('landing')).toBe(true)
    expect(pet.state).toBe('idle')
    expect(pet.body.y).toBe(floorY(world))
  })

  it('lâché tout près du sol : atterrissage doux, directement en idle', () => {
    const pet = petAt('idle')
    grab(pet)
    dragTo(pet, 400, floorY(world) - 2, world)
    release(pet, 0, 0)
    run(pet, 0.2)
    expect(pet.state).toBe('idle')
    expect(HARD_LANDING_SPEED).toBeGreaterThan(100) // garde-fou si on change la constante
  })

  it('un gros dt (boucle qui a dormi) donne le même résultat qu’une simulation fine', () => {
    const coarse = petAt('idle')
    const fine = petAt('idle')
    for (const p of [coarse, fine]) {
      grab(p)
      dragTo(p, 100, 50, world)
      release(p, 300, -400)
    }
    update(coarse, 0.25, world, seq(0.5))
    for (let i = 0; i < 30; i++) update(fine, 0.25 / 30, world, seq(0.5))
    expect(coarse.body.x).toBeCloseTo(fine.body.x, 0)
    expect(coarse.body.y).toBeCloseTo(fine.body.y, 0)
  })

  it('regarde dans le sens du lancer', () => {
    const pet = petAt('idle')
    grab(pet)
    dragTo(pet, 400, 100, world)
    release(pet, -800, -200)
    update(pet, 1 / 60, world, seq(0.5))
    expect(pet.dir).toBe(-1)
  })
})

describe('changement de taille de l’écran', () => {
  it('si le sol remonte, le pet est recalé dessus', () => {
    const pet = petAt('sit', 400, 5)
    const smaller = { ...world, height: 400 }
    update(pet, 1 / 60, smaller, seq(0.5))
    expect(pet.body.y).toBe(floorY(smaller))
  })

  it('si le sol descend, le pet tombe jusqu’au nouveau sol', () => {
    const pet = petAt('idle', 400, 5)
    const taller = { ...world, height: 900 }
    update(pet, 1 / 60, taller, seq(0.5))
    expect(pet.state).toBe('falling')
    run(pet, 2, seq(0.5), taller)
    expect(pet.body.y).toBe(floorY(taller))
  })

  it('si l’écran rétrécit, le pet est ramené dans les bords', () => {
    const pet = petAt('idle', 900, 5)
    const narrow = { ...world, width: 500 }
    update(pet, 1 / 60, narrow, seq(0.5))
    expect(pet.body.x).toBe(maxX(narrow))
  })
})

describe('nextWake (rythme de la boucle)', () => {
  it('drag et chute : à chaque frame', () => {
    expect(nextWake(petAt('dragged'), 100)).toBe('frame')
    expect(nextWake(petAt('falling'), 100)).toBe('frame')
  })

  it('marche : par pas de 1/12 s au plus', () => {
    expect(nextWake(petAt('walk', 400, 5), 125)).toBeCloseTo(1000 / WALK_STEP_FPS)
    // …ou plus tôt si l'état se termine avant
    expect(nextWake(petAt('walk', 400, 0.02), 125)).toBeCloseTo(20)
  })

  it('immobile : dort jusqu’à la prochaine frame d’animation ou la fin de l’état', () => {
    expect(nextWake(petAt('sit', 400, 5), 500)).toBe(500)
    expect(nextWake(petAt('idle', 400, 0.1), 250)).toBeCloseTo(100)
    expect(nextWake(petAt('landing', 400, 0), Infinity)).toBe(0)
  })

  it('peut dormir indéfiniment si rien ne doit changer', () => {
    expect(nextWake(petAt('sit', 400, Infinity), Infinity)).toBe(Infinity)
  })
})

describe('animationFor', () => {
  it('associe chaque état à une animation', () => {
    expect(animationFor('dragged')).toBe('drag')
    expect(animationFor('falling')).toBe('fall')
    expect(animationFor('landing')).toBe('land')
  })
})

describe('humeurs (Phase 3)', () => {
  it('coding : le pet s’arrête et tape, tout de suite', () => {
    const pet = petAt('walk')
    setMood(pet, 'coding', world, seq(0.5))
    expect(pet.state).toBe('type')
    const x = pet.body.x
    run(pet, 60)
    expect(pet.state).toBe('type') // il re-décide, mais reste au clavier
    expect(pet.body.x).toBe(x)
  })

  it('focus : marche jusqu’au coin droit, puis tape sans bouger', () => {
    const pet = petAt('idle', 100)
    setMood(pet, 'focus', world, seq(0.5))
    expect(pet.state).toBe('walk')
    expect(isMoving(pet)).toBe(true)
    run(pet, (maxX(world) - 100) / world.walkSpeed + 1)
    expect(pet.body.x).toBe(maxX(world))
    expect(pet.state).toBe('type')
    run(pet, 120)
    expect(pet.body.x).toBe(maxX(world))
  })

  it('sleep : dort, et se réveille quand l’humeur revient à normal', () => {
    const pet = petAt('sit')
    setMood(pet, 'sleep', world, seq(0.5))
    expect(pet.state).toBe('sleep')
    run(pet, 120)
    expect(pet.state).toBe('sleep')
    setMood(pet, 'normal', world, seq(0.5))
    expect(pet.state).toBe('idle')
  })

  it('sad : surtout assis tristement, et marche au ralenti', () => {
    const pet = petAt('idle')
    setMood(pet, 'sad', world, seq(0.1))
    expect(pet.state).toBe('sad')
    const walker = petAt('idle', 400)
    setMood(walker, 'sad', world, seq(0.7, 0.99))
    expect(walker.state).toBe('walk')
    const x = walker.body.x
    update(walker, 1, world, seq(0.5))
    expect(Math.abs(walker.body.x - x)).toBeCloseTo(world.walkSpeed * 0.5)
  })

  it('un changement d’humeur n’interrompt jamais un drag', () => {
    const pet = petAt('idle')
    grab(pet)
    setMood(pet, 'coding', world, seq(0.5))
    expect(pet.state).toBe('dragged')
    release(pet, 0, 0)
    pet.body.y = floorY(world) - 1
    run(pet, 1)
    expect(pet.state).toBe('type') // l'humeur s'applique à l'atterrissage
  })

  it('happy : réaction courte puis retour à l’humeur', () => {
    const pet = petAt('type')
    pet.mood = 'coding'
    react(pet, 'happy', seq(0.5))
    expect(pet.state).toBe('happy')
    expect(animationFor(pet.state)).toBe('happy')
    run(pet, 2)
    expect(pet.state).toBe('type')
  })

  it('panic : court vite pendant 3 s, sans sortir de l’écran', () => {
    const pet = petAt('idle', 500)
    react(pet, 'panic', seq(0.9))
    expect(pet.state).toBe('panic')
    const x = pet.body.x
    update(pet, 0.5, world, seq(0.5))
    expect(Math.abs(pet.body.x - x)).toBeCloseTo(world.walkSpeed * 3 * 0.5)
    run(pet, 3.1)
    expect(pet.state).not.toBe('panic')
    expect(pet.body.x).toBeGreaterThanOrEqual(0)
    expect(pet.body.x).toBeLessThanOrEqual(maxX(world))
  })

  it('une réaction est ignorée pendant un drag', () => {
    const pet = petAt('idle')
    grab(pet)
    react(pet, 'panic', seq(0.5))
    expect(pet.state).toBe('dragged')
  })
})

describe('caresse', () => {
  it('un clic sans déplacer le pet : il reste au sol et sourit, sans tomber', () => {
    const pet = petAt('walk')
    grab(pet)
    pet.body.y -= 3
    cuddle(pet, world, seq(0.5))
    expect(pet.state).toBe('happy')
    expect(pet.body.y).toBe(floorY(world))
    run(pet, 6)
    expect(['idle', 'walk', 'sit']).toContain(pet.state)
  })

  it('sans effet si on ne le tient pas', () => {
    const pet = petAt('idle')
    cuddle(pet, world, seq(0.5))
    expect(pet.state).toBe('idle')
  })
})

describe('voyage chez un ami', () => {
  const open: World = { ...world, width: 1700, exit: true }
  /** Simule jusqu'à la fin du vol. */
  const fly = (pet: PetModel, w: World): void => {
    for (let i = 0; i < 600 && pet.state === 'falling'; i++) update(pet, 1 / 60, w, seq(0.5))
  }
  const thrown = (w: World, x: number, y: number, vx: number, vy = 0): PetModel => {
    const pet = createPet(w, seq(0.5))
    grab(pet)
    dragTo(pet, x, y, w)
    release(pet, vx, vy)
    return pet
  }

  it('sort par le bord si on le lance fort, et ne bouge plus', () => {
    const pet = thrown(open, 1200, 100, 1600, -200)
    fly(pet, open)
    expect(pet.state).toBe('away')
    expect(launchOf(pet, open)).toMatchObject({ side: 'right' })
    expect(launchOf(pet, open).speed).toBeGreaterThan(1000)
    expect(nextWake(pet, 100)).toBe(Infinity)
    react(pet, 'happy', seq(0.5))
    setMood(pet, 'coding', open, seq(0.5))
    update(pet, 1, open, seq(0.5))
    expect(pet.state).toBe('away')
  })

  it('rebondit si le lancer est trop mou, ou si aucun ami n’est choisi', () => {
    for (const [w, vx] of [[open, 500], [{ ...open, exit: false }, 1600]] as const) {
      const pet = thrown(w, 1500, 100, vx)
      fly(pet, w)
      expect(pet.state).not.toBe('away')
      expect(pet.body.x).toBeLessThanOrEqual(maxX(w))
      expect(pet.body.y).toBe(floorY(w))
    }
  })

  it('entre par le bord opposé et atterrit entier à l’écran, même bords ouverts', () => {
    for (const from of ['left', 'right'] as const)
      for (const [speed, height] of [[1500, 0.2], [0, 1], [3000, 0.9]] as const) {
        const pet = createPet(open, seq(0.5))
        arrive(pet, { from, speed, lift: 0, height }, open)
        expect(pet.body.x).toBe(from === 'left' ? -open.petWidth : open.width)
        update(pet, 1 / 60, open, seq(0.5))
        expect(pet.state).toBe('falling')
        fly(pet, open)
        expect(pet.state).not.toBe('away')
        expect(pet.body.x).toBeGreaterThanOrEqual(0)
        expect(pet.body.x).toBeLessThanOrEqual(maxX(open))
        expect(pet.body.y).toBe(floorY(open))
      }
  })

  it('leap : rentre chez lui d’où qu’il soit, sur petit ou grand écran', () => {
    for (const width of [1000, 1700, 2560, 3840])
      for (const at of [0, 0.25, 0.49, 0.5, 0.8, 1]) {
        const w: World = { ...open, width, height: 1000 }
        const pet = createPet(w, seq(0.5))
        pet.body.x = at * maxX(w)
        leap(pet, w)
        fly(pet, w)
        expect(pet.state, `${width} ${at}`).toBe('away')
      }
  })
})
