// Onglets "Pet", "Shop" et "Achievements". Tout vient de la vue calculée par le main (GameView) :
// cette fenêtre n'invente aucun chiffre, elle affiche et transmet les clics.
import { useState } from 'react'
import { formatDuration } from '@shared/format'
import type { AchievementView, GameView, ShopItemView } from '@shared/game'
import type { Slot } from '@shared/ipc'
import { confettiFrom, toast, useCountUp } from '../ui/celebrate'
import { PetPreview } from './PetPreview'

export const equippedIds = (g: GameView): string[] => g.shop.filter((i) => i.equipped).map((i) => i.id)

const SLOT_LABEL: Record<Slot, string> = { skin: 'Skin', head: 'Head', face: 'Face', neck: 'Neck', back: 'Back' }
const SLOT_ICON: Record<Slot, string> = { skin: '🎨', head: '🎩', face: '🕶️', neck: '🎀', back: '🎒' }
const RARITY_LABEL = { common: 'Common', rare: 'Rare', epic: 'Epic', legendary: 'Legendary' } as const

export const ACHIEVEMENT_ICON: Record<string, string> = {
  'first-steps': '👣',
  'first-commit': '🚀',
  'night-owl': '🦉',
  'early-bird': '🐦',
  marathon: '🏃',
  polyglot: '🌍',
  'ctrl-s': '💾',
  'lines-10k': '📜',
  'commits-100': '💯',
  'streak-7': '🔥',
  'streak-30': '⚡',
  'hours-10': '🌱',
  'hours-50': '🌸',
  'hours-100': '⭐',
  'level-10': '🎖️',
  'level-25': '🏅',
  collector: '🧺',
  fashionista: '👑'
}

/** Pièce dessinée en CSS + montant (qui défile quand il change). */
export function Coins({ value, animate = true }: { value: number; animate?: boolean }): React.JSX.Element {
  const shown = useCountUp(value)
  return (
    <span className="coins">
      <span className="coin-icon" aria-hidden />
      {(animate ? shown : value).toLocaleString('en-US')}
    </span>
  )
}

// ─── Pet ─────────────────────────────────────────────────────────────────────────────────────
export function PetTab({ game, openShop }: { game: GameView; openShop(): void }): React.JSX.Element {
  const next = game.nextStage
  const hours = game.totalSeconds / 3600
  const prevHours = game.stages[game.stage.stage - 1]?.hours ?? 0
  const evoPct = next ? Math.max(0, Math.min(100, ((hours - prevHours) / (next.hours - prevHours)) * 100)) : 100
  const xpPct = (game.level.into / game.level.span) * 100
  const worn = game.shop.filter((i) => i.equipped)
  return (
    <>
      <section className="panel pet-hero">
        <div className="stage-spot">
          <div className="spot-glow" />
          <PetPreview stage={game.stage.stage} cosmetics={equippedIds(game)} scale={6} />
          <div className="floor-shadow" />
        </div>
        <div className="grow">
          <div className="eyebrow">
            Evolution {game.stage.stage} / {game.stages.length}
          </div>
          <h2 className="title">{game.stage.name}</h2>
          <div className="level-row">
            <span className="level-badge">LV {game.level.level}</span>
            <div className="progress xp grow" title={`${Math.floor(game.level.into)} / ${game.level.span} XP`}>
              <div style={{ width: `${xpPct}%` }} />
            </div>
            <span className="muted small nowrap">
              {Math.floor(game.level.into)} / {game.level.span} XP
            </span>
          </div>
          <p className="muted small" style={{ margin: '6px 0 16px' }}>
            Every progress point = 1 XP and 1 coin. {Math.ceil(game.level.span - game.level.into)} XP to level{' '}
            {game.level.level + 1}.
          </p>
          <EvolutionPath game={game} />
          <div className="progress gold" style={{ marginTop: 10 }}>
            <div style={{ width: `${evoPct}%` }} />
          </div>
          <p className="muted small" style={{ margin: '6px 0 0' }}>
            {next ? (
              <>
                Evolves into <strong className="text">{next.name}</strong> at {next.hours} h of coding —{' '}
                {formatDuration(game.totalSeconds)} so far
              </>
            ) : (
              <>Fully evolved — {formatDuration(game.totalSeconds)} of real coding. Legend.</>
            )}
          </p>
        </div>
      </section>

      <div className="grid-2">
        <section className="panel streak-card">
          <h2>Streak</h2>
          <div className="streak-big">
            <span className={`flame ${game.streak.current > 0 ? 'lit' : ''}`} aria-hidden>
              🔥
            </span>
            <span className="num">{game.streak.current}</span>
            <span className="muted">day{game.streak.current === 1 ? '' : 's'}</span>
          </div>
          <div className="streak-meta">
            <span>
              Best <strong>{game.streak.best}</strong>
            </span>
            <span title="Streak freezes">
              {Array.from({ length: 2 }, (_, i) => (
                <span key={i} className={`freeze ${i < game.streak.freezes ? 'on' : ''}`}>
                  ❄
                </span>
              ))}
            </span>
          </div>
          <p className="muted small" style={{ marginBottom: 0 }}>
            A day counts after 15 minutes of coding. Freezes (Shop) save your streak on a missed day.
            {game.streak.frozenDays.length > 0 && ` Saved days: ${game.streak.frozenDays.join(', ')}.`}
          </p>
        </section>

        <section className="panel">
          <div className="header-line">
            <h2 style={{ margin: 0 }}>Outfit</h2>
            <button className="primary small-btn" onClick={openShop}>
              Open shop
            </button>
          </div>
          <ul className="outfit">
            {(['skin', 'head', 'face', 'neck', 'back'] as const).map((slot) => {
              const item = worn.find((i) => i.slot === slot)
              return (
                <li key={slot} className={item ? `r-${item.rarity}` : 'empty'}>
                  <span className="slot-icon" aria-hidden>
                    {SLOT_ICON[slot]}
                  </span>
                  <span className="muted small slot-name">{SLOT_LABEL[slot]}</span>
                  <span className="grow ellipsis">{item ? item.name : <span className="muted">—</span>}</span>
                  {item && <span className={`rarity-dot ${item.rarity}`} title={RARITY_LABEL[item.rarity]} />}
                </li>
              )
            })}
          </ul>
          <p className="muted small" style={{ marginBottom: 0 }}>
            <Coins value={game.earned} animate={false} /> earned in total
          </p>
        </section>
      </div>
    </>
  )
}

function EvolutionPath({ game }: { game: GameView }): React.JSX.Element {
  return (
    <ol className="evo-path">
      {game.stages.map((s) => {
        const reached = s.stage <= game.stage.stage
        return (
          <li key={s.stage} className={`${reached ? 'reached' : 'locked'} ${s.stage === game.stage.stage ? 'current' : ''}`}>
            <div className="evo-pet">
              <PetPreview stage={s.stage} cosmetics={[]} scale={1.5} still={!reached || s.stage !== game.stage.stage} />
            </div>
            <span className="small">{reached ? s.name : '???'}</span>
            <span className="muted tiny">{s.hours ? `${s.hours} h` : 'start'}</span>
          </li>
        )
      })}
    </ol>
  )
}

// ─── Shop ────────────────────────────────────────────────────────────────────────────────────
type Filter = 'all' | Slot | 'items'
const FILTERS: Array<{ id: Filter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'skin', label: '🎨 Skins' },
  { id: 'head', label: '🎩 Head' },
  { id: 'face', label: '🕶️ Face' },
  { id: 'neck', label: '🎀 Neck' },
  { id: 'back', label: '🎒 Back' },
  { id: 'items', label: '❄ Items' }
]
const PREVIEW_ANIMS = [
  { id: 'idle', label: 'Idle' },
  { id: 'walk', label: 'Walk' },
  { id: 'happy', label: 'Happy' },
  { id: 'type', label: 'Code' }
] as const

export function ShopTab({ game }: { game: GameView }): React.JSX.Element {
  const [filter, setFilter] = useState<Filter>('all')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [anim, setAnim] = useState<(typeof PREVIEW_ANIMS)[number]['id']>('idle')
  const [busy, setBusy] = useState(false)
  const selected = game.shop.find((i) => i.id === selectedId) ?? null

  // Cabine d'essayage : la tenue actuelle, avec l'objet choisi à la place de celui de son emplacement.
  const outfit = game.shop.filter((i) => i.equipped && (!selected?.slot || i.slot !== selected.slot)).map((i) => i.id)
  const tryOn = selected?.slot ? [...outfit, selected.id] : outfit

  const items = game.shop.filter((i) =>
    filter === 'all' ? true : filter === 'items' ? i.kind === 'consumable' : i.slot === filter
  )
  const ownedCount = game.shop.filter((i) => i.kind === 'cosmetic' && i.owned).length
  const cosmeticCount = game.shop.filter((i) => i.kind === 'cosmetic').length

  const buy = async (item: ShopItemView, el: HTMLElement | null): Promise<void> => {
    setBusy(true)
    const r = await window.devpetApp.buy(item.id)
    setBusy(false)
    if (r.ok) {
      confettiFrom(el, item.rarity === 'legendary' ? 140 : item.rarity === 'epic' ? 100 : 70)
      toast({
        icon: item.kind === 'consumable' ? '❄' : '🎉',
        title: item.kind === 'consumable' ? 'Streak freeze ready' : `${item.name} unlocked!`,
        body: item.kind === 'consumable' ? 'It will save your streak on a missed day.' : 'Your pet is wearing it now.',
        kind: 'gold'
      })
    } else toast({ icon: '⚠️', title: r.reason ?? 'Not possible', kind: 'error' })
  }
  const toggle = (item: ShopItemView): void => void window.devpetApp.equip(item.slot!, item.equipped ? null : item.id)

  return (
    <div className="shop-layout">
      <aside className="panel fitting-room">
        <div className="header-line">
          <h2 style={{ margin: 0 }}>Fitting room</h2>
          <Coins value={game.coins} />
        </div>
        <div className="stage-spot small-spot">
          <div className={`spot-glow ${selected ? `glow-${selected.rarity}` : ''}`} />
          <PetPreview stage={game.stage.stage} cosmetics={tryOn} scale={5} anim={anim} />
          <div className="floor-shadow" />
        </div>
        <div className="segmented">
          {PREVIEW_ANIMS.map((a) => (
            <button key={a.id} aria-pressed={anim === a.id} onClick={() => setAnim(a.id)}>
              {a.label}
            </button>
          ))}
        </div>
        {selected ? (
          <ItemDetails item={selected} game={game} busy={busy} onBuy={buy} onToggle={toggle} />
        ) : (
          <p className="muted small center">Click an item to try it on your pet.</p>
        )}
        <div className="collection">
          <span className="muted small">Collection</span>
          <div className="progress">
            <div style={{ width: `${(ownedCount / cosmeticCount) * 100}%` }} />
          </div>
          <span className="small nowrap">
            {ownedCount} / {cosmeticCount}
          </span>
        </div>
      </aside>

      <section className="shop-main">
        <div className="chips">
          {FILTERS.map((f) => (
            <button key={f.id} className="chip" aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>
              {f.label}
            </button>
          ))}
        </div>
        <div className="shop-grid">
          {items.map((item) => {
            const locked = item.minStage !== null && game.stage.stage < item.minStage && !item.owned
            const affordable = game.coins >= item.price
            return (
              <button
                key={item.id}
                className={`shop-card r-${item.rarity} ${item.equipped ? 'equipped' : ''} ${
                  selectedId === item.id ? 'selected' : ''
                } ${locked ? 'locked' : ''}`}
                onClick={() => setSelectedId(selectedId === item.id ? null : item.id)}
              >
                <span className={`rarity-tag ${item.rarity}`}>{RARITY_LABEL[item.rarity]}</span>
                {item.animated && (
                  <span className="anim-tag" title="Animated">
                    ✦
                  </span>
                )}
                <div className="card-art">
                  {item.kind === 'cosmetic' ? (
                    <PetPreview stage={item.slot === 'skin' ? game.stage.stage : 1} cosmetics={[item.id]} scale={2.5} />
                  ) : (
                    <span className="big-icon">❄</span>
                  )}
                </div>
                <span className="name">{item.name}</span>
                <span className="card-foot">
                  {item.equipped ? (
                    <span className="status on">Wearing</span>
                  ) : item.owned ? (
                    <span className="status">Owned</span>
                  ) : locked ? (
                    <span className="status lock">🔒 Evolution {item.minStage}</span>
                  ) : item.kind === 'consumable' && item.count !== null && item.max !== null && item.count >= item.max ? (
                    <span className="status">
                      {item.count} / {item.max}
                    </span>
                  ) : (
                    <span className={`price ${affordable ? '' : 'short'}`}>
                      <span className="coin-icon" aria-hidden />
                      {item.price.toLocaleString('en-US')}
                    </span>
                  )}
                </span>
              </button>
            )
          })}
        </div>
        <p className="muted small">
          Coins come from real progress: coding time, saves, changed lines and commits (with hourly caps), plus streak
          bonuses and achievements.
        </p>
      </section>
    </div>
  )
}

function ItemDetails(props: {
  item: ShopItemView
  game: GameView
  busy: boolean
  onBuy(item: ShopItemView, el: HTMLElement | null): Promise<void>
  onToggle(item: ShopItemView): void
}): React.JSX.Element {
  const { item, game } = props
  const locked = item.minStage !== null && game.stage.stage < item.minStage && !item.owned
  const full = item.kind === 'consumable' && item.count !== null && item.max !== null && item.count >= item.max
  const missing = item.price - game.coins
  return (
    <div className={`item-details r-${item.rarity}`}>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <strong>{item.name}</strong>
        <span className={`rarity-tag inline ${item.rarity}`}>{RARITY_LABEL[item.rarity]}</span>
      </div>
      <p className="muted small" style={{ margin: '4px 0 10px' }}>
        {item.description ?? `${SLOT_LABEL[item.slot!]} cosmetic${item.animated ? ' · animated' : ''}`}
        {item.kind === 'consumable' && ` · owned ${item.count} / ${item.max}`}
      </p>
      {item.owned ? (
        <button className={item.equipped ? 'wide' : 'primary wide'} onClick={() => props.onToggle(item)}>
          {item.equipped ? 'Take off' : 'Wear it'}
        </button>
      ) : locked ? (
        <button className="wide" disabled>
          🔒 Unlocks at evolution {item.minStage}
        </button>
      ) : (
        <button
          className="buy wide"
          disabled={props.busy || full || missing > 0}
          onClick={(e) => void props.onBuy(item, e.currentTarget)}
        >
          {full ? (
            'Max owned'
          ) : missing > 0 ? (
            `${missing.toLocaleString('en-US')} more coins needed`
          ) : (
            <>
              Buy for <span className="coin-icon" aria-hidden /> {item.price.toLocaleString('en-US')}
            </>
          )}
        </button>
      )}
    </div>
  )
}

// ─── Achievements ────────────────────────────────────────────────────────────────────────────
export function AchievementsTab({ game }: { game: GameView }): React.JSX.Element {
  const done = game.achievements.filter((a) => a.unlockedAt !== null)
  const pct = (done.length / game.achievements.length) * 100
  const won = done.reduce((s, a) => s + a.reward, 0)
  // Débloqués d'abord (les plus récents en tête), puis les plus proches de l'objectif.
  const sorted = [...game.achievements].sort((a, b) => {
    if ((a.unlockedAt !== null) !== (b.unlockedAt !== null)) return a.unlockedAt !== null ? -1 : 1
    if (a.unlockedAt !== null && b.unlockedAt !== null) return b.unlockedAt - a.unlockedAt
    return b.value / b.goal - a.value / a.goal
  })
  return (
    <>
      <section className="panel ach-summary">
        <div className="ring" style={{ '--pct': `${pct}%` } as React.CSSProperties}>
          <span>{Math.round(pct)}%</span>
        </div>
        <div>
          <h2 className="title" style={{ margin: 0 }}>
            {done.length} of {game.achievements.length} achievements
          </h2>
          <p className="muted" style={{ margin: '4px 0 0' }}>
            <Coins value={won} animate={false} /> won from achievements
          </p>
        </div>
      </section>
      <div className="ach-grid">
        {sorted.map((a) => (
          <AchievementCard key={a.id} a={a} />
        ))}
      </div>
    </>
  )
}

function AchievementCard({ a }: { a: AchievementView }): React.JSX.Element {
  const fmt = (v: number): string => (a.unit === 'seconds' ? formatDuration(v) : Math.floor(v).toLocaleString('en-US'))
  const done = a.unlockedAt !== null
  return (
    <div className={`ach-card ${done ? 'done' : ''}`}>
      <span className="ach-icon" aria-hidden>
        {ACHIEVEMENT_ICON[a.id] ?? '🏆'}
      </span>
      <div className="grow">
        <div className="ach-name">{a.name}</div>
        <div className="muted small">{a.description}</div>
        {done ? (
          <div className="muted tiny" style={{ marginTop: 6 }}>
            Unlocked {new Date(a.unlockedAt!).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
          </div>
        ) : (
          <div className="ach-progress">
            <div className="progress grow">
              <div style={{ width: `${(a.value / a.goal) * 100}%` }} />
            </div>
            <span className="muted tiny nowrap">
              {fmt(a.value)} / {fmt(a.goal)}
            </span>
          </div>
        )}
      </div>
      <span className="ach-reward">
        +{a.reward}
        <span className="coin-icon" aria-hidden />
      </span>
    </div>
  )
}
