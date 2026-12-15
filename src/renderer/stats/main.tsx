// Fenêtre de stats (React) : Today (direct), Home (pièce), Garden, Arcade, History, Shop, Awards,
// Friends.
import { StrictMode, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import type { LiveStatus } from '@shared/activity'
import { formatDuration } from '@shared/format'
import type { GameView } from '@shared/game'
import { useFriends, useLiveStatus } from '../ui/hooks'
import '../ui/styles.css'
import { ArcadeTab } from './Arcade'
import { Bars } from './Bars'
import { FriendsTab } from './FriendsTab'
import { GardenTab } from './Garden'
import { PetName } from './PetName'
import { ACHIEVEMENT_ICON, AchievementsTab, HomeTab, Pips, ShopTab } from './GameTabs'
import { Amber, Coins, equippedIds } from './bits'
import { PetPreview } from './PetPreview'
import { Focus, ProjectHint, Quests } from './TodayExtras'
import { confetti, toast } from '../ui/celebrate'
import { Toaster } from '../ui/Toaster'
import { Icon } from '../ui/Icon'
import type { IconName } from '../ui/icons'
import { HistoryTab, Stat } from './History'

const STATE_LABEL: Record<LiveStatus['state'], string> = {
  coding: 'Coding',
  idle: 'Idle',
  'not-coding': 'Not in a code app',
  paused: 'Tracking paused'
}

/** La journée de code commence à 4 h : on affiche les heures dans cet ordre. */
const HOUR_ORDER = Array.from({ length: 24 }, (_, i) => (i + 4) % 24)

const TABS = ['Today', 'Home', 'Garden', 'Arcade', 'History', 'Shop', 'Awards', 'Friends'] as const
type Tab = (typeof TABS)[number]
const TAB_ICON: Record<Tab, IconName> = {
  Today: 'clock',
  Home: 'home',
  Garden: 'sprout',
  Arcade: 'gamepad',
  History: 'calendar',
  Shop: 'bag',
  Awards: 'trophy',
  Friends: 'friends'
}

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
      toast({ icon: 'star', title: `Evolved into ${game.stage.name}`, body: 'Your pet has a brand new look.', kind: 'gold' }, 6000)
    } else if (game.level.level > before.level.level) {
      confetti(undefined, 100)
      toast({ icon: 'level-up', title: `Level ${game.level.level}`, body: 'Keep coding, your pet is getting stronger.', kind: 'success' })
    }
    for (const q of game.quests)
      if (q.done && before.quests.some((x) => x.id === q.id && !x.done))
        toast({ icon: 'quest', title: 'Quest done', body: `${q.name}. You won ${q.reward} coins.`, kind: 'success' })
    game.garden.pots.forEach((p, i) => {
      const old = before.garden.pots[i]
      if (p?.step === 4 && old?.id === p.id && old.step < 4)
        toast({ icon: 'tulip', title: `${p.name} in bloom`, body: 'Go pick it in the garden.', kind: 'gold' }, 6000)
    })
    if (game.focus.done > before.focus.done) {
      confetti(undefined, 90)
      toast({ icon: 'target', title: 'Focus session complete', body: 'Nice work. Take a short break.', kind: 'gold' }, 6000)
    }
    for (const a of game.achievements) {
      const old = before.achievements.find((x) => x.id === a.id)
      if (a.unlockedAt !== null && old?.unlockedAt === null) {
        confetti(undefined, 80)
        toast(
          { icon: ACHIEVEMENT_ICON[a.id] ?? 'trophy', title: a.name, body: `${a.description}. You won ${a.reward} coins.`, kind: 'gold' },
          5000
        )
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
          <PetPreview stage={game.stage.stage} cosmetics={equippedIds(game)} scale={2} />
        </div>
        <div className="grow">
          <PetName name={game.petName} />
          <div className="header-sub">
            <span className="level-badge">Lv {game.level.level}</span>
            <div className="progress xp mini" title={`${Math.floor(game.level.into)} / ${game.level.span} XP`}>
              <div style={{ width: `${xpPct}%` }} />
            </div>
            <span className="muted small">{game.stage.name}</span>
          </div>
        </div>
        <span className="counter" title="Coins">
          <Coins value={game.coins} />
        </span>
        <span className="counter" title="Amber, for chests">
          <Amber value={game.amber} />
        </span>
        <span className="counter" title={`${game.streak.current}-day streak`}>
          <Icon name="flame" className={game.streak.current > 0 ? '' : 'off'} />
          {game.streak.current}
        </span>
      </header>
      <nav className="tabs" role="tablist">
        {TABS.map((t) => (
          <button key={t} role="tab" aria-selected={t === tab} onClick={() => setTab(t)}>
            <Icon name={TAB_ICON[t]} />
            {t}
            {t === 'Garden' && game.garden.pots.some((p) => p?.step === 4) && (
              <span className="count ready" title="A flower is ready">
                !
              </span>
            )}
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
        {tab === 'Today' && <Today status={status} game={game} appName={appName} />}
        {tab === 'Garden' && <GardenTab game={game} coding={status.state === 'coding'} openHome={() => setTab('Home')} />}
        {tab === 'Arcade' && <ArcadeTab game={game} />}
        {tab === 'History' && <HistoryTab todayKey={status.dayKey} today={status.today} game={game} appName={appName} />}
        {tab === 'Home' && <HomeTab game={game} coding={status.state === 'coding'} openShop={() => setTab('Shop')} />}
        {tab === 'Shop' && <ShopTab game={game} />}
        {tab === 'Awards' && <AchievementsTab game={game} />}
        {tab === 'Friends' && <FriendsTab game={game} />}
      </div>
      <Toaster />
    </>
  )
}

/** Objectif du jour pour la série : 15 min. */
const STREAK_DAY_SECONDS = 15 * 60

function Today({ status, game, appName }: {
  status: LiveStatus
  game: GameView
  appName: (id: string) => string
}): React.JSX.Element {
  const d = status.today
  const maxHour = Math.max(...d.byHour, 1)
  const secured = d.activeSeconds >= STREAK_DAY_SECONDS
  return (
    <>
      <section className="panel today-hero">
        <div className="today-time">
          <div className="big">{formatDuration(d.activeSeconds)}</div>
          <div className="muted">coded today</div>
        </div>
        <div className="grow">
          <div className="row wrap">
            <span className={`badge state-${status.state}`}>
              <span className={`dot ${status.state}`} />
              {STATE_LABEL[status.state]}
              {status.state === 'coding' && status.appName && ` in ${status.appName}`}
              {status.language && ` (${status.language})`}
            </span>
            {status.sessionSeconds > 0 && <span className="badge">Session: {formatDuration(status.sessionSeconds)}</span>}
          </div>
          <div className="goal">
            <span className="small">Daily goal</span>
            <Pips
              total={15}
              on={Math.min(15, Math.floor(d.activeSeconds / 60))}
              label="Minutes coded toward the daily goal"
              className={secured ? 'done' : ''}
            />
            <span className="small num-font nowrap">{Math.min(15, Math.floor(d.activeSeconds / 60))}/15 min</span>
          </div>
          <p className="muted small flush">
            {secured
              ? 'Today counts for your streak. Anything more is bonus coins.'
              : `${formatDuration(STREAK_DAY_SECONDS - d.activeSeconds)} more to keep your streak alive.`}
          </p>
        </div>
      </section>

      <ProjectHint />
      <div className="grid-2">
        <Quests game={game} />
        <Focus game={game} />
      </div>

      <div className="stats-grid">
        <Stat icon="sparkle" label="Progress points" value={Math.floor(d.points)} />
        <Stat icon="key" label="Keystrokes" value={d.keys} />
        <Stat icon="mouse" label="Clicks" value={d.clicks} />
        <Stat icon="floppy" label="Saves" value={d.saves} />
        <Stat icon="page" label="Lines" value={`+${d.linesAdded} / −${d.linesRemoved}`} />
        <Stat icon="commit" label="Commits" value={d.commits} />
        <Stat icon="hourglass" label="Longest session" value={formatDuration(d.longestSessionSeconds)} />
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
              title={`${h}:00 to ${(h + 1) % 24}:00: ${formatDuration(d.byHour[h]!)}`}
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
