// La pièce en haut de l'onglet Home : on la regarde vivre, ou on l'aménage (RoomEditor). Connecté
// à Friends, le pet d'un ami y passe, et on voit les attentions reçues.
import { useEffect, useRef, useState } from 'react'
import { daylight, weatherAt } from '@game/daylight'
import type { LeaderboardEntry, ReceivedTreat } from '@shared/friends'
import type { GameView } from '@shared/game'
import type { RoomView } from '@shared/room'
import { toast } from '../../ui/celebrate'
import { useFriends } from '../../ui/hooks'
import { Icon } from '../../ui/Icon'
import { effectsOf, equippedIds } from '../bits'
import { TREAT_ICON, TREAT_RECEIVED, ago } from '../treats'
import type { PetLook } from './actor'
import { RoomCanvas } from './RoomCanvas'
import { RoomEditor } from './RoomEditor'

export const lookOf = (game: GameView): PetLook => {
  const cosmetics = equippedIds(game)
  return { stage: game.stage.stage, cosmetics, ...effectsOf(game, cosmetics) }
}

/** Le pet d'un ami ; ses effets viennent de son profil, s'il en a un. */
export const friendLook = (e: LeaderboardEntry): PetLook => ({
  stage: e.stage,
  cosmetics: e.cosmetics,
  aura: e.card?.aura ?? null,
  trail: e.card?.trail ?? null
})

const PHASE = { night: 'Night', dawn: 'Sunrise', day: 'Daytime', dusk: 'Sunset' } as const
const WEATHER = { clear: 'clear sky', cloudy: 'cloudy', rain: 'raining', snow: 'snowing' } as const

/** "Sunset, snowing" : ce qu'on voit par la fenêtre. */
function outside(): string {
  const now = new Date()
  return `${PHASE[daylight(now.getHours() + now.getMinutes() / 60, now).phase]}, ${WEATHER[weatherAt(now)]}`
}

export function Hearts({ cozy }: { cozy: RoomView['cozy'] }): React.JSX.Element {
  return (
    <span className="hearts" title={`Comfort: ${cozy.level} of ${cozy.max} hearts`}>
      {Array.from({ length: cozy.max }, (_, i) => (
        <Icon key={i} name="heart" className={i < cozy.level ? '' : 'off'} />
      ))}
    </span>
  )
}

/** Un ami différent passe toutes les 20 minutes. */
const VISIT_MS = 20 * 60_000

function useVisitors(): { guest: LeaderboardEntry | null; treats: ReceivedTreat[] } {
  const signedIn = useFriends()?.signedIn ?? false
  const [friends, setFriends] = useState<LeaderboardEntry[]>([])
  const [treats, setTreats] = useState<ReceivedTreat[]>([])
  useEffect(() => {
    if (!signedIn) {
      setFriends([])
      setTreats([])
      return
    }
    let alive = true
    void window.devpetApp.getLeaderboard().then((b) => {
      if (alive && !('error' in b)) setFriends(b.entries.filter((e) => !e.isMe))
    })
    void window.devpetApp.getTreats().then((t) => alive && setTreats(t))
    return () => {
      alive = false
    }
  }, [signedIn])
  const guest = friends.length ? friends[Math.floor(Date.now() / VISIT_MS) % friends.length]! : null
  return { guest, treats }
}

export function RoomPanel({ game, coding }: { game: GameView; coding: boolean }): React.JSX.Element {
  const [editing, setEditing] = useState(false)
  const view = useRef<HTMLDivElement>(null)
  const { guest, treats } = useVisitors()
  const { layout, cozy } = game.room
  const look = lookOf(game)
  if (editing) return <RoomEditor game={game} look={look} onClose={() => setEditing(false)} />

  const photo = async (): Promise<void> => {
    // Une partie sortie de l'écran ne peut pas être photographiée : on ramène la pièce entière.
    const canvas = view.current!.querySelector('canvas')!
    canvas.scrollIntoView({ block: 'nearest' })
    await new Promise((done) => setTimeout(done, 120))
    const r = canvas.getBoundingClientRect()
    const ok = await window.devpetApp.copyPhoto({ x: r.x, y: r.y, width: r.width, height: r.height })
    toast(
      ok
        ? { icon: 'camera', title: 'Photo copied', body: 'Paste it in a chat to show off your room.', kind: 'success' }
        : { icon: 'warning', title: "Couldn't take the photo", kind: 'error' }
    )
  }

  return (
    <section className="room-view" ref={view}>
      <RoomCanvas
        layout={layout}
        pets={guest ? [look, friendLook(guest)] : [look]}
        coding={coding}
        maxScale={5}
        onToggle={(index) =>
          void window.devpetApp.setRoom({
            ...layout,
            items: layout.items.map((it, i) => (i === index ? { ...it, off: !it.off } : it))
          })
        }
      />
      <div className="room-bar">
        <Hearts cozy={cozy} />
        <span className="muted small grow">
          {outside()}
          {guest && `. ${guest.card?.petName ? `${guest.card.petName}, ${guest.username}'s pet,` : `${guest.username}'s pet`} is visiting.`}
        </span>
        <button onClick={() => void photo()} title="Copy a picture of the room">
          <Icon name="camera" /> Photo
        </button>
        <button className="primary" onClick={() => setEditing(true)}>
          <Icon name="brush" /> Decorate
        </button>
      </div>
      {treats.length > 0 && (
        <ul className="room-visitors" aria-label="Received from friends">
          {treats.slice(0, 4).map((t) => (
            <li key={t.id} className="small">
              <Icon name={TREAT_ICON[t.kind]} />
              <span>
                <strong>{t.username}</strong> {TREAT_RECEIVED[t.kind]} <span className="muted">{ago(t.at)}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
