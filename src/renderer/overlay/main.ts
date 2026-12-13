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
import type { PetAppearance } from '@shared/game'
import type { Rect } from '@shared/types'
import { Animator } from '@pet/animator'
import {
  type World,
  animationFor,
  createPet,
  dragTo,
  grab,
  nextWake,
  react,
  release,
  setMood,
  update
} from '@pet/behavior'
import { AdaptiveLoop } from '@pet/loop'
import { PetRenderer } from '@pet/pet-renderer'
import { DragTracker } from '@pet/physics'
import { SpriteSheet, validateManifest } from '@pet/spritesheet'
import { type PetWindowLayout, petWindowLayout, windowRectFor } from '@pet/window-layout'

// Calques d'évolution et cosmétiques (Phase 4), sur la même grille que la spritesheet.
// Embarqués en data-URL (même raison que la spritesheet) ; décodés seulement quand on les porte.
const EVOLUTIONS = import.meta.glob('@assets/pets/default/evolutions/stage*.png', {
  query: '?inline',
  import: 'default',
  eager: true
}) as Record<string, string>
const COSMETICS = import.meta.glob('@assets/pets/default/cosmetics/*.png', {
  query: '?inline',
  import: 'default',
  eager: true
}) as Record<string, string>
/** ".../cosmetics/cap.png" → "cap" */
const baseName = (path: string): string => path.slice(path.lastIndexOf('/') + 1, -'.png'.length)

async function main(): Promise<void> {
  const api = window.devpet
  const initial = await api.getInitialState()
  const manifest = validateManifest(manifestJson)
  const sheet = await SpriteSheet.load(spritesheetUrl, manifest)

  const canvas = document.getElementById('stage') as HTMLCanvasElement
  const renderer = new PetRenderer(canvas, [sheet], initial.pet.scale)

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
  const evolutionUrl = (stage: number): string | undefined => {
    // Stade sans image → on garde le plus haut stade dessiné en dessous.
    for (let s = stage; s >= 2; s--) {
      const hit = Object.entries(EVOLUTIONS).find(([path]) => baseName(path) === `stage${s}`)
      if (hit) return hit[1]
    }
    return undefined
  }
  const cosmeticUrl = (id: string): string | undefined =>
    Object.entries(COSMETICS).find(([path]) => baseName(path) === id)?.[1]

  let appearanceVersion = 0
  const applyAppearance = async (a: PetAppearance): Promise<void> => {
    const version = ++appearanceVersion
    const body = (await loadLayer(evolutionUrl(a.stage))) ?? sheet
    const extras = (await Promise.all(a.cosmetics.map((id) => loadLayer(cosmeticUrl(id))))).filter(
      (l): l is SpriteSheet => l !== null
    )
    if (version !== appearanceVersion) return // une apparence plus récente est arrivée entre-temps
    renderer.setLayers([body, ...extras])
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
    world.width = workArea.width
    world.height = workArea.height
    world.petWidth = renderer.petWidth
    world.petHeight = renderer.petHeight
  }
  relayout()

  const pet = createPet(world, Math.random, initial.mood)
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
    update(pet, dt, world, Math.random)
    animator.play(animationFor(pet.state))
    animator.update(dt)
    placeWindow()
    // Toujours au même endroit dans la fenêtre : ne redessine que si la frame ou le sens change.
    renderer.draw(layout.offsetX, layout.offsetY, animator.name, animator.frame, flipped())
    return nextWake(pet, animator.msUntilNextFrame())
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
  let grabDy = 0

  window.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || !renderer.hitTest(e.clientX, e.clientY)) return
    // Capture : on continue de recevoir les pointermove même si le curseur sort de la fenêtre.
    canvas.setPointerCapture(e.pointerId)
    // On garde le point exact où on a attrapé le pet (pas de "saut" sous le curseur).
    grabDx = e.screenX - workArea.x - pet.body.x
    grabDy = e.screenY - workArea.y - pet.body.y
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
    const v = drag.velocity(e.timeStamp / 1000) // vitesse des ~100 dernières ms → on peut le lancer
    release(pet, v.vx, v.vy)
    document.body.classList.remove('dragging')
    setInteractive(renderer.hitTest(e.clientX, e.clientY))
    loop.wake()
  }
  window.addEventListener('pointerup', endDrag)
  window.addEventListener('pointercancel', endDrag)

  // ---------------------------------------------------------------- humeur (Phase 3)
  // Le main n'envoie que les changements : aucun réveil périodique de cette fenêtre.
  api.onMood((mood) => {
    setMood(pet, mood, world, Math.random)
    loop.wake()
  })
  api.onAppearance((a) => void applyAppearance(a))
  api.onReact((reaction) => {
    react(pet, reaction, Math.random)
    animator.play(animationFor(pet.state), true) // rejoue depuis la 1re frame
    loop.wake()
  })

  // ---------------------------------------------------------------- écran & visibilité
  api.onWorkArea((wa) => {
    workArea = wa
    relayout()
    loop.wake() // le pet peut se retrouver en l'air ou hors zone : la simulation le recale
  })
  // Changement de DPI (mise à l'échelle Windows) : la taille du pet en DIP change.
  window.addEventListener('resize', () => {
    if (window.devicePixelRatio !== renderer.pixelRatio) {
      relayout()
      loop.wake()
    }
  })

  api.onVisibility((visible) => {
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
