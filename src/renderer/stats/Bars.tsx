import { formatDuration } from '@shared/format'

/** Barres horizontales triées (valeurs en secondes). */
export function Bars({
  data,
  labelOf = (k) => k
}: {
  data: Record<string, number>
  labelOf?: (key: string) => string
}): React.JSX.Element {
  const entries = Object.entries(data)
    .filter(([, s]) => s >= 1)
    .sort((a, b) => b[1] - a[1])
  if (entries.length === 0) return <p className="muted small">Nothing yet.</p>
  const max = entries[0]![1]
  return (
    <div className="bars">
      {entries.map(([key, seconds]) => (
        <Bar key={key} label={labelOf(key)} seconds={seconds} max={max} />
      ))}
    </div>
  )
}

function Bar({ label, seconds, max }: { label: string; seconds: number; max: number }): React.JSX.Element {
  return (
    <>
      <span className="ellipsis" title={label}>
        {label}
      </span>
      <div className="bar-track">
        <div className="bar" style={{ width: `${(seconds / max) * 100}%` }} />
      </div>
      <span className="muted small" style={{ textAlign: 'right' }}>
        {formatDuration(seconds)}
      </span>
    </>
  )
}
