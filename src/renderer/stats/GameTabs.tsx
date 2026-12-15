// Onglets "Home", "Shop" et "Awards" (succès). Tout vient de la vue calculée par le main (GameView) :
// cette fenêtre n'invente aucun chiffre, elle affiche et transmet les clics.
import { useState } from 'react'
import closetUrl from '@assets/ui/closet.png'
import { formatDuration } from '@shared/format'
import type { AchievementView, GameView, ShopItemView, SlotName } from '@shared/game'
import { confettiFrom, toast } from '../ui/celebrate'
import { Icon } from '../ui/Icon'
import type { IconName } from '../ui/icons'
import { Amber, Coins, RARITY_LABEL, SLOT_ICON, SLOT_LABEL, Scene, effectsOf, tryOn } from './bits'
import { ChestsView, ItemCard } from './Chests'
import { PetPreview } from './PetPreview'
import { RoomPanel } from './room/RoomPanel'

export const ACHIEVEMENT_ICON: Record<string, IconName> = {
  'first-steps': 'flag',
  'first-commit': 'rocket',
  'night-owl': 'moon',
  'early-bird': 'sun',
  marathon: 'shoe',
  polyglot: 'globe',
  'ctrl-s': 'floppy',
  'lines-10k': 'page',
  'commits-100': 'gem',
  'streak-7': 'flame',
  'streak-30': 'bolt',
  'hours-10': 'sprout',
  'hours-50': 'flower',
  'hours-100': 'star',
  'level-10': 'chevrons',
  'level-25': 'medal',
  collector: 'chest',
  fashionista: 'crown',
  homebody: 'home',
  'cozy-max': 'heart',
  'quests-10': 'quest',
  'quests-100': 'trophy',
  'focus-10': 'target',
  'first-bloom': 'tulip',
  herbarium: 'leaf',
  'hotfix-1000': 'gamepad',
  'cuddles-50': 'hand'
}

const OUTFIT_SLOTS: readonly SlotName[] = ['skin', 'head', 'face', 'neck', 'back', 'aura', 'trail']

// ─── Home ────────────────────────────────────────────────────────────────────────────────────
export function HomeTab({ game, coding, openShop }: {
  game: GameView
  coding: boolean
  openShop(): void
}): React.JSX.Element {
  const next = game.nextStage
  const hours = game.totalSeconds / 3600
  const prevHours = game.stages[game.stage.stage - 1]?.hours ?? 0
  const evoPct = next ? Math.max(0, Math.min(100, ((hours - prevHours) / (next.hours - prevHours)) * 100)) : 100
  const xpPct = (game.level.into / game.level.span) * 100
  const worn = game.shop.filter((i) => i.equipped)
  return (
    <>
      <RoomPanel game={game} coding={coding} />

      <section className="panel">
        <div className="pet-info">
          <h2 className="title">{game.stage.name}</h2>
          <p className="muted small flush">
            Evolution {game.stage.stage} of {game.stages.length}
          </p>
          <div className="level-row">
            <span className="level-badge">Lv {game.level.level}</span>
            <div className="progress xp grow" title={`${Math.floor(game.level.into)} / ${game.level.span} XP`}>
              <div style={{ width: `${xpPct}%` }} />
            </div>
          </div>
          <p className="muted small">
            {Math.ceil(game.level.span - game.level.into).toLocaleString('en-US')} XP to level {game.level.level + 1}.
            Each progress point gives 1 XP and 1 coin.
          </p>
          <EvolutionPath game={game} />
          <div className="progress gold">
            <div style={{ width: `${evoPct}%` }} />
          </div>
          <p className="muted small">
            {next ? (
              <>
                Becomes <strong className="text">{next.name}</strong> after {next.hours} h of coding. So far:{' '}
                {formatDuration(game.totalSeconds)}.
              </>
            ) : (
              <>Fully evolved after {formatDuration(game.totalSeconds)} of real coding.</>
            )}
          </p>
        </div>
      </section>

      <div className="grid-2">
        <section className="panel streak-card">
          <h2>Streak</h2>
          <div className="streak-big">
            <Icon name="flame" scale={4} className={game.streak.current > 0 ? '' : 'off'} />
            <span className="num">{game.streak.current}</span>
            <span className="muted">day{game.streak.current === 1 ? '' : 's'}</span>
          </div>
          <div className="streak-meta">
            <span>
              Best: <strong>{game.streak.best}</strong>
            </span>
            <span className="freezes" title={`${game.streak.freezes} of 2 streak freezes`}>
              {Array.from({ length: 2 }, (_, i) => (
                <Icon key={i} name="snowflake" className={i < game.streak.freezes ? '' : 'off'} />
              ))}
            </span>
          </div>
          <p className="muted small flush">
            A day counts after 15 minutes of coding. A freeze from the shop saves your streak on a missed day.
            {game.streak.frozenDays.length > 0 && ` Saved days: ${game.streak.frozenDays.join(', ')}.`}
          </p>
        </section>

        <section className="panel">
          <div className="header-line">
            <h2>Outfit</h2>
            <button className="small-btn" onClick={openShop}>
              Open shop
            </button>
          </div>
          <ul className="outfit">
            {OUTFIT_SLOTS.map((slot) => {
              const item = worn.find((i) => i.slot === slot)
              return (
                <li key={slot} className={item ? `r-${item.rarity}` : 'empty'}>
                  <Icon name={SLOT_ICON[slot]} className={item ? '' : 'off'} />
                  <span className="muted small slot-name">{SLOT_LABEL[slot]}</span>
                  <span className="grow ellipsis">{item ? item.name : <span className="muted">Nothing</span>}</span>
                  {item && <span className={`rarity-text ${item.rarity}`}>{RARITY_LABEL[item.rarity]}</span>}
                </li>
              )
            })}
          </ul>
          <p className="muted small flush">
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
            <PetPreview stage={s.stage} cosmetics={[]} scale={2} still />
            <span className="small">{reached ? s.name : '???'}</span>
            <span className="muted tiny">{s.hours ? `${s.hours} h` : 'Start'}</span>
          </li>
        )
      })}
    </ol>
  )
}

// ─── Shop ────────────────────────────────────────────────────────────────────────────────────
type Filter = 'all' | SlotName | 'items'
const FILTERS: Array<{ id: Filter; label: string; icon?: IconName }> = [
  { id: 'all', label: 'All' },
  { id: 'skin', label: 'Skins', icon: 'drop' },
  { id: 'head', label: 'Head', icon: 'hat' },
  { id: 'face', label: 'Face', icon: 'glasses' },
  { id: 'neck', label: 'Neck', icon: 'bowtie' },
  { id: 'back', label: 'Back', icon: 'backpack' },
  { id: 'aura', label: 'Auras', icon: 'aura' },
  { id: 'trail', label: 'Trails', icon: 'trail' },
  { id: 'items', label: 'Items', icon: 'snowflake' }
]
const PREVIEW_ANIMS = [
  { id: 'idle', label: 'Idle' },
  { id: 'walk', label: 'Walk' },
  { id: 'happy', label: 'Happy' },
  { id: 'type', label: 'Code' }
] as const
type ShopView = 'items' | 'chests'

export function ShopTab({ game }: { game: GameView }): React.JSX.Element {
  const [view, setView] = useState<ShopView>('items')
  const [filter, setFilter] = useState<Filter>('all')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [anim, setAnim] = useState<(typeof PREVIEW_ANIMS)[number]['id']>('idle')
  const [busy, setBusy] = useState(false)
  const selected = game.shop.find((i) => i.id === selectedId) ?? null

  // Cabine d'essayage : la tenue actuelle, avec l'objet choisi à la place de celui de son emplacement.
  const outfit = tryOn(game, selected)
  const effects = effectsOf(game, outfit)
  const select = (id: string | null): void => {
    setSelectedId(id)
    // Une traînée ne se voit que pendant la marche : on fait marcher l'aperçu.
    if (id && game.shop.find((i) => i.id === id)?.slot === 'trail') setAnim('walk')
  }

  // Les exclusivités des coffres n'apparaissent dans la boutique que si on les a trouvées, sauf
  // dans les filtres Auras et Trails (où elles indiquent "Chest only").
  const items = game.shop.filter((i) => {
    if (filter === 'items') return i.kind === 'consumable'
    if (filter !== 'all' && i.slot !== filter) return false
    return !i.chestOnly || i.owned || filter === 'aura' || filter === 'trail'
  })
  const ownedCount = game.shop.filter((i) => i.kind === 'cosmetic' && i.owned).length
  const cosmeticCount = game.shop.filter((i) => i.kind === 'cosmetic').length

  const buy = async (item: ShopItemView, el: HTMLElement | null): Promise<void> => {
    setBusy(true)
    const r = await window.devpetApp.buy(item.id)
    setBusy(false)
    if (r.ok) {
      confettiFrom(el, item.rarity === 'legendary' ? 140 : item.rarity === 'epic' ? 100 : 70)
      toast({
        icon: item.kind === 'consumable' ? 'snowflake' : 'gift',
        title: item.kind === 'consumable' ? 'Streak freeze ready' : `${item.name} unlocked`,
        body: item.kind === 'consumable' ? 'It will save your streak on a missed day.' : 'Your pet is wearing it now.',
        kind: 'gold'
      })
    } else toast({ icon: 'warning', title: r.reason ?? 'Not possible', kind: 'error' })
  }
  const toggle = (item: ShopItemView): void => void window.devpetApp.equip(item.slot!, item.equipped ? null : item.id)

  return (
    <div className="shop-layout">
      <aside className="panel fitting-room">
        <div className="header-line">
          <h2>Fitting room</h2>
          {view === 'chests' ? <Amber value={game.amber} /> : <Coins value={game.coins} />}
        </div>
        <Scene
          src={closetUrl}
          width={72}
          height={56}
          feet={{ x: 36, y: 49 }}
          stage={game.stage.stage}
          cosmetics={outfit}
          aura={effects.aura}
          trail={effects.trail}
          anim={anim}
          className={selected ? `r-${selected.rarity}` : ''}
        />
        <div className="segmented">
          {PREVIEW_ANIMS.map((a) => (
            <button key={a.id} aria-pressed={anim === a.id} onClick={() => setAnim(a.id)}>
              {a.label}
            </button>
          ))}
        </div>
        {selected ? (
          <ItemDetails
            item={selected}
            game={game}
            busy={busy}
            onBuy={buy}
            onToggle={toggle}
            showChests={() => setView('chests')}
          />
        ) : (
          <p className="muted small center">Click an item to try it on.</p>
        )}
        <div className="collection">
          <span className="muted small">Collection</span>
          <div className="progress grow">
            <div style={{ width: `${(ownedCount / cosmeticCount) * 100}%` }} />
          </div>
          <span className="small nowrap num-font">
            {ownedCount}/{cosmeticCount}
          </span>
        </div>
      </aside>

      <section className="shop-main">
        <div className="shop-views" role="tablist" aria-label="Shop">
          <button role="tab" aria-selected={view === 'items'} onClick={() => setView('items')}>
            <Icon name="bag" scale={3} />
            Items
          </button>
          <button role="tab" aria-selected={view === 'chests'} onClick={() => setView('chests')}>
            <Icon name="chest" scale={3} />
            Chests
            {game.amber >= game.chest.price && <span className="count" title="You can open a chest">!</span>}
          </button>
        </div>
        {view === 'chests' ? (
          <ChestsView game={game} selectedId={selectedId} onSelect={select} />
        ) : (
          <>
            <div className="chips">
              {FILTERS.map((f) => (
                <button key={f.id} className="chip" aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>
                  {f.icon && <Icon name={f.icon} />}
                  {f.label}
                </button>
              ))}
            </div>
            <div className="shop-grid">
              {items.map((item) => (
                <ItemCard
                  key={item.id}
                  item={item}
                  game={game}
                  selected={selectedId === item.id}
                  onClick={() => select(selectedId === item.id ? null : item.id)}
                />
              ))}
            </div>
            <p className="muted small">
              Coins come from real progress: coding time, saves, changed lines and commits (with hourly caps), plus
              streak bonuses and achievements.
            </p>
          </>
        )}
      </section>
    </div>
  )
}

/** Texte d'un objet sans description propre. */
function describe(item: ShopItemView): string {
  if (item.description) return item.description
  if (item.slot === 'aura') return 'An animated aura around your pet, on your desktop too.'
  if (item.slot === 'trail') return 'Left behind your pet while it walks across your desktop.'
  return `${SLOT_LABEL[item.slot!]} item${item.animated ? ', animated' : ''}.`
}

function ItemDetails(props: {
  item: ShopItemView
  game: GameView
  busy: boolean
  onBuy(item: ShopItemView, el: HTMLElement | null): Promise<void>
  onToggle(item: ShopItemView): void
  showChests(): void
}): React.JSX.Element {
  const { item, game } = props
  const locked = item.minStage !== null && game.stage.stage < item.minStage && !item.owned
  const full = item.kind === 'consumable' && item.count !== null && item.max !== null && item.count >= item.max
  const missing = item.price - game.coins
  return (
    <div className={`item-details r-${item.rarity}`}>
      <div className="row spread">
        <strong>{item.name}</strong>
        <span className={`rarity-text ${item.rarity}`}>{RARITY_LABEL[item.rarity]}</span>
      </div>
      <p className="muted small">
        {describe(item)}
        {item.kind === 'consumable' && ` You have ${item.count} of ${item.max}.`}
      </p>
      {item.owned ? (
        <button className={item.equipped ? 'wide' : 'primary wide'} onClick={() => props.onToggle(item)}>
          {item.equipped ? 'Take off' : 'Wear it'}
        </button>
      ) : item.chestOnly ? (
        <button className="wide" onClick={props.showChests}>
          <Icon name="chest" /> Only found in chests
        </button>
      ) : locked ? (
        <button className="wide" disabled>
          <Icon name="lock" /> Unlocks at evolution {item.minStage}
        </button>
      ) : (
        <button
          className="primary wide"
          disabled={props.busy || full || missing > 0}
          onClick={(e) => void props.onBuy(item, e.currentTarget)}
        >
          {full ? (
            'You have the maximum'
          ) : missing > 0 ? (
            `${missing.toLocaleString('en-US')} more coins needed`
          ) : (
            <>
              Buy for <Icon name="coin" /> {item.price.toLocaleString('en-US')}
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
        <div className="grow">
          <h2 className="title">
            {done.length} of {game.achievements.length} achievements
          </h2>
          <Pips total={game.achievements.length} on={done.length} label="Achievements unlocked" />
        </div>
        <div className="ach-won">
          <Coins value={won} animate={false} />
          <span className="muted small">won so far</span>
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

/** Jauge en cases (une case par unité) : objectif du jour, succès… */
export function Pips(props: { total: number; on: number; label: string; className?: string }): React.JSX.Element {
  return (
    <div
      className={`pips ${props.className ?? ''}`}
      role="meter"
      aria-label={props.label}
      aria-valuemin={0}
      aria-valuemax={props.total}
      aria-valuenow={props.on}
    >
      {Array.from({ length: props.total }, (_, i) => (
        <span key={i} className={i < props.on ? 'on' : ''} />
      ))}
    </div>
  )
}

function AchievementCard({ a }: { a: AchievementView }): React.JSX.Element {
  const fmt = (v: number): string => (a.unit === 'seconds' ? formatDuration(v) : Math.floor(v).toLocaleString('en-US'))
  const done = a.unlockedAt !== null
  return (
    <div className={`ach-card ${done ? 'done' : ''}`}>
      <span className="ach-icon">
        <Icon name={ACHIEVEMENT_ICON[a.id] ?? 'trophy'} scale={3} />
      </span>
      <div className="grow">
        <div className="ach-name">{a.name}</div>
        <div className="muted small">{a.description}</div>
        {done ? (
          <div className="muted tiny ach-date">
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
        <Icon name="coin" />
      </span>
    </div>
  )
}
