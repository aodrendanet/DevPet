// Fenêtre de réglages (React). Chaque modification est envoyée tout de suite au main, qui la
// valide (normalizeTracking), l'enregistre dans config.json et l'applique au tracker à chaud.
import { StrictMode, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import type { CodeApp } from '@shared/activity'
import type { AppSettings, PetPatch } from '@shared/ipc'
import type { TrackingSettings } from '@shared/types'
import { useFriends, useLiveStatus } from '../ui/hooks'
import { Updates } from './Updates'
import '../ui/styles.css'

const splitPatterns = (text: string): string[] =>
  text
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean)

function SettingsApp(): React.JSX.Element {
  const [tracking, setTracking] = useState<TrackingSettings | null>(null)
  const [settings, setSettings] = useState<AppSettings | null>(null)
  const status = useLiveStatus()

  useEffect(() => {
    void window.devpetApp.getSettings().then((s) => {
      setTracking(s.tracking)
      setSettings(s)
    })
  }, [])

  if (!tracking || !settings) return <p className="muted">Loading…</p>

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

      <PetSection settings={settings} onChange={setSettings} />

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
        <h2>General</h2>
        <div className="row">
          <input
            type="checkbox"
            id="autostart"
            disabled={settings.autoStart === null}
            checked={settings.autoStart === true}
            onChange={(e) => void window.devpetApp.setAutoStart(e.target.checked).then(setSettings)}
          />
          <label htmlFor="autostart">
            Start Devpet with Windows
            {settings.autoStart === null && <span className="muted small"> (installed app only)</span>}
          </label>
        </div>
        <div className="row">
          <input
            type="checkbox"
            id="notifications"
            checked={settings.notifications}
            onChange={(e) => void window.devpetApp.setNotifications(e.target.checked).then(setSettings)}
          />
          <label htmlFor="notifications">Notify me about achievements, evolutions, levels and streaks</label>
        </div>
      </section>

      <Updates />

      <Friends />

      <Integrations settings={settings} onChange={setSettings} />

      <section className="panel">
        <h2>Privacy</h2>
        <p className="small" style={{ margin: 0 }}>
          Devpet counts <em>how many</em> keys and clicks you make, never <em>which</em> ones, and only listens while a
          code app is in front. It never reads window titles or commit messages; it only opens a new file to count its
          lines. Only durations and counters are saved, on this computer. Devpet asks GitHub whether a new version
          exists (you can turn that off above). None of your data is sent anywhere unless you create a Friends account: then only your weekly totals (coding time, commits), streak, level and your pet (name, look,
          mood, achievements, flowers, Hotfix scores) are shared, plus your room if you open it
          and where your pet is when you throw it to a friend.
        </p>
      </section>
    </>
  )
}

const SIZES = [
  { scale: 2, label: 'Small' },
  { scale: 3, label: 'Medium' },
  { scale: 4, label: 'Large' },
  { scale: 5, label: 'Huge' }
]
const SPEEDS = [
  { walkSpeed: 22, label: 'Slow' },
  { walkSpeed: 40, label: 'Normal' },
  { walkSpeed: 75, label: 'Fast' }
]

function PetSection({ settings, onChange }: { settings: AppSettings; onChange(s: AppSettings): void }): React.JSX.Element {
  const set = (patch: PetPatch): void => void window.devpetApp.setPet(patch).then(onChange)
  return (
    <section className="panel">
      <h2>Pet</h2>
      <div className="row">
        <span className="setting-name">Size</span>
        <div className="segmented grow">
          {SIZES.map((s) => (
            <button key={s.scale} aria-pressed={settings.pet.scale === s.scale} onClick={() => set({ scale: s.scale })}>
              {s.label}
            </button>
          ))}
        </div>
      </div>
      <div className="row">
        <span className="setting-name">Walking speed</span>
        <div className="segmented grow">
          {SPEEDS.map((s) => (
            <button key={s.walkSpeed} aria-pressed={settings.pet.walkSpeed === s.walkSpeed} onClick={() => set({ walkSpeed: s.walkSpeed })}>
              {s.label}
            </button>
          ))}
        </div>
      </div>
      <div className="row">
        <input type="checkbox" id="bubbles" checked={settings.bubbles} onChange={(e) => set({ bubbles: e.target.checked })} />
        <label htmlFor="bubbles">Let my pet talk in small speech bubbles</label>
      </div>
      <div className="row">
        <input type="checkbox" id="breaks" checked={settings.breaks} onChange={(e) => set({ breaks: e.target.checked })} />
        <label htmlFor="breaks">Suggest a break after 50 minutes of coding in a row</label>
      </div>
      <p className="muted small">Click your pet to cuddle it, drag it to move it, and right-click it for its menu.
        Once you have friends, you can even throw it onto their desktop: see the Friends tab.</p>
    </section>
  )
}

function Friends(): React.JSX.Element | null {
  const status = useFriends()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  if (!status?.configured) return null
  const remove = async (): Promise<void> => {
    if (!window.confirm('Delete your Friends account? Your entry disappears from the leaderboard. Your local stats stay.'))
      return
    setBusy(true)
    const result = await window.devpetApp.friendsDelete()
    setBusy(false)
    setError(result.ok ? null : result.error)
  }
  return (
    <section className="panel">
      <h2>Friends</h2>
      {status.signedIn ? (
        <>
          <div className="row">
            <span className="grow small">
              Signed in as <strong>{status.username}</strong> <span className="muted">({status.email})</span>
            </span>
            <button disabled={busy} onClick={() => void window.devpetApp.friendsSignOut()}>
              Sign out
            </button>
            <button className="link" disabled={busy} onClick={() => void remove()}>
              Delete account
            </button>
          </div>
          {(error ?? status.error) && <p className="warn small">{error ?? status.error}</p>}
        </>
      ) : (
        <p className="small" style={{ margin: 0 }}>
          Not signed in. Create an account in the Friends tab of the Stats window to join the leaderboard.
        </p>
      )}
    </section>
  )
}

function Integrations(props: { settings: AppSettings; onChange(s: AppSettings): void }): React.JSX.Element {
  const { integrations: integ, integrationsError } = props.settings
  const [port, setPort] = useState(String(integ.port))
  useEffect(() => setPort(String(integ.port)), [integ.port])
  const update = (patch: Partial<{ localServer: boolean; port: number }>): void =>
    void window.devpetApp
      .setIntegrations({ localServer: integ.localServer, port: integ.port, ...patch })
      .then(props.onChange)

  const base = `http://127.0.0.1:${integ.port}`
  const notify = `curl.exe -s -X POST -H "X-Devpet-Token: ${integ.token}" ${base}/event/build-failed`
  return (
    <section className="panel">
      <h2>Integrations</h2>
      <div className="row">
        <input
          type="checkbox"
          id="local-server"
          checked={integ.localServer}
          onChange={(e) => update({ localServer: e.target.checked })}
        />
        <label htmlFor="local-server" className="grow">
          Local server on 127.0.0.1 (build notifications, OBS overlay)
        </label>
        <label htmlFor="port" className="muted small">
          Port
        </label>
        <input
          id="port"
          type="number"
          min={1024}
          max={65535}
          style={{ width: 84 }}
          value={port}
          onChange={(e) => setPort(e.target.value)}
          onBlur={() => Number(port) !== integ.port && update({ port: Number(port) })}
        />
      </div>
      {integrationsError && <p className="warn small">{integrationsError}</p>}
      {integ.localServer && !integrationsError && (
        <>
          <p className="small" style={{ marginBottom: 6 }}>
            Make your pet panic when a build fails: append this to your build command (only this computer can reach
            it, and it needs the secret token).
          </p>
          <CopyLine text={`npm run build || ${notify}`} />
          <p className="muted small" style={{ margin: '6px 0' }}>
            Or call it from any build script; <code>/event/build-passed</code> makes the pet happy.
          </p>
          <p className="small" style={{ marginBottom: 6 }}>
            Stream overlay: in OBS, add a <strong>Browser</strong> source with this URL (add{' '}
            <code>&amp;stats=0</code> for the pet alone, <code>&amp;scale=6</code> to make it bigger).
          </p>
          <CopyLine text={`${base}/obs?token=${integ.token}`} />
          <div className="row">
            <button
              onClick={() => void window.devpetApp.regenerateToken().then(props.onChange)}
              title="The old token stops working"
            >
              Regenerate token
            </button>
          </div>
        </>
      )}
    </section>
  )
}

function CopyLine({ text }: { text: string }): React.JSX.Element {
  const [copied, setCopied] = useState(false)
  return (
    <div className="row">
      <input type="text" readOnly className="grow" value={text} onFocus={(e) => e.currentTarget.select()} aria-label="Copyable text" />
      <button
        onClick={() =>
          void navigator.clipboard.writeText(text).then(() => {
            setCopied(true)
            setTimeout(() => setCopied(false), 1500)
          })
        }
      >
        {copied ? 'Copied' : 'Copy'}
      </button>
    </div>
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
