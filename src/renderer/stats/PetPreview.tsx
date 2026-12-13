// Aperçu du pet (corps du stade + cosmétiques) dans les fenêtres app : 1re frame de "idle",
// en CSS pur (calques superposés, pixel art net). Les PNG sont servis comme fichiers (pas en data-URL).
import manifest from '@assets/pets/default/spritesheet.json'
import bodyUrl from '@assets/pets/default/spritesheet.png'

const EVOLUTIONS = import.meta.glob('@assets/pets/default/evolutions/stage*.png', {
  import: 'default',
  eager: true
}) as Record<string, string>
const COSMETICS = import.meta.glob('@assets/pets/default/cosmetics/*.png', { import: 'default', eager: true }) as Record<
  string,
  string
>
const urlOf = (files: Record<string, string>, name: string): string | undefined =>
  Object.entries(files).find(([path]) => path.endsWith(`/${name}.png`))?.[1]

function stageUrl(stage: number): string {
  for (let s = stage; s >= 2; s--) {
    const url = urlOf(EVOLUTIONS, `stage${s}`)
    if (url) return url
  }
  return bodyUrl
}

export function PetPreview(props: { stage: number; cosmetics: string[]; scale?: number }): React.JSX.Element {
  const scale = props.scale ?? 4
  const fw = manifest.frameWidth
  const fh = manifest.frameHeight
  const row = manifest.animations.idle.row
  const layers = [stageUrl(props.stage), ...props.cosmetics.map((id) => urlOf(COSMETICS, id)).filter((u): u is string => !!u)]
  // Cadre de fw×fh pixels agrandi par transform (pas besoin de connaître la taille de la feuille),
  // la feuille décalée pour montrer la 1re frame de la ligne "idle".
  return (
    <div className="pet-preview" style={{ width: fw * scale, height: fh * scale }} aria-hidden>
      <div style={{ width: fw, height: fh, transform: `scale(${scale})` }}>
        {layers.map((url, i) => (
          <img key={`${url}-${i}`} src={url} alt="" style={{ top: -row * fh }} draggable={false} />
        ))}
      </div>
    </div>
  )
}
