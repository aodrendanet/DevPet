// Icône pixel art (voir icons.ts) rendue en SVG net : un pixel de la grille = `scale` pixels écran.
import { type IconName, iconPaths } from './icons'

export function Icon({ name, scale = 2, className, label }: {
  name: IconName
  scale?: number
  className?: string
  /** Texte lu par les lecteurs d'écran ; sans lui l'icône est décorative. */
  label?: string
}): React.JSX.Element {
  const { width, height, paths } = iconPaths(name)
  return (
    <svg
      className={`px-icon ${className ?? ''}`}
      width={width * scale}
      height={height * scale}
      viewBox={`0 0 ${width} ${height}`}
      shapeRendering="crispEdges"
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      {paths.map((p) => (
        <path key={p.color} fill={p.color} d={p.d} />
      ))}
    </svg>
  )
}
