// Fenêtre de stats (React). Phase 2 : le panneau "Today", alimenté en direct par le tracker.
import { StrictMode, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import type { LiveStatus } from '@shared/activity'
import { formatDuration } from '@shared/format'
import { useLiveStatus } from '../ui/hooks'
import '../ui/styles.css'

const STATE_LABEL: Record<LiveStatus['state'], string> = {
  coding: 'Coding',
  idle: 'Idle',
  'not-coding': 'Not in a code app',
  paused: 'Tracking paused'
}

/** La journée de code commence à 4 h : on affiche les heures dans cet ordre. */
const HOUR_ORDER = Array.from({ length: 24 }, (_, i) => (i + 4) % 24)

/** id d'app → nom affiché (les stats sont stockées par id). */
function useAppNames(): (id: string) => string {
  const [names, setNames] = useState<Record<string, string>>({})
  useEffect(() => {
    void window.devpetApp
      .getSettings()
      .then((s) => setNames(Object.fromEntries(s.tracking.apps.map((a) => [a.id, a.name]))))
  }, [])
  return (id) => names[id] ?? id
}

function StatsApp(): React.JSX.Element {
  const status = useLiveStatus()
  const appName = useAppNames()
  if (!status) return <p className="muted">Loading…</p>
  return (
    <>
      <h1>Stats</h1>
      {status.error && <div className="error-banner">{status.error}</div>}
      <Today status={status} appName={appName} />
    </>
  )
}

function Today({ status, appName }: { status: LiveStatus; appName: (id: string) => string }): React.JSX.Element {
  const d = status.today
  const maxHour = Math.max(...d.byHour, 1)
  return (
    <section className="panel">
      <h2>Today</h2>
      <div className="hero">
        <span className="big">{formatDuration(d.activeSeconds)}</span>
        <span className="badge">
          <span className={`dot ${status.state === 'not-coding' ? '' : status.state}`} />
          {STATE_LABEL[status.state]}
          {status.state === 'coding' && status.appName && ` in ${status.appName}`}
          {status.language && ` · ${status.language}`}
        </span>
        {status.sessionSeconds > 0 && (
          <span className="muted">session {formatDuration(status.sessionSeconds)}</span>
        )}
      </div>

      <div className="stats-grid">
        <Stat label="Progress points" value={Math.floor(d.points)} />
        <Stat label="Keystrokes" value={d.keys} />
        <Stat label="Clicks" value={d.clicks} />
        <Stat label="Saves" value={d.saves} />
        <Stat label="Lines" value={`+${d.linesAdded} / −${d.linesRemoved}`} />
        <Stat label="Commits" value={d.commits} />
        <Stat label="Longest session" value={formatDuration(d.longestSessionSeconds)} />
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginTop: 16 }}>
        <div>
          <h2>By app</h2>
          <Bars data={d.byApp} labelOf={appName} />
        </div>
        <div>
          <h2>By language</h2>
          <Bars data={d.byLanguage} />
        </div>
      </div>

      <h2 style={{ marginTop: 16 }}>By hour</h2>
      <div className="hours" aria-label="Coding time by hour">
        {HOUR_ORDER.map((h) => (
          <div
            key={h}
            className={d.byHour[h] ? '' : 'empty'}
            style={{ height: `${Math.max(3, (d.byHour[h]! / maxHour) * 100)}%` }}
            title={`${h}:00 — ${formatDuration(d.byHour[h]!)}`}
          />
        ))}
      </div>
      <div className="hour-labels">
        {HOUR_ORDER.map((h) => (
          <span key={h}>{h % 4 === 0 ? h : ''}</span>
        ))}
      </div>
    </section>
  )
}

function Stat({ label, value }: { label: string; value: string | number }): React.JSX.Element {
  return (
    <div className="stat">
      <div className="value">{typeof value === 'number' ? value.toLocaleString('en-US') : value}</div>
      <div className="label">{label}</div>
    </div>
  )
}

/** Barres horizontales triées, en secondes. */
export function Bars({
  data,
  labelOf = (k) => k
}: {
  data: Record<string, number>
  labelOf?: (key: string) => string
}): React.JSX.Element {
  const entries = Object.entries(data).sort((a, b) => b[1] - a[1])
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

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <StatsApp />
  </StrictMode>
)
