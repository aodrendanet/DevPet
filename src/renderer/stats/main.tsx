// Fenêtre de stats (React) : Today (direct), Week (récap hebdo), Pet, Shop, Achievements, Friends.
import { StrictMode, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import type { LiveStatus } from '@shared/activity'
import { formatDuration } from '@shared/format'
import type { GameView } from '@shared/game'
import { useFriends, useLiveStatus } from '../ui/hooks'
import '../ui/styles.css'
import { Bars } from './Bars'
import { FriendsTab } from './FriendsTab'
import { AchievementsTab, PetTab, ShopTab } from './GameTabs'
import { Stat, Week } from './Week'

const STATE_LABEL: Record<LiveStatus['state'], string> = {
  coding: 'Coding',
  idle: 'Idle',
  'not-coding': 'Not in a code app',
  paused: 'Tracking paused'
}

/** La journée de code commence à 4 h : on affiche les heures dans cet ordre. */
const HOUR_ORDER = Array.from({ length: 24 }, (_, i) => (i + 4) % 24)

const TABS = ['Today', 'Week', 'Pet', 'Shop', 'Achievements', 'Friends'] as const
type Tab = (typeof TABS)[number]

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

function useGame(): GameView | null {
  const [game, setGame] = useState<GameView | null>(null)
  useEffect(() => {
    let alive = true
    void window.devpetApp.getGame().then((g) => alive && setGame(g))
    const off = window.devpetApp.onGame(setGame)
    return () => {
      alive = false
      off()
    }
  }, [])
  return game
}

function StatsApp(): React.JSX.Element {
  const status = useLiveStatus()
  const game = useGame()
  const appName = useAppNames()
  // Ouvrir la fenêtre sur un onglet précis : stats/index.html#Shop
  const initial = TABS.find((t) => t === decodeURIComponent(location.hash.slice(1))) ?? 'Today'
  const [tab, setTab] = useState<Tab>(initial)
  const friends = useFriends()
  // Le main peut demander un onglet (ex. clic sur la notification d'une demande d'ami).
  useEffect(
    () =>
      window.devpetApp.onOpenTab((t) => {
        const found = TABS.find((x) => x === t)
        if (found) setTab(found)
      }),
    []
  )
  if (!status || !game) return <p className="muted">Loading…</p>
  return (
    <>
      <div className="header-line">
        <h1 style={{ margin: 0 }}>Devpet</h1>
        <span className="muted">
          Level {game.level.level} · <span className="coins">{game.coins.toLocaleString('en-US')} coins</span> · 🔥{' '}
          {game.streak.current}
        </span>
      </div>
      <nav className="tabs" role="tablist">
        {TABS.map((t) => (
          <button key={t} role="tab" aria-selected={t === tab} onClick={() => setTab(t)}>
            {t}
            {t === 'Friends' && (friends?.incomingRequests ?? 0) > 0 && (
              <span className="count" title="Friend requests">
                {friends!.incomingRequests}
              </span>
            )}
          </button>
        ))}
      </nav>
      {status.error && <div className="error-banner">{status.error}</div>}
      {tab === 'Today' && <Today status={status} appName={appName} />}
      {tab === 'Week' && <Week todayKey={status.dayKey} today={status.today} appName={appName} />}
      {tab === 'Pet' && <PetTab game={game} />}
      {tab === 'Shop' && <ShopTab game={game} />}
      {tab === 'Achievements' && <AchievementsTab game={game} />}
      {tab === 'Friends' && <FriendsTab />}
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
        {status.sessionSeconds > 0 && <span className="muted">session {formatDuration(status.sessionSeconds)}</span>}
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

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <StatsApp />
  </StrictMode>
)
