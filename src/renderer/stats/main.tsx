// Fenêtre de stats (React) : Today (direct), Week (récap hebdo), Pet, Shop, Achievements, Friends.
import { StrictMode, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import type { LiveStatus } from '@shared/activity'
import { formatDuration } from '@shared/format'
import type { GameView } from '@shared/game'
import { useFriends, useLiveStatus } from '../ui/hooks'
import '../ui/styles.css'
import { Bars } from './Bars'
import { FriendsTab } from './FriendsTab'
import { ACHIEVEMENT_ICON, AchievementsTab, Coins, PetTab, ShopTab, equippedIds } from './GameTabs'
import { PetPreview } from './PetPreview'
import { confetti, toast } from '../ui/celebrate'
import { Toaster } from '../ui/Toaster'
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
const TAB_ICON: Record<Tab, string> = { Today: '⏱️', Week: '📅', Pet: '🐾', Shop: '🛍️', Achievements: '🏆', Friends: '👥' }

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

/**
 * Célèbre ce qui arrive PENDANT que la fenêtre est ouverte (niveau, succès, évolution) : on
 * compare chaque nouvelle vue à la précédente. Les achats sont fêtés par la boutique elle-même.
 */
function useCelebrations(game: GameView | null): void {
  const prev = useRef<GameView | null>(null)
  useEffect(() => {
    const before = prev.current
    prev.current = game
    if (!before || !game) return
    if (game.stage.stage > before.stage.stage) {
      confetti(undefined, 160)
      toast({ icon: '🌟', title: `Evolved into ${game.stage.name}!`, body: 'Your pet has a brand new look.', kind: 'gold' }, 6000)
    } else if (game.level.level > before.level.level) {
      confetti(undefined, 100)
      toast({ icon: '⬆️', title: `Level ${game.level.level}!`, body: 'Keep coding, your pet is getting stronger.', kind: 'success' })
    }
    for (const a of game.achievements) {
      const old = before.achievements.find((x) => x.id === a.id)
      if (a.unlockedAt !== null && old?.unlockedAt === null) {
        confetti(undefined, 80)
        toast({ icon: ACHIEVEMENT_ICON[a.id] ?? '🏆', title: `Achievement: ${a.name}`, body: `${a.description} · +${a.reward} coins`, kind: 'gold' }, 5000)
      }
    }
  }, [game])
}

function StatsApp(): React.JSX.Element {
  const status = useLiveStatus()
  const game = useGame()
  const appName = useAppNames()
  // Ouvrir la fenêtre sur un onglet précis : stats/index.html#Shop
  const initial = TABS.find((t) => t === decodeURIComponent(location.hash.slice(1))) ?? 'Today'
  const [tab, setTab] = useState<Tab>(initial)
  const friends = useFriends()
  useCelebrations(game)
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
  const xpPct = (game.level.into / game.level.span) * 100
  return (
    <>
      <header className="app-header">
        <div className="avatar">
          <PetPreview stage={game.stage.stage} cosmetics={equippedIds(game)} scale={1.5} />
        </div>
        <div className="grow">
          <h1>Devpet</h1>
          <div className="header-sub">
            <span className="level-badge sm">LV {game.level.level}</span>
            <div className="progress xp mini" title={`${Math.floor(game.level.into)} / ${game.level.span} XP`}>
              <div style={{ width: `${xpPct}%` }} />
            </div>
            <span className="muted small">{game.stage.name}</span>
          </div>
        </div>
        <span className="pill" title="Coins">
          <Coins value={game.coins} />
        </span>
        <span className={`pill streak-pill ${game.streak.current > 0 ? 'lit' : ''}`} title="Streak (days)">
          🔥 {game.streak.current}
        </span>
      </header>
      <nav className="tabs" role="tablist">
        {TABS.map((t) => (
          <button key={t} role="tab" aria-selected={t === tab} onClick={() => setTab(t)}>
            <span className="tab-icon" aria-hidden>
              {TAB_ICON[t]}
            </span>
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
      <div key={tab} className="tab-body">
        {tab === 'Today' && <Today status={status} appName={appName} />}
        {tab === 'Week' && <Week todayKey={status.dayKey} today={status.today} appName={appName} />}
        {tab === 'Pet' && <PetTab game={game} openShop={() => setTab('Shop')} />}
        {tab === 'Shop' && <ShopTab game={game} />}
        {tab === 'Achievements' && <AchievementsTab game={game} />}
        {tab === 'Friends' && <FriendsTab />}
      </div>
      <Toaster />
    </>
  )
}

/** Objectif du jour pour la série : 15 min. */
const STREAK_DAY_SECONDS = 15 * 60

function Today({ status, appName }: { status: LiveStatus; appName: (id: string) => string }): React.JSX.Element {
  const d = status.today
  const maxHour = Math.max(...d.byHour, 1)
  const goalPct = Math.min(100, (d.activeSeconds / STREAK_DAY_SECONDS) * 100)
  const secured = d.activeSeconds >= STREAK_DAY_SECONDS
  return (
    <>
      <section className="panel today-hero">
        <div className={`ring big-ring ${secured ? 'done' : ''}`} style={{ '--pct': `${goalPct}%` } as React.CSSProperties}>
          <span>{secured ? '✓' : `${Math.floor(goalPct)}%`}</span>
        </div>
        <div className="grow">
          <div className="eyebrow">Coded today</div>
          <div className="big">{formatDuration(d.activeSeconds)}</div>
          <div className="row" style={{ flexWrap: 'wrap', gap: 8, marginTop: 6 }}>
            <span className={`badge state-${status.state}`}>
              <span className={`dot ${status.state === 'not-coding' ? '' : status.state}`} />
              {STATE_LABEL[status.state]}
              {status.state === 'coding' && status.appName && ` in ${status.appName}`}
              {status.language && ` · ${status.language}`}
            </span>
            {status.sessionSeconds > 0 && <span className="badge">Session {formatDuration(status.sessionSeconds)}</span>}
          </div>
          <p className="muted small" style={{ margin: '8px 0 0' }}>
            {secured
              ? 'Today counts for your streak. Anything more is bonus coins!'
              : `${formatDuration(STREAK_DAY_SECONDS - d.activeSeconds)} more to keep your streak alive.`}
          </p>
        </div>
      </section>

      <div className="stats-grid">
        <Stat icon="✨" label="Progress points" value={Math.floor(d.points)} />
        <Stat icon="⌨️" label="Keystrokes" value={d.keys} />
        <Stat icon="🖱️" label="Clicks" value={d.clicks} />
        <Stat icon="💾" label="Saves" value={d.saves} />
        <Stat icon="📝" label="Lines" value={`+${d.linesAdded} / −${d.linesRemoved}`} />
        <Stat icon="🚀" label="Commits" value={d.commits} />
        <Stat icon="⏳" label="Longest session" value={formatDuration(d.longestSessionSeconds)} />
      </div>

      <section className="panel grid-2-inner">
        <div>
          <h2>By app</h2>
          <Bars data={d.byApp} labelOf={appName} />
        </div>
        <div>
          <h2>By language</h2>
          <Bars data={d.byLanguage} />
        </div>
      </section>

      <section className="panel">
        <h2>By hour</h2>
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
    </>
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <StatsApp />
  </StrictMode>
)
