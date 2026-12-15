// Renderer de la fenêtre du pet : assemble les modules de pet/ (logique pure + rendu) et les
// branche sur la souris, l'écran et les commandes du process main.
//
// Deux repères à ne pas confondre :
//  - "monde" : coordonnées relatives à la zone de travail (0,0 = coin haut-gauche de la zone),
//    utilisées par la simulation (behavior.ts, physics.ts) ;
//  - "fenêtre" : la petite fenêtre qui suit le pet ; le pet y est toujours dessiné au même endroit.
// Le passage de l'un à l'autre est dans window-layout.ts.
import manifestJson from '@assets/pets/default/spritesheet.json'
// `?inline` : l'image est embarquée en data-URL. En prod la page est chargée en file://, où
// Chromium refuse fetch() et "souille" le canvas (getImageData interdit → pas de hit-test).
import spritesheetUrl from '@assets/pets/default/spritesheet.png?inline'
import type { PetAppearance, PetFx } from '@shared/game'
import type { Arrival } from '@shared/travel'
import type { Rect } from '@shared/types'
import { Animator } from '@pet/animator'
import {
  type World,
  animationFor,
  arrive,
  createPet,
  cuddle,
  dragTo,
  grab,
  launchOf,
  leap,
  nextWake,
  react,
  release,
  setMood,
  update
} from '@pet/behavior'
import { AdaptiveLoop } from '@pet/loop'
import { AmbientLayer } from '@pet/ambient-layer'
import { FxLayer } from '@pet/fx'
import { PetRenderer } from '@pet/pet-renderer'
import { DragTracker } from '@pet/physics'
import { SpriteSheet, validateManifest } from '@pet/spritesheet'
import { type PetWindowLayout, petWindowLayout, windowRectFor } from '@pet/window-layout'
import { assetKey, planLayers } from '@game/look'

// Tous les calques du pet (évolutions, skins, cosmétiques), sur la même grille que la spritesheet.
// Embarqués en data-URL (même raison que la spritesheet) ; décodés seulement quand on les porte.
const ASSETS = new Map(
  Object.entries(
    import.meta.glob('@assets/pets/default/**/*.png', { query: '?inline', import: 'default', eager: true }) as Record<
      string,
      string
    >
  ).map(([path, url]) => [assetKey(path), url])
)

async function main(): Promise<void> {
  const api = window.devpet
  // Écouté AVANT de demander l'état initial : le compte se connecte pendant que les images chargent,
  // et un message reçu sans personne pour l'écouter serait perdu (le pet rebondirait à tort).
  const edges = { open: false }
  api.onExit((open) => (edges.open = open))
  const initial = await api.getInitialState()
  edges.open = initial.exit
  const manifest = validateManifest(manifestJson)
  const sheet = await SpriteSheet.load(spritesheetUrl, manifest)

  const canvas = document.getElementById('stage') as HTMLCanvasElement
  const renderer = new PetRenderer(canvas, [sheet], initial.pet.scale)
  const fx = new FxLayer(document.getElementById('fx') as HTMLCanvasElement)
  // Aura et traînée (exclusivités des coffres), derrière le pet.
  const ambient = new AmbientLayer(document.getElementById('ambient') as HTMLCanvasElement)

  // Cache des calques déjà décodés (un PNG n'est décodé qu'une fois par session).
  const sheets = new Map<string, Promise<SpriteSheet | null>>()
  const loadLayer = (url: string | undefined): Promise<SpriteSheet | null> => {
    if (!url) return Promise.resolve(null)
    let p = sheets.get(url)
    if (!p) {
      p = SpriteSheet.load(url, manifest).catch((err) => {
        // Un calque mal dimensionné ne doit pas casser le pet : on l'ignore en le signalant.
        console.warn('[overlay] calque ignoré :', err instanceof Error ? err.message : err)
        return null
      })
      sheets.set(url, p)
    }
    return p
  }
  let appearanceVersion = 0
  const applyAppearance = async (a: PetAppearance): Promise<void> => {
    const version = ++appearanceVersion
    const plan = planLayers(a.stage, a.cosmetics, (key) => ASSETS.has(key))
    const loaded = await Promise.all(plan.keys.map((key) => loadLayer(ASSETS.get(key))))
    if (version !== appearanceVersion) return // une apparence plus récente est arrivée entre-temps
    // Un calque illisible est sauté ; si c'est le corps, on retombe sur la spritesheet de base.
    const body = loaded[plan.bodyIndex] ?? sheet
    const behind = loaded.slice(0, plan.bodyIndex).filter((l): l is SpriteSheet => l !== null)
    const front = loaded.slice(plan.bodyIndex + 1).filter((l): l is SpriteSheet => l !== null)
    renderer.setLayers([...behind, body, ...front], behind.length)
    ambient.setEffects(a.aura ?? null, a.trail ?? null)
    ambient.render(performance.now() / 1000, pet.body.x, pet.body.y)
    loop.wake()
  }

  let workArea: Rect = initial.workArea
  // `world` est réutilisé (muté) : la simulation garde la même référence.
  const world: World = { width: 0, height: 0, petWidth: 0, petHeight: 0, walkSpeed: initial.pet.walkSpeed }
  let layout: PetWindowLayout = petWindowLayout(1, 1)

  /** Recalcule tout ce qui dépend de l'écran (zone de travail, DPI). */
  const relayout = (): void => {
    const dpr = window.devicePixelRatio
    renderer.setPixelRatio(dpr)
    layout = petWindowLayout(renderer.petWidth, renderer.petHeight)
    // Le canvas a la taille de la fenêtre VOULUE (pas de innerWidth, qui vaut 1 px au démarrage).
    renderer.resize(layout.width, layout.height, dpr)
    const anchor = { x: layout.offsetX, y: layout.offsetY, width: renderer.petWidth, height: renderer.petHeight }
    fx.resize(layout.width, layout.height, dpr, renderer.spritePixel, anchor)
    ambient.resize(layout.width, layout.height, dpr, renderer.spritePixel, anchor)
    world.width = workArea.width
    world.height = workArea.height
    world.petWidth = renderer.petWidth
    world.petHeight = renderer.petHeight
  }
  relayout()

  const pet = createPet(world, Math.random, initial.mood)
  /** Ce qu'il dira en touchant le sol, quand il arrive du dehors. */
  let greeting: string | null = null
  const enterFrom = (a: Arrival): void => {
    arrive(pet, a, world)
    greeting = a.say
  }
  if (initial.arrival) enterFrom(initial.arrival)
  const animator = new Animator(manifest.animations, animationFor(pet.state))
  const drag = new DragTracker()
  const windowRect: Rect = { x: 0, y: 0, width: 0, height: 0 }
  let placed = { x: NaN, y: NaN, width: 0, height: 0 }

  /** Envoie la position de la fenêtre au main, seulement si elle a changé au pixel près. */
  const placeWindow = (): void => {
    windowRectFor(pet.body, layout, workArea, windowRect)
    if (
      windowRect.x === placed.x &&
      windowRect.y === placed.y &&
      windowRect.width === placed.width &&
      windowRect.height === placed.height
    ) {
      return
    }
    placed = { ...windowRect }
    api.place(windowRect)
  }

  // Le sprite regarde à droite ; on le retourne pour aller à gauche. Sauf quand il dort : il est
  // symétrique, et ses "Z" ne doivent pas apparaître en miroir.
  const flipped = (): boolean => pet.dir < 0 && pet.state !== 'sleep'

  // ---------------------------------------------------------------- boucle
  const loop = new AdaptiveLoop((dt) => {
    world.exit = edges.open
    update(pet, dt, world, Math.random)
    if (pet.state === 'away') {
      api.left(launchOf(pet, world)) // sorti de l'écran : le main masque la fenêtre (ou la ferme)
      return Infinity
    }
    if (greeting !== null && pet.state !== 'falling') {
      if (pet.state !== 'dragged') fx.play({ kind: 'say', text: greeting })
      greeting = null
    }
    animator.play(animationFor(pet.state))
    animator.update(dt)
    placeWindow()
    // Toujours au même endroit dans la fenêtre : ne redessine que si la frame ou le sens change.
    const redrawn = renderer.draw(layout.offsetX, layout.offsetY, animator.name, animator.frame, flipped())
    // Aura : redessinée avec le pet (pas de réveil en plus) ; traînée : tant qu'elle est visible.
    ambient.update(dt, pet.state === 'walk' || pet.state === 'panic', pet.body.x, pet.body.y)
    if (redrawn || ambient.busy) ambient.render(performance.now() / 1000, pet.body.x, pet.body.y)
    const wake = nextWake(pet, animator.msUntilNextFrame())
    return ambient.busy && wake !== 'frame' ? Math.min(wake, 1000 / 12) : wake
  })

  // ---------------------------------------------------------------- traversée des clics
  let interactive = false
  const setInteractive = (value: boolean): void => {
    if (value === interactive) return // n'envoie l'IPC qu'aux changements
    interactive = value
    api.setInteractive(value)
    document.body.classList.toggle('hover', value)
  }

  // Ces mousemove arrivent même quand la fenêtre ignore la souris (option `forward` côté main).
  window.addEventListener('mousemove', (e) => {
    if (pet.state !== 'dragged') setInteractive(renderer.hitTest(e.clientX, e.clientY))
  })
  document.documentElement.addEventListener('mouseleave', () => {
    if (pet.state !== 'dragged') setInteractive(false)
  })

  // ---------------------------------------------------------------- drag & drop
  // En coordonnées ÉCRAN (screenX/Y) : la fenêtre bouge sous le curseur pendant le drag,
  // donc clientX/Y (relatifs à la fenêtre) ne sont pas un repère stable.
  let grabDx = 0
  /** Point et moment du clic : sans mouvement ni attente, c'est une caresse. */
  let press = { x: 0, y: 0, t: 0, onFloor: false }
  let grabDy = 0

  window.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || !renderer.hitTest(e.clientX, e.clientY)) return
    // Capture : on continue de recevoir les pointermove même si le curseur sort de la fenêtre.
    canvas.setPointerCapture(e.pointerId)
    // On garde le point exact où on a attrapé le pet (pas de "saut" sous le curseur).
    grabDx = e.screenX - workArea.x - pet.body.x
    grabDy = e.screenY - workArea.y - pet.body.y
    press = { x: e.screenX, y: e.screenY, t: e.timeStamp, onFloor: pet.state !== 'falling' }
    grab(pet)
    drag.reset()
    drag.push(e.timeStamp / 1000, e.screenX, e.screenY)
    document.body.classList.add('dragging')
    loop.wake()
  })

  window.addEventListener('pointermove', (e) => {
    if (pet.state !== 'dragged') return
    dragTo(pet, e.screenX - workArea.x - grabDx, e.screenY - workArea.y - grabDy, world)
    drag.push(e.timeStamp / 1000, e.screenX, e.screenY)
  })

  const endDrag = (e: PointerEvent): void => {
    if (pet.state !== 'dragged') return
    const still = Math.hypot(e.screenX - press.x, e.screenY - press.y) < 5 && e.timeStamp - press.t < 350
    if (e.type === 'pointerup' && still && press.onFloor) {
      cuddle(pet, world, Math.random)
      fx.play({ kind: 'pet' })
      api.petted()
    } else {
      const v = drag.velocity(e.timeStamp / 1000) // vitesse des ~100 dernières ms → on peut le lancer
      release(pet, v.vx, v.vy)
    }
    document.body.classList.remove('dragging')
    setInteractive(renderer.hitTest(e.clientX, e.clientY))
    loop.wake()
  }
  window.addEventListener('pointerup', endDrag)
  window.addEventListener('pointercancel', endDrag)
  window.addEventListener('contextmenu', (e) => {
    e.preventDefault()
    if (renderer.hitTest(e.clientX, e.clientY)) api.openMenu()
  })

  // ---------------------------------------------------------------- humeur (Phase 3)
  // Le main n'envoie que les changements : aucun réveil périodique de cette fenêtre.
  api.onMood((mood) => {
    setMood(pet, mood, world, Math.random)
    loop.wake()
  })
  api.onAppearance((a) => void applyAppearance(a))
  let visibleNow = initial.visible
  api.onFx((effect) => {
    if (visibleNow) fx.play(effect)
  })
  // Dev uniquement : déclencher un effet depuis les DevTools (absent du build installé).
  if (import.meta.env.DEV) (window as unknown as { devpetFx: (f: PetFx) => void }).devpetFx = (f) => fx.play(f)
  api.onReact((reaction) => {
    react(pet, reaction, Math.random)
    animator.play(animationFor(pet.state), true) // rejoue depuis la 1re frame
    loop.wake()
  })

  // ---------------------------------------------------------------- voyages chez les amis
  api.onArrive((arrival) => {
    enterFrom(arrival)
    placeWindow() // hors de l'écran, avant que la fenêtre ne réapparaisse
    loop.wake()
  })
  api.onLeap(() => {
    document.body.classList.remove('dragging')
    leap(pet, world)
    loop.wake()
  })

  // ---------------------------------------------------------------- écran & visibilité
  api.onWorkArea((wa) => {
    workArea = wa
    relayout()
    loop.wake() // le pet peut se retrouver en l'air ou hors zone : la simulation le recale
  })
  // Taille ou vitesse changée dans les réglages : le pet se recale sur le sol.
  api.onPetSettings((settings) => {
    world.walkSpeed = settings.walkSpeed
    renderer.setScale(settings.scale)
    relayout()
    renderer.invalidate()
    loop.wake()
  })
  // Changement de DPI (mise à l'échelle Windows) : la taille du pet en DIP change.
  window.addEventListener('resize', () => {
    if (window.devicePixelRatio !== renderer.pixelRatio) {
      relayout()
      loop.wake()
    }
  })

  api.onVisibility((visible) => {
    visibleNow = visible
    if (!visible) {
      fx.clear()
      ambient.clear()
    }
    if (visible) {
      renderer.invalidate()
      loop.start()
    } else {
      // Masqué : zéro travail (pas de timer, pas de rAF).
      loop.stop()
      setInteractive(false)
    }
  })

  // Place la fenêtre et dessine une première fois avant que le main ne l'affiche.
  await applyAppearance(initial.appearance)
  placeWindow()
  renderer.draw(layout.offsetX, layout.offsetY, animator.name, animator.frame, flipped())
  if (initial.visible) loop.start()
}

main().catch((err) => {
  // Relayé dans le terminal par le process main (voir overlay-window.ts).
  console.error('[overlay] démarrage impossible :', err instanceof Error ? err.message : err)
})
