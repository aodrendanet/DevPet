// Aménagement de la pièce : glisser les meubles, les retourner, les ranger, en essayer de nouveaux
// avant de les acheter. Chaque geste terminé est enregistré (et peut être annulé).
//
// Un objet ou un papier peint pas encore acheté est "à l'essai" : visible ici, jamais envoyé au
// main. Un objet à l'essai est toujours le DERNIER de la liste.
import { useCallback, useEffect, useRef, useState } from 'react'
import { daylight } from '@game/daylight'
import {
  CATEGORIES,
  FURNITURE,
  type FurnitureCategory,
  type FurnitureDef,
  MAX_COPIES,
  MAX_PLACED,
  ROOM_W,
  SURFACES,
  type SurfaceDef,
  cozyLevel,
  cozyOf,
  flipItem,
  furnitureById,
  moveItem,
  removeItem,
  settle,
  supportOf,
  surfaceById,
  visitedLayout
} from '@game/furniture'
import type { GameView } from '@shared/game'
import type { PlacedItem, RoomLayout } from '@shared/room'
import { confettiFrom, toast } from '../../ui/celebrate'
import { Icon } from '../../ui/Icon'
import { Coins } from '../bits'
import type { PetLook } from './actor'
import { ROOM_ART, drawThumbnail } from './draw'
import { RoomCanvas, type RoomPointer } from './RoomCanvas'
import { Hearts } from './RoomPanel'

type Trial = { kind: 'item' | 'surface'; id: string }
type Category = FurnitureCategory | 'surfaces'

/** Règles de placement seules : c'est le main qui vérifie ce qui est possédé. */
const tidy = visitedLayout as (l: RoomLayout) => RoomLayout

const START_Y = { wall: 14, floor: 80, rug: 92, small: 90 } as const

/** Place libre pour un nouvel objet : sur un meuble pour les petits, sinon au milieu, puis vers les côtés. */
function findSpot(def: FurnitureDef, items: readonly PlacedItem[]): PlacedItem {
  const y = def.kind === 'wall' ? START_Y.wall : START_Y[def.kind] - def.h
  const center = (ROOM_W - def.w) / 2
  const overlaps = (a: PlacedItem, among: readonly PlacedItem[] = items): boolean =>
    among.some((b) => {
      const other = furnitureById(b.id)
      if (!other || (other.kind === 'wall') !== (def.kind === 'wall') || (other.kind === 'rug') !== (def.kind === 'rug')) return false
      return a.x < b.x + other.w && b.x < a.x + def.w && a.y < b.y + other.h && b.y < a.y + def.h
    })
  const small = items.filter((i) => furnitureById(i.id)?.kind === 'small')
  if (def.kind === 'small')
    for (const b of items) {
      const top = furnitureById(b.id)?.surface
      if (!top || b.y + top.y < def.h) continue
      const span = top.x1 - top.x0 - def.w
      for (const x of [span / 2, 0, span]) {
        const spot = settle(items, { id: def.id, x: b.x + top.x0 + x, y: b.y + top.y - def.h })
        if (span >= 0 && !overlaps(spot, small)) return spot
      }
    }
  for (let d = 0; d <= center; d += 6)
    for (const x of [center - d, center + d]) {
      const spot = settle(items, { id: def.id, x, y })
      if (!overlaps(spot)) return spot
    }
  return settle(items, { id: def.id, x: center, y })
}

type TimePreview = 'live' | 'dawn' | 'day' | 'dusk' | 'night'
const TIMES: Array<{ id: TimePreview; label: string }> = [
  { id: 'live', label: 'Live' },
  { id: 'dawn', label: 'Dawn' },
  { id: 'day', label: 'Day' },
  { id: 'dusk', label: 'Dusk' },
  { id: 'night', label: 'Night' }
]
function hourOf(time: TimePreview): number | null {
  if (time === 'live') return null
  const { sunrise, sunset } = daylight(12, new Date())
  return { dawn: sunrise, day: 13, dusk: sunset, night: 23 }[time]
}

export function RoomEditor({ game, look, onClose }: { game: GameView; look: PetLook; onClose(): void }): React.JSX.Element {
  const [layout, setLayout] = useState(() => tidy(game.room.layout))
  const [trial, setTrial] = useState<Trial | null>(null)
  const [selected, setSelected] = useState<number | null>(null)
  const [history, setHistory] = useState<RoomLayout[]>([])
  const [category, setCategory] = useState<Category>('furniture')
  const [time, setTime] = useState<TimePreview>('live')
  const [busy, setBusy] = useState(false)
  const drag = useRef<{ index: number; dx: number; dy: number; base: RoomLayout } | null>(null)

  /** Le plan sans l'objet à l'essai : ce qui est vraiment à nous. */
  const paid = (l: RoomLayout, t: Trial | null = trial): RoomLayout =>
    t?.kind === 'item' ? { ...l, items: removeItem(l.items, l.items.length - 1) } : l
  const save = (l: RoomLayout): void => void window.devpetApp.setRoom(l)

  /** Termine un geste : range, enregistre, et garde l'état d'avant pour "Undo". */
  const commit = (next: RoomLayout, before: RoomLayout = layout, t: Trial | null = trial): void => {
    const clean = tidy(next)
    setLayout(clean)
    setHistory((h) => [...h.slice(-29), paid(before)])
    save(paid(clean, t))
  }
  const cancelTrial = (): RoomLayout => {
    const l = paid(layout)
    setLayout(l)
    setTrial(null)
    if (trial?.kind === 'item') setSelected(null)
    return l
  }

  const item = selected === null ? undefined : layout.items[selected]
  const def = item && furnitureById(item.id)
  const isTrialItem = trial?.kind === 'item' && selected === layout.items.length - 1

  const flip = (): void => {
    if (selected !== null) commit({ ...layout, items: flipItem(layout.items, selected) })
  }
  const putAway = (): void => {
    if (selected === null) return
    if (isTrialItem) return void cancelTrial()
    setSelected(null)
    commit({ ...layout, items: removeItem(layout.items, selected) })
  }
  const undo = (): void => {
    if (trial) return void cancelTrial()
    const last = history.at(-1)
    if (!last) return
    setHistory(history.slice(0, -1))
    setLayout(last)
    setSelected(null)
    save(last)
  }
  const nudge = (dx: number, dy: number): void => {
    if (selected === null || !item) return
    commit({ ...layout, items: moveItem(layout.items, selected, item.x + dx, item.y + dy) })
  }

  // Raccourcis clavier : l'écouteur appelle toujours la dernière version de ces fonctions.
  const onKey = (e: KeyboardEvent): void => {
    if (e.key === 'z' && (e.ctrlKey || e.metaKey)) undo()
    else if (selected === null) return
    else if (e.key === 'ArrowLeft') nudge(-1, 0)
    else if (e.key === 'ArrowRight') nudge(1, 0)
    else if (e.key === 'ArrowUp') nudge(0, -1)
    else if (e.key === 'ArrowDown') nudge(0, 1)
    else if (e.key === 'Delete' || e.key === 'Backspace') putAway()
    else if (e.key === 'f' && !e.ctrlKey) flip()
    else if (e.key === 'Escape') setSelected(null)
    else return
    e.preventDefault()
  }
  const key = useRef(onKey)
  key.current = onKey
  useEffect(() => {
    const listener = (e: KeyboardEvent): void => key.current(e)
    window.addEventListener('keydown', listener)
    return () => window.removeEventListener('keydown', listener)
  }, [])

  const onDown = (p: RoomPointer): void => {
    if (p.item < 0) return setSelected(null)
    const it = layout.items[p.item]!
    setSelected(p.item)
    drag.current = { index: p.item, dx: p.x - it.x, dy: p.y - it.y, base: layout }
  }
  const onMove = (p: RoomPointer): void => {
    const d = drag.current
    if (d) setLayout({ ...d.base, items: moveItem(d.base.items, d.index, p.x - d.dx, p.y - d.dy) })
  }
  const onUp = (): void => {
    const d = drag.current
    drag.current = null
    if (!d) return
    const from = d.base.items[d.index]!
    const to = layout.items[d.index]!
    if (from.x !== to.x || from.y !== to.y) commit(layout, d.base)
  }

  const add = (f: FurnitureDef): void => {
    const base = cancelTrial()
    const placed = base.items.filter((i) => i.id === f.id).length
    const have = game.room.furniture[f.id] ?? 0
    if (f.grown && have === 0)
      return toast({ icon: 'sprout', title: `Grow a ${f.name.toLowerCase()} first`, body: 'This one comes from the garden, not from the shop.' })
    if (base.items.length >= MAX_PLACED) return toast({ icon: 'warning', title: 'The room is full', kind: 'error' })
    if (have <= placed && (f.price === 0 || have >= MAX_COPIES)) {
      // Plus d'exemplaire disponible : on montre celui qui est déjà posé.
      return setSelected(base.items.findIndex((i) => i.id === f.id))
    }
    const next = { ...base, items: [...base.items, findSpot(f, base.items)] }
    setSelected(next.items.length - 1)
    if (have > placed) commit(next, base, null)
    else {
      setTrial({ kind: 'item', id: f.id })
      setLayout(next)
    }
  }
  const paint = (s: SurfaceDef): void => {
    const base = cancelTrial()
    if (game.room.surfaces.includes(s.id)) commit({ ...base, [s.type]: s.id }, base, null)
    else setTrial({ kind: 'surface', id: s.id })
  }

  const buy = async (el: HTMLElement): Promise<void> => {
    if (!trial) return
    setBusy(true)
    const r = await window.devpetApp.buyFurniture(trial.id)
    setBusy(false)
    if (!r.ok) return toast({ icon: 'warning', title: r.reason ?? 'Not possible', kind: 'error' })
    const surface = surfaceById(trial.id)
    confettiFrom(el, 60)
    toast({ icon: 'home', title: `${surface?.name ?? furnitureById(trial.id)!.name} is yours`, kind: 'gold' })
    setTrial(null)
    commit(surface ? { ...layout, [surface.type]: surface.id } : layout, paid(layout), null)
  }

  const trialSurface = trial?.kind === 'surface' ? surfaceById(trial.id) : undefined
  const shown = trialSurface ? { ...layout, [trialSurface.type]: trialSurface.id } : layout
  const trialDef = trial && (trialSurface ?? furnitureById(trial.id))
  const cozy = cozyLevel(paid(layout).items)
  // Un deuxième exemplaire ne rend pas la pièce plus confortable.
  const comfort = def && layout.items.filter((i) => i.id === def.id).length === 1 ? cozyOf(def) : 0

  return (
    <section className="room-editor">
      <div className="editor-top">
        <RoomCanvas
          layout={shown}
          pets={[look]}
          coding={false}
          hour={hourOf(time)}
          editing
          selected={selected}
          maxScale={4}
          onDown={onDown}
          onMove={onMove}
          onUp={onUp}
        />
        <aside className="panel editor-side">
          <div className="editor-cozy">
            <div className="row spread">
              <Hearts cozy={cozy} />
              <Coins value={game.coins} />
            </div>
            <span className="muted small">
              {cozy.next === null ? 'As cozy as it gets.' : `${cozy.next - cozy.points} more comfort for the next heart`}
            </span>
          </div>

          <div className="editor-selection">
            {trial && trialDef ? (
              <>
                <strong>{trialDef.name}</strong>
                <span className="muted small">Trying it out.{comfort > 0 && isTrialItem && ` Comfort +${comfort}.`}</span>
                <button
                  className="primary wide"
                  disabled={busy || game.coins < trialDef.price}
                  onClick={(e) => void buy(e.currentTarget)}
                >
                  {game.coins < trialDef.price ? (
                    `${(trialDef.price - game.coins).toLocaleString('en-US')} more coins`
                  ) : (
                    <>
                      Buy <Icon name="coin" /> {trialDef.price.toLocaleString('en-US')}
                    </>
                  )}
                </button>
                <button className="wide" onClick={() => cancelTrial()}>
                  Cancel
                </button>
              </>
            ) : def ? (
              <>
                <strong>{def.name}</strong>
                <span className="muted small">
                  {comfort > 0 ? `Comfort +${comfort}` : 'Duplicate, no extra comfort'}
                  {selected !== null && supportOf(layout.items, selected) >= 0 && ', on furniture'}
                </span>
                <button className="wide" onClick={flip} title="Flip (F)">
                  <Icon name="flip" /> Flip
                </button>
                <button className="wide" onClick={putAway} title="Delete">
                  <Icon name="box" /> Put away
                </button>
              </>
            ) : (
              <span className="muted small">
                Drag anything to move it. Pick something below to try it in the room before you buy it.
              </span>
            )}
          </div>

          <div className="editor-time" role="group" aria-label="Preview the time of day">
            {TIMES.map((t) => (
              <button key={t.id} aria-pressed={time === t.id} onClick={() => setTime(t.id)}>
                {t.label}
              </button>
            ))}
          </div>

          <div className="editor-actions">
            <button className="wide" disabled={!trial && history.length === 0} onClick={undo} title="Ctrl+Z">
              <Icon name="undo" /> Undo
            </button>
            <button
              className="primary wide"
              onClick={() => {
                cancelTrial()
                onClose()
              }}
            >
              <Icon name="check" /> Done
            </button>
          </div>
        </aside>
      </div>

      <div className="chips">
        {CATEGORIES.map((c) => (
          <button key={c.id} className="chip plain" aria-pressed={category === c.id} onClick={() => setCategory(c.id)}>
            {c.label}
          </button>
        ))}
        <button className="chip plain" aria-pressed={category === 'surfaces'} onClick={() => setCategory('surfaces')}>
          Surfaces
        </button>
      </div>
      <div className="furniture-grid">
        {category === 'surfaces'
          ? SURFACES.map((s) => (
              <button
                key={s.id}
                className={`furniture-card ${trial?.id === s.id ? 'selected' : ''}`}
                onClick={() => paint(s)}
              >
                <img className="pixel-img surface-art" src={ROOM_ART.get(s.id)} alt="" />
                <span className="name">{s.name}</span>
                <CardStatus
                  text={layout[s.type] === s.id ? 'In use' : game.room.surfaces.includes(s.id) ? 'Owned' : null}
                  on={layout[s.type] === s.id}
                  price={s.price}
                  coins={game.coins}
                />
              </button>
            ))
          : FURNITURE.filter((f) => f.category === category).map((f) => {
              const have = game.room.furniture[f.id] ?? 0
              const placed = paid(layout).items.filter((i) => i.id === f.id).length
              return (
                <button
                  key={f.id}
                  className={`furniture-card r-${f.rarity} ${f.grown && have === 0 ? 'ungrown' : ''} ${trial?.id === f.id || def?.id === f.id ? 'selected' : ''}`}
                  onClick={() => add(f)}
                >
                  <div className="furniture-art">
                    <FurnitureArt def={f} />
                  </div>
                  <span className="name">{f.name}</span>
                  <CardStatus
                    text={
                      have > placed
                        ? `Place${have - placed > 1 ? ` (${have - placed} left)` : ''}`
                        : f.grown && have === 0
                          ? 'Grow it'
                          : f.price === 0 || have >= MAX_COPIES
                            ? 'In the room'
                            : null
                    }
                    on={have > placed}
                    note={have > 0 && have <= placed ? `${have} placed` : undefined}
                    price={f.price}
                    coins={game.coins}
                  />
                </button>
              )
            })}
      </div>
      <p className="muted small">
        {category === 'garden'
          ? 'Flowers you picked in the garden. Each species makes the room cozier, the rarest ones even more.'
          : 'Different pieces of furniture make the room cozier. Duplicates are just for looks.'}
      </p>
    </section>
  )
}

function CardStatus(props: { text: string | null; on: boolean; note?: string; price: number; coins: number }): React.JSX.Element {
  if (props.text) return <span className={`status ${props.on ? 'on' : ''}`}>{props.text}</span>
  return (
    <span className={`price ${props.coins >= props.price ? '' : 'short'}`}>
      <Icon name="coin" />
      {props.price.toLocaleString('en-US')}
      {props.note && <span className="muted tiny card-note">{props.note}</span>}
    </span>
  )
}

/** Vignette d'un meuble : le même dessin que dans la pièce (vitres et ampoules comprises). */
function FurnitureArt({ def }: { def: FurnitureDef }): React.JSX.Element {
  const scale = def.kind === 'small' ? 3 : 2
  const draw = useCallback(
    (c: HTMLCanvasElement | null): void => {
      if (c) drawThumbnail(c.getContext('2d')!, def)
    },
    [def]
  )
  return (
    <canvas ref={draw} width={def.w} height={def.h} className="pixel-img" style={{ width: def.w * scale, height: def.h * scale }} />
  )
}
