// Aperçu de l'aura et de la traînée dans les fenêtres app (cabine, chambre, coffre), avec les
// mêmes motifs que sur le bureau (pet/ambient.ts). Placé DERRIÈRE l'aperçu du pet.
// La traînée est montrée "sur tapis roulant" : le pet reste sur place, les particules filent
// derrière lui comme s'il marchait vers la droite.
import { useEffect, useRef } from 'react'
import { type Cell, Trail, auraCells } from '@pet/ambient'

/** Marge autour de la frame du pet (pixels de sprite) : l'aura et la traînée débordent. */
export const EFFECT_MARGIN = 10
const FRAME = 32
const WALK_SPEED = 24 // pixels de sprite par seconde (un peu plus vite que sur le bureau : la traînée se voit mieux)

const reducedMotion = (): boolean => window.matchMedia('(prefers-reduced-motion: reduce)').matches

export function EffectCanvas(props: {
  aura: string | null
  trail: string | null
  /** Pixels écran par pixel de sprite (le même que l'aperçu du pet). */
  scale: number
  /** Une seule image (cartes de la boutique) : pas d'animation. */
  still?: boolean
  /** Le pet marche (la traînée n'apparaît que pendant la marche, comme sur le bureau). */
  walking?: boolean
}): React.JSX.Element | null {
  const ref = useRef<HTMLCanvasElement>(null)
  const { aura, scale } = props
  const trail = props.walking === false ? null : props.trail
  const size = (FRAME + 2 * EFFECT_MARGIN) * scale

  useEffect(() => {
    const canvas = ref.current
    if (!canvas || (!aura && !trail)) return
    const dpr = window.devicePixelRatio
    canvas.width = Math.round(size * dpr)
    canvas.height = Math.round(size * dpr)
    const ctx = canvas.getContext('2d')!
    const px = scale * dpr
    const sim = new Trail()
    let x = 0
    let t = 0
    const draw = (cells: readonly Cell[]): void => {
      for (const c of cells) {
        ctx.globalAlpha = c.alpha
        ctx.fillStyle = c.color
        ctx.fillRect(Math.round(c.x) * px, Math.round(c.y) * px, c.w * px, c.h * px)
      }
    }
    const frame = (dt: number): void => {
      t += dt
      if (trail) {
        x += WALK_SPEED * dt
        sim.update(dt, trail, true, x, 0)
      }
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      if (aura) draw(auraCells(aura, t).map((c) => ({ ...c, x: c.x + EFFECT_MARGIN, y: c.y + EFFECT_MARGIN })))
      if (trail) draw(sim.cells(x - EFFECT_MARGIN, -EFFECT_MARGIN))
      ctx.globalAlpha = 1
    }
    if (props.still || reducedMotion()) {
      // Image fixe : on laisse la traînée se former une seconde avant de la "photographier".
      for (let i = 0; i < 14; i++) frame(1 / 12)
      return
    }
    const fps = trail ? 12 : 6
    frame(1 / fps)
    const timer = setInterval(() => !document.hidden && frame(1 / fps), 1000 / fps)
    return () => clearInterval(timer)
  }, [aura, trail, scale, size, props.still])

  if (!aura && !trail) return null
  return (
    <canvas
      ref={ref}
      className="effect-canvas"
      style={{ width: size, height: size, left: -EFFECT_MARGIN * scale, top: -EFFECT_MARGIN * scale }}
      aria-hidden
    />
  )
}
