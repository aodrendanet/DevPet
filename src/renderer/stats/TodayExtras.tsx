// Onglet Today : quêtes du jour, minuteur de concentration, rappel "ajoute un dossier".
import { useEffect, useState } from 'react'
import { formatDuration } from '@shared/format'
import type { GameView, QuestView } from '@shared/game'
import { Icon } from '../ui/Icon'

const amount = (q: QuestView, v: number): string =>
  q.unit === 'seconds' ? formatDuration(v) : Math.floor(v).toLocaleString('en-US')

export function Quests({ game }: { game: GameView }): React.JSX.Element {
  const done = game.quests.filter((q) => q.done).length
  return (
    <section className="panel">
      <div className="header-line">
        <h2>Daily quests</h2>
        <span className="small num-font">
          {done}/{game.quests.length}
        </span>
      </div>
      <ul className="quests">
        {game.quests.map((q) => (
          <li key={q.id} className={q.done ? 'done' : ''}>
            <div className="quest-line">
              <Icon name={q.done ? 'check' : 'quest'} />
              <span className="grow">{q.name}</span>
              <span className="coins">
                <Icon name="coin" />
                {q.reward}
              </span>
            </div>
            {!q.done && (
              <div className="row">
                <div className="progress grow">
                  <div style={{ width: `${(q.value / q.goal) * 100}%` }} />
                </div>
                <span className="muted tiny nowrap">
                  {amount(q, q.value)} / {amount(q, q.goal)}
                </span>
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}

const clock = (ms: number): string => {
  const s = Math.max(0, Math.ceil(ms / 1000))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

export function Focus({ game }: { game: GameView }): React.JSX.Element {
  const { running, options, done } = game.focus
  // L'affichage avance chaque seconde, seulement pendant une session.
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    if (!running) return
    setNow(Date.now())
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [running?.endsAt])

  return (
    <section className="panel focus-panel">
      <div className="header-line">
        <h2>Focus timer</h2>
        {done > 0 && <span className="muted small">{done} completed</span>}
      </div>
      {running ? (
        <>
          <div className="focus-clock" role="timer">
            {clock(running.endsAt - now)}
          </div>
          <div className="progress">
            <div style={{ width: `${Math.min(100, (1 - (running.endsAt - now) / (running.minutes * 60_000)) * 100)}%` }} />
          </div>
          <p className="muted small">Code for at least half of the {running.minutes} minutes to earn the coins.</p>
          <div className="row">
            <button onClick={() => void window.devpetApp.setFocus(null)}>Stop</button>
          </div>
        </>
      ) : (
        <>
          <div className="focus-options">
            {options.map((o) => (
              <button key={o.minutes} onClick={() => void window.devpetApp.setFocus(o.minutes)}>
                <span className="minutes">{o.minutes} min</span>
                <span className="coins">
                  <Icon name="coin" />
                  {o.reward}
                </span>
              </button>
            ))}
          </div>
          <p className="muted small">
            Pick a length and start coding. Devpet tells you when time is up, and pays if you coded at least half of it.
          </p>
        </>
      )}
    </section>
  )
}

/** Sans dossier suivi, sauvegardes, lignes et commits restent à zéro : on le dit, avec le bouton. */
export function ProjectHint(): React.JSX.Element | null {
  const [missing, setMissing] = useState(false)
  useEffect(() => {
    const check = (): void => void window.devpetApp.getSettings().then((s) => setMissing(s.tracking.folders.length === 0))
    check()
    window.addEventListener('focus', check)
    return () => window.removeEventListener('focus', check)
  }, [])
  if (!missing) return null
  return (
    <section className="panel hint-panel">
      <Icon name="commit" scale={3} />
      <span className="small grow">Add a project folder so Devpet can count your saves, changed lines and commits.</span>
      <button className="primary" onClick={() => void window.devpetApp.openSettings()}>
        Open settings
      </button>
    </section>
  )
}
