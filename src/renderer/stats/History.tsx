// Onglet History : récap de la semaine (à partager en image), 7 derniers jours, calendrier de
// l'année et records personnels.
import { memo, useEffect, useMemo, useRef, useState } from 'react'
import { LEVEL_MINUTES, records, shiftKey, yearGrid } from '@game/history'
import { DEFAULT_NAME } from '@game/profile'
import { type DayStats, emptyDay } from '@shared/activity'
import { formatDuration } from '@shared/format'
import type { GameView } from '@shared/game'
import { toast } from '../ui/celebrate'
import { Icon } from '../ui/Icon'
import type { IconName } from '../ui/icons'
import { Bars } from './Bars'
import { PetWithEffects, effectsOf, equippedIds } from './bits'

const weekday = (key: string): string =>
  new Date(`${key}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' })

function sum(days: DayStats[]): DayStats & { daysCoded: number } {
  const total = { ...emptyDay(), daysCoded: 0 }
  for (const d of days) {
    total.activeSeconds += d.activeSeconds
    total.keys += d.keys
    total.saves += d.saves
    total.linesAdded += d.linesAdded
    total.linesRemoved += d.linesRemoved
    total.commits += d.commits
    total.points += d.points
    total.longestSessionSeconds = Math.max(total.longestSessionSeconds, d.longestSessionSeconds)
    if (d.activeSeconds >= 15 * 60) total.daysCoded++
    for (const [k, v] of Object.entries(d.byApp)) total.byApp[k] = (total.byApp[k] ?? 0) + v
    for (const [k, v] of Object.entries(d.byLanguage)) total.byLanguage[k] = (total.byLanguage[k] ?? 0) + v
  }
  return total
}

export function HistoryTab(props: {
  todayKey: string
  today: DayStats
  game: GameView
  appName(id: string): string
}): React.JSX.Element {
  const { game } = props
  const recap = useRef<HTMLElement>(null)
  const [shooting, setShooting] = useState(false)
  const [history, setHistory] = useState<Record<string, DayStats> | null>(null)
  useEffect(() => {
    void window.devpetApp.getHistory(400).then(setHistory)
  }, [props.todayKey])
  if (!history) return <p className="muted">Loading…</p>

  // Aujourd'hui vient du direct (l'historique chargé une fois serait en retard).
  const get = (key: string): DayStats => (key === props.todayKey ? props.today : (history[key] ?? emptyDay()))
  const thisWeekKeys = Array.from({ length: 7 }, (_, i) => shiftKey(props.todayKey, i - 6))
  const lastWeekKeys = Array.from({ length: 7 }, (_, i) => shiftKey(props.todayKey, i - 13))
  const week = sum(thisWeekKeys.map(get))
  const previous = sum(lastWeekKeys.map(get))
  const max = Math.max(...thisWeekKeys.map((k) => get(k).activeSeconds), 1)
  const bestKey = thisWeekKeys.reduce((a, b) => (get(b).activeSeconds > get(a).activeSeconds ? b : a))
  const topLanguage = Object.entries(week.byLanguage)
    .filter(([l]) => l !== 'Other')
    .sort((a, b) => b[1] - a[1])[0]?.[0]
  const change =
    previous.activeSeconds > 0
      ? Math.round(((week.activeSeconds - previous.activeSeconds) / previous.activeSeconds) * 100)
      : null

  /** Copie le récap en image, sans le bouton. */
  const share = async (): Promise<void> => {
    setShooting(true)
    recap.current!.scrollIntoView({ block: 'nearest' })
    await new Promise((done) => setTimeout(done, 150))
    const r = recap.current!.getBoundingClientRect()
    const ok = await window.devpetApp.copyPhoto({ x: r.x - 3, y: r.y - 3, width: r.width + 6, height: r.height + 6 })
    setShooting(false)
    toast(
      ok
        ? { icon: 'camera', title: 'Recap copied', body: 'Paste it anywhere to share your week.', kind: 'success' }
        : { icon: 'warning', title: "Couldn't copy the recap", kind: 'error' }
    )
  }
  const worn = equippedIds(game)

  return (
    <>
      <section className="panel recap" ref={recap}>
        <div className="recap-top">
          <div className="grow">
            <div className="header-line">
              <h2>{shooting ? `${game.petName || DEFAULT_NAME}'s week` : 'Weekly recap'}</h2>
              {!shooting && (
                <button onClick={() => void share()} title="Copy this recap as a picture">
                  <Icon name="camera" /> Copy as image
                </button>
              )}
            </div>
            <div className="hero row wrap">
              <span className="big">{formatDuration(week.activeSeconds)}</span>
              <span className="muted">last 7 days</span>
              {change !== null && (
                <span className={change >= 0 ? 'badge' : 'badge warn'}>
                  {change >= 0 ? '▲' : '▼'} {Math.abs(change)}% vs previous week
                </span>
              )}
            </div>
            <p className="flush">
              {week.activeSeconds === 0 ? (
                'No coding this week yet. Your pet is waiting!'
              ) : (
                <>
                  You coded <strong>{week.daysCoded} of 7 days</strong>
                  {topLanguage && (
                    <>
                      , mostly in <strong>{topLanguage}</strong>
                    </>
                  )}
                  . Best day: <strong>{weekday(bestKey)}</strong> ({formatDuration(get(bestKey).activeSeconds)}).
                  Longest session: <strong>{formatDuration(week.longestSessionSeconds)}</strong>.
                </>
              )}
            </p>
          </div>
          <PetWithEffects
            stage={game.stage.stage}
            cosmetics={worn}
            {...effectsOf(game, worn)}
            trail={null}
            scale={4}
            anim={shooting ? 'happy' : 'idle'}
          />
        </div>
        <div className="stats-grid">
          <Stat icon="commit" label="Commits" value={week.commits} />
          <Stat icon="page" label="Lines" value={`+${week.linesAdded} / −${week.linesRemoved}`} />
          <Stat icon="floppy" label="Saves" value={week.saves} />
          <Stat icon="sparkle" label="Progress points" value={Math.floor(week.points)} />
        </div>
      </section>

      <section className="panel">
        <h2>Last 7 days</h2>
        <div className="week-bars" aria-label="Coding time per day">
          {thisWeekKeys.map((k) => {
            const s = get(k).activeSeconds
            return (
              <div
                key={k}
                className={`col ${k === props.todayKey ? 'today' : ''}`}
                title={`${weekday(k)} ${k}: ${formatDuration(s)}`}
              >
                <span className="muted small">{s ? formatDuration(s) : ''}</span>
                <div className={s ? '' : 'empty'} style={{ height: `${Math.max(2, (s / max) * 80)}%` }} />
              </div>
            )
          })}
        </div>
        <div className="week-bars" style={{ height: 'auto', marginTop: 4 }}>
          {thisWeekKeys.map((k) => (
            <span key={k} className="muted small" style={{ textAlign: 'center' }}>
              {k === props.todayKey ? 'Today' : weekday(k)}
            </span>
          ))}
        </div>
      </section>

      <Year history={history} todayKey={props.todayKey} today={props.today} />

      <section className="panel grid-2-inner">
        <div>
          <h2>This week by app</h2>
          <Bars data={week.byApp} labelOf={props.appName} />
        </div>
        <div>
          <h2>This week by language</h2>
          <Bars data={week.byLanguage} />
        </div>
      </section>
    </>
  )
}

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const longDate = (key: string): string =>
  new Date(`${key}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
const monthOf = (key: string): string =>
  new Date(`${key}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' })
const LEVEL_TEXT = [
  'Nothing',
  ...LEVEL_MINUTES.map((m) => `Under ${formatDuration(m * 60)}`),
  `${formatDuration(LEVEL_MINUTES.at(-1)! * 60)} or more`
]

/**
 * Plus de 370 cases : redessinées au plus une fois par minute, pas à chaque seconde où la journée
 * avance.
 */
const Year = memo(YearCalendar, (a, b) => {
  const same = (x: typeof a): string => [x.todayKey, Math.floor(x.today.activeSeconds / 60), x.today.commits].join()
  return a.history === b.history && same(a) === same(b)
})

function YearCalendar(props: { history: Record<string, DayStats>; todayKey: string; today: DayStats }): React.JSX.Element {
  const { history, todayKey, today } = props
  const { weeks, best } = useMemo(() => {
    const days = { ...history, [todayKey]: today }
    return { weeks: yearGrid(days, todayKey), best: records(days) }
  }, [history, todayKey, today])
  return (
    <section className="panel">
      <div className="header-line">
        <h2>Past year</h2>
        <div className="year-legend small muted" aria-label="Legend">
          {LEVEL_TEXT.map((text, i) => (
            <span key={text} className={`day l${i}`} title={text} />
          ))}
          <span>{formatDuration(LEVEL_MINUTES.at(-1)! * 60)} or more</span>
        </div>
      </div>
      <div className="year" role="img" aria-label={`${best.daysCoded} days coded in the past year`}>
        <div className="year-days muted tiny">
          <span>Mon</span>
          <span>Wed</span>
          <span>Fri</span>
        </div>
        {weeks.map((week, w) => {
          const first = week[0]!.key
          const newMonth = w > 0 && monthOf(first) !== monthOf(weeks[w - 1]![0]!.key)
          return (
            <div key={first} className="year-week">
              <span className="year-month muted tiny">{newMonth ? monthOf(first) : ''}</span>
              {week.map((c, d) =>
                c ? (
                  <span
                    key={c.key}
                    className={`day l${c.level} ${c.key === todayKey ? 'now' : ''}`}
                    title={`${longDate(c.key)}: ${c.seconds >= 60 ? formatDuration(c.seconds) : 'no coding'}`}
                  />
                ) : (
                  <span key={d} className="day none" />
                )
              )}
            </div>
          )
        })}
      </div>
      <div className="stats-grid">
        <Stat
          icon="hourglass"
          label={`Coded on ${best.daysCoded} day${best.daysCoded === 1 ? '' : 's'}`}
          value={formatDuration(best.totalSeconds)}
        />
        {best.bestDay && (
          <Stat
            icon="trophy"
            label={`Best day, ${longDate(best.bestDay.key)}`}
            value={formatDuration(best.bestDay.seconds)}
          />
        )}
        {best.longestSession && (
          <Stat
            icon="shoe"
            label={`Longest session, ${longDate(best.longestSession.key)}`}
            value={formatDuration(best.longestSession.seconds)}
          />
        )}
        {best.mostCommits && (
          <Stat
            icon="commit"
            label={`Most commits, ${longDate(best.mostCommits.key)}`}
            value={best.mostCommits.count}
          />
        )}
        {best.favoriteHour !== null && <Stat icon="clock" label="Favorite hour" value={`${best.favoriteHour}:00`} />}
        {best.favoriteWeekday !== null && (
          <Stat icon="calendar" label="Favorite weekday" value={WEEKDAYS[best.favoriteWeekday]!} />
        )}
        {best.topLanguage && <Stat icon="page" label="Top language" value={best.topLanguage} />}
      </div>
    </section>
  )
}

export function Stat({
  label,
  value,
  icon
}: {
  label: string
  value: string | number
  icon?: IconName
}): React.JSX.Element {
  return (
    <div className="stat">
      {icon && <Icon name={icon} scale={3} />}
      <div className="value">{typeof value === 'number' ? value.toLocaleString('en-US') : value}</div>
      <div className="label">{label}</div>
    </div>
  )
}
