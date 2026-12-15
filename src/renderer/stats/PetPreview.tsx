// Aperçu du pet (skin, évolution, cosmétiques) dans les fenêtres app : calques superposés en fond
// CSS, pixel art net. Les PNG sont servis comme fichiers (pas en data-URL).
//
// L'animation avance avec un timer au rythme du dessin (2 à 8 images/s). Une animation CSS en
// `steps()` montrerait la même chose, mais Chromium recompose alors la fenêtre 60 fois par seconde.
import { useEffect, useRef } from 'react'
import manifest from '@assets/pets/default/spritesheet.json'
import { assetKey, planLayers } from '@game/look'

const ASSETS = new Map(
  Object.entries(
    import.meta.glob('@assets/pets/default/**/*.png', { import: 'default', eager: true }) as Record<string, string>
  ).map(([path, url]) => [assetKey(path), url])
)

/** Fichiers à superposer pour ce pet, dans l'ordre de dessin. */
export const petLayerUrls = (stage: number, cosmetics: readonly string[]): string[] =>
  planLayers(stage, cosmetics, (k) => ASSETS.has(k)).keys.map((k) => ASSETS.get(k)!)

type AnimName = keyof typeof manifest.animations

export function PetPreview(props: {
  stage: number
  cosmetics: readonly string[]
  scale?: number
  /** Animation jouée (idle par défaut) ; `still` fige la 1re frame. */
  anim?: AnimName
  still?: boolean
  className?: string
}): React.JSX.Element {
  const scale = props.scale ?? 4
  const fw = manifest.frameWidth
  const fh = manifest.frameHeight
  const a = manifest.animations[props.anim ?? 'idle']
  const urls = petLayerUrls(props.stage, props.cosmetics)
  const animated = !props.still && a.frames > 1
  const root = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = root.current!
    let frame = 0
    const show = (): void => {
      for (const layer of el.children) (layer as HTMLElement).style.backgroundPositionX = `${-frame * fw * scale}px`
    }
    show()
    if (!animated || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const timer = setInterval(() => {
      if (document.hidden) return
      frame = (frame + 1) % a.frames
      show()
    }, 1000 / a.fps)
    return () => clearInterval(timer)
  }, [a, animated, fw, scale])
  // Chaque calque est un fond CSS : la feuille entière, décalée sur la ligne de l'animation ;
  // `background-position-x` défile par sauts d'une frame (steps) pour l'animer.
  const style = {
    width: fw * scale,
    height: fh * scale
  }
  return (
    <div ref={root} className={`pet-preview ${props.className ?? ''}`} style={style} aria-hidden>
      {urls.map((url, i) => (
        <div
          key={`${url}-${i}`}
          style={{
            backgroundImage: `url("${url}")`,
            backgroundSize: `auto ${Object.keys(manifest.animations).length * fh * scale}px`,
            backgroundPositionY: `${-a.row * fh * scale}px`
          }}
        />
      ))}
    </div>
  )
}
