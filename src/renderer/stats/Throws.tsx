// "Throw your pet" (onglet Friends) : choisir chez qui il part quand on le jette hors de l'écran,
// accepter ou non les pets des amis sur son bureau, rappeler le sien.
import { useEffect, useState } from 'react'
import type { TravelView } from '@shared/travel'
import { toast } from '../ui/celebrate'
import { Icon } from '../ui/Icon'

function useTravel(): TravelView | null {
  const [view, setView] = useState<TravelView | null>(null)
  useEffect(() => {
    let alive = true
    const read = (): void => void window.devpetApp.getTravel().then((v) => alive && setView(v))
    read()
    const off = window.devpetApp.onTravel(setView)
    // Un ami peut ouvrir son bureau pendant que l'onglet est affiché ; sert aussi au compte à rebours.
    const timer = setInterval(read, 30_000)
    return () => {
      alive = false
      off()
      clearInterval(timer)
    }
  }, [])
  return view
}

export function Throws({ petName }: { petName: string }): React.JSX.Element | null {
  const view = useTravel()
  const [busy, setBusy] = useState(false)
  if (!view) return null
  const { away, visitor, candidates, target, deskOpen } = view

  const toggle = async (open: boolean): Promise<void> => {
    setBusy(true)
    const r = await window.devpetApp.setDeskOpen(open)
    setBusy(false)
    if (!r.ok) toast({ icon: 'warning', title: r.error, kind: 'error' }, 7000)
  }
  const aimed = candidates.some((c) => c.userId === target?.userId) ? target!.userId : null
  const minutes = away ? Math.max(1, Math.ceil((away.until - Date.now()) / 60_000)) : 0

  return (
    <section className="panel throws">
      <h2>Throw your pet to a friend</h2>
      {!view.available ? (
        <p className="muted small flush">
          This isn't set up on the friends server yet. Its owner needs to run supabase/migrations/005-throws.sql.
        </p>
      ) : (
        <>
          {away && (
            <div className="row trip">
              <Icon name="rocket" scale={3} />
              <span className="grow">
                {away.landed
                  ? `${petName} is at ${away.username}'s. Back in ${minutes} min, or earlier if it gets thrown back.`
                  : `${petName} is flying to ${away.username}'s…`}
              </span>
              <button onClick={() => void window.devpetApp.callPetBack()}>Call back</button>
            </div>
          )}
          {visitor && (
            <div className="row trip">
              <Icon name="heart" scale={3} />
              <span className="grow">
                {visitor.petName || 'A pet'} is visiting from {visitor.username}'s. Throw it off your screen to send it back.
              </span>
            </div>
          )}
          {candidates.length > 0 ? (
            <>
              <div className="row">
                <span className="setting-name">Throw to</span>
                <div className="chips grow">
                  <button className="chip" aria-pressed={aimed === null} onClick={() => void window.devpetApp.setThrowTarget(null)}>
                    Nobody
                  </button>
                  {candidates.map((c) => (
                    <button
                      key={c.userId}
                      className="chip"
                      aria-pressed={aimed === c.userId}
                      onClick={() => void window.devpetApp.setThrowTarget(c.userId)}
                    >
                      {c.username}
                    </button>
                  ))}
                </div>
              </div>
              <p className="muted small">
                {aimed
                  ? `Drag ${petName} up, then throw it hard past the left or right edge of your screen.`
                  : `${petName} bounces on the edges of your screen. Pick a friend to let it fly over to theirs.`}
              </p>
            </>
          ) : (
            <p className="muted small">None of your friends accept flying pets yet. They can turn it on right here, in their Friends tab.</p>
          )}
          <div className="row">
            <input type="checkbox" id="desk-open" checked={deskOpen} disabled={busy} onChange={(e) => void toggle(e.target.checked)} />
            <label htmlFor="desk-open">Let my friends throw their pet onto my desktop</label>
          </div>
          <p className="muted small flush">One visitor at a time, 10 minutes at most. Right-click it to send it home.</p>
        </>
      )}
    </section>
  )
}
