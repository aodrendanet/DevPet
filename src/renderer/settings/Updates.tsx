// Section "Updates" des réglages : version installée, recherche et installation d'une mise à jour.
import { useEffect, useState } from 'react'
import type { UpdateView } from '@shared/ipc'

export function Updates(): React.JSX.Element | null {
  const [view, setView] = useState<UpdateView | null>(null)
  useEffect(() => {
    let alive = true
    void window.devpetApp.getUpdate().then((v) => alive && setView(v))
    const off = window.devpetApp.onUpdate(setView)
    return () => {
      alive = false
      off()
    }
  }, [])
  if (!view) return null
  const dev = view.state === 'unavailable'
  return (
    <section className="panel">
      <h2>Updates</h2>
      <div className="row">
        <span className="grow">{TEXT[view.state](view)}</span>
        {view.state === 'ready' ? (
          <button className="primary" onClick={() => void window.devpetApp.installUpdate()}>
            Restart to update
          </button>
        ) : (
          <button
            disabled={dev || view.state === 'checking' || view.state === 'downloading'}
            onClick={() => void window.devpetApp.checkUpdate()}
          >
            Check now
          </button>
        )}
      </div>
      <div className="row">
        <input
          type="checkbox"
          id="auto-update"
          checked={view.auto}
          disabled={dev}
          onChange={(e) => void window.devpetApp.setAutoUpdate(e.target.checked)}
        />
        <label htmlFor="auto-update">Look for new versions automatically</label>
      </div>
      <p className="muted small flush">Updates come from GitHub and install when you quit Devpet. Your progress is kept.</p>
    </section>
  )
}

const TEXT: Record<UpdateView['state'], (v: UpdateView) => string> = {
  unavailable: (v) => `Devpet ${v.version} (installed app only)`,
  idle: (v) => `Devpet ${v.version}`,
  checking: (v) => `Devpet ${v.version}. Looking for a new version…`,
  current: (v) => `Devpet ${v.version} is the latest version.`,
  downloading: (v) => `Downloading Devpet ${v.next}…`,
  ready: (v) => `Devpet ${v.next} is ready to install.`,
  error: (v) => `Devpet ${v.version}. Couldn't reach the update server, try again later.`
}
