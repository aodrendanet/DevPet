// Vue "Chests" de la boutique et animation d'ouverture d'un coffre. Le tirage est fait par le main
// (game/chests.ts) : cette fenêtre n'affiche que le résultat.
import { useCallback, useEffect, useRef, useState } from 'react'
import chestClosedUrl from '@assets/ui/chest-closed.png'
import chestOpenUrl from '@assets/ui/chest-open.png'
import raysCommon from '@assets/ui/rays-common.png'
import raysRare from '@assets/ui/rays-rare.png'
import raysEpic from '@assets/ui/rays-epic.png'
import raysLegendary from '@assets/ui/rays-legendary.png'
import type { ChestResult, GameView, Rarity, ShopItemView } from '@shared/game'
import { confetti, toast } from '../ui/celebrate'
import { Icon } from '../ui/Icon'
import { Amber, CardArt, Coins, PetWithEffects, RARITY_LABEL, effectsOf, tryOn } from './bits'

const RAYS: Record<Rarity, string> = { common: raysCommon, rare: raysRare, epic: raysEpic, legendary: raysLegendary }
const RARITY_ORDER: readonly Rarity[] = ['common', 'rare', 'epic', 'legendary']
const CONFETTI: Record<Rarity, readonly string[]> = {
  common: ['#c9d6cf', '#ffffff'],
  rare: ['#5fb4ff', '#a6ecff', '#ffffff'],
  epic: ['#c08cff', '#ff8fd8', '#9c6bff', '#ffffff'],
  legendary: ['#ffd23f', '#ff9a3c', '#fff1a8', '#e2583e']
}
/** Durée du coffre qui tremble avant de s'ouvrir. */
const SHAKE_MS = 900

const reducedMotion = (): boolean => window.matchMedia('(prefers-reduced-motion: reduce)').matches

export function ChestsView(props: {
  game: GameView
  selectedId: string | null
  onSelect(id: string | null): void
}): React.JSX.Element {
  const { game } = props
  const c = game.chest
  const [opening, setOpening] = useState(false)
  const [trading, setTrading] = useState(false)
  const exclusives = game.shop.filter((i) => i.chestOnly)
  const found = exclusives.filter((i) => i.owned).length
  const canOpen = game.amber >= c.price

  const trade = async (): Promise<void> => {
    setTrading(true)
    const r = await window.devpetApp.tradeAmber()
    setTrading(false)
    if (!r.ok) toast({ icon: 'warning', title: r.reason ?? 'Not possible', kind: 'error' })
  }

  return (
    <>
      <section className="panel chest-hero">
        <img src={chestClosedUrl} width={24 * 6} height={24 * 6} className="pixel-img" alt="" />
        <div className="grow">
          <h2 className="title">Amber chest</h2>
          <p className="muted small">
            Each chest holds one cosmetic. Items you don't have yet come first, and some can't be bought with coins.
          </p>
          <button className="primary chest-open-btn" disabled={!canOpen || opening} onClick={() => setOpening(true)}>
            {canOpen ? (
              <>
                Open for <Icon name="amber" /> {c.price}
              </>
            ) : (
              `${c.price - game.amber} more amber needed`
            )}
          </button>
          <p className="muted small flush">
            {c.pityIn === 1
              ? 'Your next chest is epic or better.'
              : `Epic or better guaranteed within ${c.pityIn} chests.`}
            {c.opened > 0 && ` Opened so far: ${c.opened}.`}
          </p>
        </div>
      </section>

      <div className="chest-info">
        <section className="panel">
          <h2>Odds</h2>
          <ul className="odds">
            {RARITY_ORDER.map((r) => (
              <li key={r}>
                <span className={`rarity-text ${r}`}>{RARITY_LABEL[r]}</span>
                <div className={`progress grow odds-${r}`}>
                  <div style={{ width: `${c.odds[r]}%` }} />
                </div>
                <span className="num-font nowrap">{c.odds[r]}%</span>
              </li>
            ))}
          </ul>
          <p className="muted small flush">
            If you already own every item of the rarity drawn, you get {c.duplicateRefund} amber back.
          </p>
        </section>

        <section className="panel">
          <h2>Earn amber</h2>
          <ul className="earn">
            <EarnRow label="Reach the daily goal" amount={`+${c.earn.dailyGoal}`} />
            <EarnRow label={`Every ${c.earn.streakEvery} days of streak`} amount={`+${c.earn.streakMilestone}`} />
            <EarnRow label="Each new level" amount={`+${c.earn.levelUp}`} />
            <EarnRow label="Achievements" amount={`+${c.earn.achievement[0]} to ${c.earn.achievement[1]}`} />
          </ul>
          <div className="trade">
            <button
              className="small-btn"
              disabled={trading || c.trade.left <= 0 || game.coins < c.trade.coins}
              onClick={() => void trade()}
            >
              Trade <Coins value={c.trade.coins} animate={false} /> for <Amber value={c.trade.amber} animate={false} />
            </button>
            <span className="muted small">
              {c.trade.left > 0 ? `${c.trade.left} of ${c.trade.perWeek} trades left this week` : 'No trades left this week'}
            </span>
          </div>
        </section>
      </div>

      <section className="panel">
        <div className="header-line">
          <h2>Only in chests</h2>
          <span className="small num-font">
            {found}/{exclusives.length} found
          </span>
        </div>
        <div className="shop-grid">
          {exclusives.map((item) => (
            <ItemCard
              key={item.id}
              item={item}
              game={game}
              selected={props.selectedId === item.id}
              onClick={() => props.onSelect(props.selectedId === item.id ? null : item.id)}
            />
          ))}
        </div>
        <p className="muted small flush">Chests can also hold any cosmetic from the coin shop.</p>
      </section>

      {opening && <ChestOpening game={game} onClose={() => setOpening(false)} />}
    </>
  )
}

function EarnRow({ label, amount }: { label: string; amount: string }): React.JSX.Element {
  return (
    <li>
      <span className="grow">{label}</span>
      <span className="coins amber earn-amount">
        <Icon name="amber" />
        {amount}
      </span>
    </li>
  )
}

/** Carte d'objet, partagée par la grille de la boutique et celle des coffres. */
export function ItemCard(props: {
  item: ShopItemView
  game: GameView
  selected: boolean
  onClick(): void
}): React.JSX.Element {
  const { item, game } = props
  const locked = item.minStage !== null && game.stage.stage < item.minStage && !item.owned
  const affordable = game.coins >= item.price
  const full = item.kind === 'consumable' && item.count !== null && item.max !== null && item.count >= item.max
  return (
    <button
      className={`shop-card r-${item.rarity} ${item.equipped ? 'equipped' : ''} ${props.selected ? 'selected' : ''} ${
        locked ? 'locked' : ''
      } ${item.chestOnly && !item.owned ? 'unfound' : ''}`}
      aria-pressed={props.selected}
      onClick={props.onClick}
    >
      <span className={`rarity-text ${item.rarity}`}>{RARITY_LABEL[item.rarity]}</span>
      {item.animated && (
        <span className="anim-tag" title="Animated">
          <Icon name="sparkle" />
        </span>
      )}
      <div className="card-art">
        <CardArt item={item} game={game} />
      </div>
      <span className="name">{item.name}</span>
      <span className="card-foot">
        {item.equipped ? (
          <span className="status on">Wearing</span>
        ) : item.owned ? (
          <span className="status">Owned</span>
        ) : item.chestOnly ? (
          <span className="status chest-only">
            <Icon name="chest" /> Chest only
          </span>
        ) : locked ? (
          <span className="status lock">
            <Icon name="lock" /> Evolution {item.minStage}
          </span>
        ) : full ? (
          <span className="status">
            {item.count} of {item.max}
          </span>
        ) : (
          <span className={`price ${affordable ? '' : 'short'}`}>
            <Icon name="coin" />
            {item.price.toLocaleString('en-US')}
          </span>
        )}
      </span>
    </button>
  )
}

// ─── Ouverture ───────────────────────────────────────────────────────────────────────────────
type Phase = { step: 'shake' } | { step: 'reveal'; result: Extract<ChestResult, { ok: true }> }

/**
 * Le coffre tremble, s'ouvre dans un rayon de la couleur de la rareté, et l'objet apparaît sur le
 * pet. Un clic (ou Entrée) pendant le tremblement passe directement au résultat ; Échap ferme.
 */
function ChestOpening({ game, onClose }: { game: GameView; onClose(): void }): React.JSX.Element {
  const [phase, setPhase] = useState<Phase>({ step: 'shake' })
  const pending = useRef<Extract<ChestResult, { ok: true }> | null>(null)
  const shaken = useRef(false)
  const dialog = useRef<HTMLDivElement>(null)

  const reveal = useCallback((): void => {
    const result = pending.current
    if (!result) return
    pending.current = null
    setPhase({ step: 'reveal', result })
    if (result.rarity === 'epic' || result.rarity === 'legendary')
      confetti(undefined, result.rarity === 'legendary' ? 160 : 110, CONFETTI[result.rarity])
  }, [])

  const open = useCallback(async (): Promise<void> => {
    setPhase({ step: 'shake' })
    shaken.current = false
    const r = await window.devpetApp.openChest()
    if (!r.ok) {
      toast({ icon: 'warning', title: r.reason, kind: 'error' })
      onClose()
      return
    }
    pending.current = r
    if (shaken.current || reducedMotion()) reveal()
  }, [onClose, reveal])

  // Un seul tirage par montage (StrictMode monte deux fois en dev : on ne rejoue pas l'effet).
  const started = useRef(false)
  useEffect(() => {
    if (started.current) return
    started.current = true
    void open()
  }, [open])

  // Fin du tremblement : on révèle si le résultat est déjà là (sinon dès qu'il arrive).
  useEffect(() => {
    if (phase.step !== 'shake') return
    const t = setTimeout(() => {
      shaken.current = true
      reveal()
    }, SHAKE_MS)
    return () => clearTimeout(t)
  }, [phase, reveal])

  useEffect(() => {
    dialog.current?.focus()
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const skip = (): void => {
    if (phase.step === 'shake') {
      shaken.current = true
      reveal()
    }
  }

  const item = phase.step === 'reveal' ? game.shop.find((i) => i.id === phase.result.itemId) ?? null : null
  const outfit = item ? tryOn(game, item) : []
  const fx = effectsOf(game, outfit)

  return (
    <div className="chest-modal" role="dialog" aria-modal="true" aria-label="Opening a chest" onClick={skip}>
      <div
        ref={dialog}
        tabIndex={-1}
        className={`panel chest-dialog ${phase.step === 'reveal' ? `r-${phase.result.rarity}` : ''}`}
        onClick={(e) => {
          e.stopPropagation()
          skip()
        }}
      >
        {phase.step === 'shake' || !item ? (
          <div className="chest-stage">
            <img src={chestClosedUrl} width={24 * 8} height={24 * 8} className="pixel-img chest-shake" alt="" />
            <p className="muted small center">Click to skip</p>
          </div>
        ) : (
          <>
            <div className="chest-stage revealed">
              <div className="rays" style={{ backgroundImage: `url("${RAYS[phase.result.rarity]}")` }} />
              <img src={chestOpenUrl} width={24 * 6} height={24 * 6} className="pixel-img chest-base" alt="" />
              <div className="reveal-pet">
                <PetWithEffects
                  stage={game.stage.stage}
                  cosmetics={outfit}
                  aura={fx.aura}
                  trail={fx.trail}
                  scale={5}
                  anim={item.slot === 'trail' ? 'walk' : 'happy'}
                />
              </div>
            </div>
            <div className="reveal-text">
              <span className={`rarity-text ${phase.result.rarity}`}>{RARITY_LABEL[phase.result.rarity]}</span>
              <h2 className="title flush">{item.name}</h2>
              <p className="muted small flush">
                {phase.result.duplicate ? (
                  <>
                    Already in your collection. You get <Amber value={phase.result.refund} animate={false} /> back.
                  </>
                ) : item.chestOnly ? (
                  'New, and only found in chests.'
                ) : (
                  'New in your collection.'
                )}
              </p>
            </div>
            <div className="row reveal-actions">
              {!phase.result.duplicate && item.slot && !item.equipped && (
                <button
                  className="primary"
                  onClick={() => {
                    void window.devpetApp.equip(item.slot!, item.id)
                    onClose()
                  }}
                >
                  Wear it
                </button>
              )}
              {game.amber >= game.chest.price && (
                <button onClick={() => void open()}>
                  Open another <Icon name="amber" /> {game.chest.price}
                </button>
              )}
              <button onClick={onClose}>Close</button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
