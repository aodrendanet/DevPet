// Aperçu du pet (skin, évolution, cosmétiques) dans les fenêtres app, en CSS pur : calques
// superposés, pixel art net. Animé par défaut (l'animation "idle" défile avec `steps()`, sans
// JavaScript ni timer) ; les PNG sont servis comme fichiers (pas en data-URL).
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
  // Chaque calque est un fond CSS : la feuille entière, décalée sur la ligne de l'animation ;
  // `background-position-x` défile par sauts d'une frame (steps) pour l'animer.
  const style = {
    width: fw * scale,
    height: fh * scale,
    '--frames': a.frames,
    '--frame-w': `${fw * scale}px`,
    '--dur': `${a.frames / a.fps}s`
  } as React.CSSProperties
  return (
    <div className={`pet-preview ${animated ? 'animated' : ''} ${props.className ?? ''}`} style={style} aria-hidden>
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
