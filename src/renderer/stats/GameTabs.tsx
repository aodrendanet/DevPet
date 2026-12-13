// Onglets "Pet", "Shop" et "Achievements". Tout vient de la vue calculée par le main (GameView) :
// cette fenêtre n'invente aucun chiffre, elle affiche et transmet les clics.
import { useState } from 'react'
import { formatDuration } from '@shared/format'
import type { AchievementView, GameView, ShopItemView } from '@shared/game'
import type { Slot } from '@shared/ipc'
import { PetPreview } from './PetPreview'

const equippedIds = (g: GameView): string[] => {
  // Même ordre de dessin que le pet : cou, visage, tête.
  const order: Slot[] = ['neck', 'face', 'head']
  return order.flatMap((slot) => g.shop.filter((i) => i.equipped && i.slot === slot).map((i) => i.id))
}

export function PetTab({ game }: { game: GameView }): React.JSX.Element {
  const next = game.nextStage
  const hours = game.totalSeconds / 3600
  return (
    <>
      <section className="panel" style={{ display: 'flex', gap: 20, alignItems: 'center' }}>
        <PetPreview stage={game.stage.stage} cosmetics={equippedIds(game)} scale={4} />
        <div className="grow">
          <div className="header-line">
            <h2 style={{ margin: 0 }}>
              {game.stage.name} · Level {game.level.level}
            </h2>
            <span className="coins">{game.coins.toLocaleString('en-US')} coins</span>
          </div>
          <div className="progress" title={`${Math.floor(game.level.into)} / ${game.level.span} XP`}>
            <div style={{ width: `${(game.level.into / game.level.span) * 100}%` }} />
          </div>
          <p className="muted small" style={{ margin: '4px 0 12px' }}>
            {Math.floor(game.level.span - game.level.into)} XP to level {game.level.level + 1} · 1 XP per progress point
          </p>
          {next ? (
            <>
              <div className="progress gold">
                <div style={{ width: `${Math.min(100, (hours / next.hours) * 100)}%` }} />
              </div>
              <p className="muted small" style={{ margin: '4px 0 0' }}>
                Evolves into <strong>{next.name}</strong> at {next.hours} h of coding — {formatDuration(game.totalSeconds)}{' '}
                so far
              </p>
            </>
          ) : (
            <p className="small" style={{ margin: 0 }}>
              Fully evolved — {formatDuration(game.totalSeconds)} of real coding. Legend.
            </p>
          )}
        </div>
      </section>

      <section className="panel">
        <h2>Streak</h2>
        <div className="stats-grid">
          <Tile label="Current streak" value={`${game.streak.current} day${game.streak.current === 1 ? '' : 's'}`} />
          <Tile label="Best streak" value={`${game.streak.best} day${game.streak.best === 1 ? '' : 's'}`} />
          <Tile label="Streak freezes" value={`${'❄'.repeat(game.streak.freezes) || '—'}`} />
          <Tile label="Coins earned" value={game.earned.toLocaleString('en-US')} />
        </div>
        <p className="muted small" style={{ marginBottom: 0 }}>
          A day counts after 15 minutes of coding. A streak freeze (Shop) saves your streak on a missed day — it is used
          automatically.
          {game.streak.frozenDays.length > 0 && ` Saved days: ${game.streak.frozenDays.join(', ')}.`}
        </p>
      </section>
    </>
  )
}

export function ShopTab({ game }: { game: GameView }): React.JSX.Element {
  const [message, setMessage] = useState<string | null>(null)
  const flash = (text: string): void => {
    setMessage(text)
    setTimeout(() => setMessage(null), 2500)
  }
  const buy = (item: ShopItemView): void =>
    void window.devpetApp.buy(item.id).then((r) => flash(r.ok ? `Bought ${item.name}!` : (r.reason ?? 'Not possible')))
  const toggle = (item: ShopItemView): void =>
    void window.devpetApp.equip(item.slot!, item.equipped ? null : item.id)

  return (
    <section className="panel">
      <div className="header-line">
        <h2 style={{ margin: 0 }}>Shop</h2>
        <span className="coins">{game.coins.toLocaleString('en-US')} coins</span>
      </div>
      <p className="muted small" style={{ marginTop: 0 }}>
        Coins come from real progress: coding time, saves, changed lines and commits (with hourly caps), plus streak
        bonuses and achievements.
      </p>
      <div className="shop-grid">
        {game.shop.map((item) => {
          const locked = item.minStage !== null && game.stage.stage < item.minStage
          const full = item.kind === 'consumable' && item.count !== null && item.max !== null && item.count >= item.max
          return (
            <div key={item.id} className={`shop-item ${item.equipped ? 'equipped' : ''}`}>
              {item.kind === 'cosmetic' ? (
                <PetPreview stage={game.stage.stage} cosmetics={[item.id]} scale={2} />
              ) : (
                <div style={{ fontSize: 40, lineHeight: '64px' }} aria-hidden>
                  ❄
                </div>
              )}
              <span className="name">{item.name}</span>
              {item.description && <span className="muted small">{item.description}</span>}
              {item.kind === 'consumable' && (
                <span className="small">
                  Owned: {item.count} / {item.max}
                </span>
              )}
              {item.owned ? (
                <button className={item.equipped ? '' : 'primary'} onClick={() => toggle(item)}>
                  {item.equipped ? 'Take off' : 'Wear'}
                </button>
              ) : locked ? (
                <span className="muted small">Unlocks at evolution {item.minStage}</span>
              ) : (
                <button disabled={full || game.coins < item.price} onClick={() => buy(item)}>
                  {full ? 'Max owned' : `Buy · ${item.price}`}
                </button>
              )}
            </div>
          )
        })}
      </div>
      {message && (
        <div className="toast" role="status">
          {message}
        </div>
      )}
    </section>
  )
}

export function AchievementsTab({ game }: { game: GameView }): React.JSX.Element {
  const done = game.achievements.filter((a) => a.unlockedAt !== null).length
  return (
    <section className="panel">
      <div className="header-line">
        <h2 style={{ margin: 0 }}>Achievements</h2>
        <span className="muted">
          {done} / {game.achievements.length}
        </span>
      </div>
      {game.achievements.map((a) => (
        <AchievementRow key={a.id} a={a} />
      ))}
    </section>
  )
}

function AchievementRow({ a }: { a: AchievementView }): React.JSX.Element {
  const fmt = (v: number): string => (a.unit === 'seconds' ? formatDuration(v) : Math.floor(v).toLocaleString('en-US'))
  const done = a.unlockedAt !== null
  return (
    <div className={`achievement ${done ? 'done' : ''}`}>
      <span className="icon" aria-hidden>
        🏆
      </span>
      <div>
        <div style={{ fontWeight: 600 }}>{a.name}</div>
        <div className="muted small">{a.description}</div>
      </div>
      <div className="small" style={{ textAlign: 'right' }}>
        {done ? (
          <span className="muted">{new Date(a.unlockedAt!).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</span>
        ) : (
          <span className="muted">
            {fmt(a.value)} / {fmt(a.goal)}
          </span>
        )}
        <div className="coins">+{a.reward}</div>
      </div>
      {!done && (
        <div className="progress">
          <div style={{ width: `${(a.value / a.goal) * 100}%` }} />
        </div>
      )}
    </div>
  )
}

function Tile({ label, value }: { label: string; value: string }): React.JSX.Element {
  return (
    <div className="stat">
      <div className="value">{value}</div>
      <div className="label">{label}</div>
    </div>
  )
}
