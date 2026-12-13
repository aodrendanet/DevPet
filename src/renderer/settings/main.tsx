// Fenêtre de réglages (React). Chaque modification est envoyée tout de suite au main, qui la
// valide (normalizeTracking), l'enregistre dans config.json et l'applique au tracker à chaud.
import { StrictMode, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import type { CodeApp } from '@shared/activity'
import type { TrackingSettings } from '@shared/types'
import { useLiveStatus } from '../ui/hooks'
import '../ui/styles.css'

const splitPatterns = (text: string): string[] =>
  text
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean)

function SettingsApp(): React.JSX.Element {
  const [tracking, setTracking] = useState<TrackingSettings | null>(null)
  const status = useLiveStatus()

  useEffect(() => {
    void window.devpetApp.getSettings().then((s) => setTracking(s.tracking))
  }, [])

  if (!tracking) return <p className="muted">Loading…</p>

  /** Applique localement, puis remplace par la version validée par le main. */
  const apply = (next: TrackingSettings): void => {
    setTracking(next)
    void window.devpetApp.setTracking(next).then(setTracking)
  }

  const updateApp = (id: string, patch: Partial<CodeApp>): void =>
    apply({ ...tracking, apps: tracking.apps.map((a) => (a.id === id ? { ...a, ...patch } : a)) })

  const addFolder = async (): Promise<void> => {
    const folder = await window.devpetApp.pickFolder()
    if (folder && !tracking.folders.includes(folder)) apply({ ...tracking, folders: [...tracking.folders, folder] })
  }

  const noGit = new Set(status?.foldersWithoutGit ?? [])

  return (
    <>
      <h1>Settings</h1>

      <section className="panel">
        <h2>Tracking</h2>
        <div className="row">
          <label htmlFor="idle">Pause after</label>
          <input
            id="idle"
            type="number"
            min={1}
            max={30}
            value={tracking.idleTimeoutMinutes}
            onChange={(e) => {
              const v = Number(e.target.value)
              if (Number.isFinite(v) && v >= 1) apply({ ...tracking, idleTimeoutMinutes: v })
            }}
          />
          <span>minutes without input</span>
        </div>
        <p className="muted small">
          Time only counts while a code app is in the foreground and you typed or clicked in it recently.
        </p>
      </section>

      <section className="panel">
        <h2>Code apps</h2>
        <p className="muted small" style={{ marginTop: 0 }}>
          Detected by process name. Patterns are comma-separated, case-insensitive, <code>*</code> matches anything.
        </p>
        {tracking.apps.map((app) => (
          <AppRow
            key={app.id}
            app={app}
            onToggle={(enabled) => updateApp(app.id, { enabled })}
            onPatterns={(processes) => processes.length > 0 && updateApp(app.id, { processes })}
            onRemove={() => apply({ ...tracking, apps: tracking.apps.filter((a) => a.id !== app.id) })}
          />
        ))}
        <AddApp
          existingIds={tracking.apps.map((a) => a.id)}
          onAdd={(app) => apply({ ...tracking, apps: [...tracking.apps, app] })}
        />
      </section>

      <section className="panel">
        <h2>Project folders</h2>
        <p className="muted small" style={{ marginTop: 0 }}>
          Saves in these folders count as progress. In a git repository, changed lines and your commits count too.
        </p>
        {tracking.folders.length === 0 && <p className="muted">No folder yet.</p>}
        {tracking.folders.map((folder) => (
          <div className="row" key={folder}>
            <span className="grow ellipsis" title={folder}>
              {folder}
            </span>
            {noGit.has(folder) && <span className="warn small">no git repo</span>}
            <button
              className="link"
              aria-label={`Remove ${folder}`}
              onClick={() => apply({ ...tracking, folders: tracking.folders.filter((f) => f !== folder) })}
            >
              Remove
            </button>
          </div>
        ))}
        <div className="row" style={{ marginTop: 10 }}>
          <button onClick={() => void addFolder()}>Add folder…</button>
        </div>
      </section>

      <section className="panel">
        <h2>Privacy</h2>
        <p className="small" style={{ margin: 0 }}>
          Devpet counts <em>how many</em> keys and clicks you make, never <em>which</em> ones. It never reads window
          titles, file contents or commit messages. Only durations and counters are saved, on this computer, and
          nothing is sent anywhere.
        </p>
      </section>
    </>
  )
}

function AppRow(props: {
  app: CodeApp
  onToggle(enabled: boolean): void
  onPatterns(processes: string[]): void
  onRemove(): void
}): React.JSX.Element {
  const { app } = props
  const [text, setText] = useState(app.processes.join(', '))
  useEffect(() => setText(app.processes.join(', ')), [app.processes])
  return (
    <div className="row">
      <input
        type="checkbox"
        id={`app-${app.id}`}
        checked={app.enabled}
        onChange={(e) => props.onToggle(e.target.checked)}
      />
      <label htmlFor={`app-${app.id}`} style={{ width: 130 }} className="ellipsis">
        {app.name}
      </label>
      <input
        type="text"
        className="grow"
        aria-label={`${app.name} process patterns`}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={() => props.onPatterns(splitPatterns(text))}
        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      />
      <button className="link" aria-label={`Remove ${app.name}`} onClick={props.onRemove}>
        Remove
      </button>
    </div>
  )
}

function AddApp(props: { existingIds: string[]; onAdd(app: CodeApp): void }): React.JSX.Element {
  const [name, setName] = useState('')
  const [patterns, setPatterns] = useState('')
  const processes = splitPatterns(patterns)
  const id = name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-')
  const valid = id.length > 0 && processes.length > 0 && !props.existingIds.includes(id)
  return (
    <form
      className="row"
      style={{ marginTop: 12 }}
      onSubmit={(e) => {
        e.preventDefault()
        if (!valid) return
        props.onAdd({ id, name: name.trim(), processes, enabled: true })
        setName('')
        setPatterns('')
      }}
    >
      <input type="text" placeholder="App name" value={name} onChange={(e) => setName(e.target.value)} style={{ width: 150 }} />
      <input
        type="text"
        className="grow"
        placeholder="process.exe, other*.exe"
        value={patterns}
        onChange={(e) => setPatterns(e.target.value)}
      />
      <button type="submit" className="primary" disabled={!valid}>
        Add app
      </button>
    </form>
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <SettingsApp />
  </StrictMode>
)
