// Onglet "Week" : les 7 derniers jours de code et le récap hebdo (comparé à la semaine d'avant).
import { useEffect, useState } from 'react'
import { type DayStats, emptyDay } from '@shared/activity'
import { formatDuration } from '@shared/format'
import { Icon } from '../ui/Icon'
import type { IconName } from '../ui/icons'
import { Bars } from './Bars'

/** "2026-06-10" décalé de `delta` jours (UTC : pas de piège d'heure d'été). */
function shiftKey(key: string, delta: number): string {
  const [y, m, d] = key.split('-').map(Number) as [number, number, number]
  return new Date(Date.UTC(y, m - 1, d + delta)).toISOString().slice(0, 10)
}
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

export function Week(props: { todayKey: string; today: DayStats; appName(id: string): string }): React.JSX.Element {
  const [history, setHistory] = useState<Record<string, DayStats> | null>(null)
  useEffect(() => {
    void window.devpetApp.getHistory(14).then(setHistory)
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
    previous.activeSeconds > 0 ? Math.round(((week.activeSeconds - previous.activeSeconds) / previous.activeSeconds) * 100) : null

  return (
    <>
      <section className="panel">
        <h2>Weekly recap</h2>
        <div className="hero row wrap">
          <span className="big">{formatDuration(week.activeSeconds)}</span>
          <span className="muted">last 7 days</span>
          {change !== null && (
            <span className={change >= 0 ? 'badge' : 'badge warn'}>
              {change >= 0 ? '▲' : '▼'} {Math.abs(change)}% vs previous week
            </span>
          )}
        </div>
        <p style={{ marginTop: 0 }}>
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
              . Best day: <strong>{weekday(bestKey)}</strong> ({formatDuration(get(bestKey).activeSeconds)}). Longest
              session: <strong>{formatDuration(week.longestSessionSeconds)}</strong>.
            </>
          )}
        </p>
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
              <div key={k} className={`col ${k === props.todayKey ? 'today' : ''}`} title={`${weekday(k)} ${k}: ${formatDuration(s)}`}>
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

      <section className="panel grid-2-inner">
        <div>
          <h2>By app</h2>
          <Bars data={week.byApp} labelOf={props.appName} />
        </div>
        <div>
          <h2>By language</h2>
          <Bars data={week.byLanguage} />
        </div>
      </section>
    </>
  )
}

export function Stat({ label, value, icon }: { label: string; value: string | number; icon?: IconName }): React.JSX.Element {
  return (
    <div className="stat">
      {icon && <Icon name={icon} scale={3} />}
      <div className="value">{typeof value === 'number' ? value.toLocaleString('en-US') : value}</div>
      <div className="label">{label}</div>
    </div>
  )
}
