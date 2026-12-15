// Visite chez un ami : sa pièce, son pet et le nôtre, et une petite attention à laisser.
import { useEffect, useState } from 'react'
import { cozyLevel } from '@game/furniture'
import { type LeaderboardEntry, TREATS, type TreatKind } from '@shared/friends'
import type { GameView } from '@shared/game'
import type { RoomLayout } from '@shared/room'
import { confettiFrom, toast } from '../ui/celebrate'
import { Icon } from '../ui/Icon'
import { RoomCanvas } from './room/RoomCanvas'
import { Hearts, friendLook, lookOf } from './room/RoomPanel'
import { TREAT_ICON, TREAT_LABEL } from './treats'

/** Un envoi de totaux récent veut dire qu'il code en ce moment (synchro toutes les 15 min). */
const ACTIVE_MS = 20 * 60_000
export const isActive = (e: LeaderboardEntry): boolean => e.weekSeconds > 0 && Date.now() - e.updatedAt < ACTIVE_MS

export function RoomVisit({ friend, game, onBack }: {
  friend: LeaderboardEntry
  game: GameView
  onBack(): void
}): React.JSX.Element {
  const [layout, setLayout] = useState<RoomLayout | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [cheer, setCheer] = useState(0)

  useEffect(() => {
    let alive = true
    void window.devpetApp.visitRoom(friend.userId).then((r) => {
      if (!alive) return
      if ('error' in r) setError(r.error)
      else setLayout(r.layout)
    })
    return () => {
      alive = false
    }
  }, [friend.userId])

  const give = async (kind: TreatKind, el: HTMLElement): Promise<void> => {
    setBusy(true)
    const r = await window.devpetApp.sendTreat(friend.userId, kind)
    setBusy(false)
    if (!r.ok) return toast({ icon: 'warning', title: r.error, kind: 'error' })
    setCheer((n) => n + 1)
    confettiFrom(el, 40)
    toast({ icon: TREAT_ICON[kind], title: 'Delivered', body: `${friend.username} will see it on their desktop.`, kind: 'success' })
  }

  return (
    <>
      <div className="visit-head">
        <h2 className="title">{friend.username}'s room</h2>
        {layout && <Hearts cozy={cozyLevel(layout.items)} />}
        <button onClick={onBack}>Back to friends</button>
      </div>
      {error && <div className="error-banner">{error}</div>}
      {!layout && !error && <p className="muted">Knocking on the door…</p>}
      {layout && (
        <section className="room-view">
          <RoomCanvas layout={layout} pets={[friendLook(friend), lookOf(game)]} cheer={cheer} coding={isActive(friend)} maxScale={5} />
          <div className="room-bar">
            <div className="treats">
              {TREATS.map((t) => (
                <button key={t} disabled={busy} onClick={(e) => void give(t, e.currentTarget)}>
                  <Icon name={TREAT_ICON[t]} /> {TREAT_LABEL[t]}
                </button>
              ))}
            </div>
          </div>
        </section>
      )}
    </>
  )
}
