// Profil d'un joueur : son pet avec ses effets, son humeur, ses succès, ses fleurs. Le même écran
// sert pour soi (ce que les amis voient), avec le choix de l'humeur.
import { ACHIEVEMENTS } from '@game/achievements'
import { SPECIES } from '@game/garden'
import { DEFAULT_NAME } from '@game/profile'
import { type LeaderboardEntry, VIBES, type Vibe } from '@shared/friends'
import { formatDuration } from '@shared/format'
import type { GameView } from '@shared/game'
import { Icon } from '../ui/Icon'
import type { IconName } from '../ui/icons'
import { ACHIEVEMENT_ICON } from './GameTabs'
import { plantArt } from './Garden'
import { PetWithEffects } from './bits'
import { Stat } from './History'
import { friendLook } from './room/RoomPanel'

export const VIBE: Record<Vibe, { icon: IconName; label: string }> = {
  shipping: { icon: 'rocket', label: 'Shipping' },
  debugging: { icon: 'bug', label: 'Chasing a bug' },
  learning: { icon: 'book', label: 'Learning' },
  refactoring: { icon: 'brush', label: 'Refactoring' },
  pairing: { icon: 'friends', label: 'Up for pairing' },
  break: { icon: 'coffee', label: 'On a break' }
}

export const petNameOf = (e: LeaderboardEntry): string => e.card?.petName || DEFAULT_NAME

export function Profile(props: {
  entry: LeaderboardEntry
  game: GameView
  onBack(): void
  onVisit(): void
}): React.JSX.Element {
  const { entry: e, game } = props
  const card = e.card
  const vibe = e.isMe ? game.vibe : card?.vibe
  const unlocked = new Set(card?.achievements)
  const mine = new Set(game.achievements.filter((a) => a.unlockedAt !== null).map((a) => a.id))
  const toEarn = e.isMe ? 0 : [...unlocked].filter((id) => !mine.has(id)).length
  return (
    <>
      <div className="visit-head">
        <h2 className="title">{e.username}</h2>
        {!e.isMe && e.hasRoom && (
          <button className="primary" onClick={props.onVisit}>
            <Icon name="door" /> Visit the room
          </button>
        )}
        <button onClick={props.onBack}>Back</button>
      </div>
      <section className="panel profile">
        <div className="profile-pet">
          <PetWithEffects {...friendLook(e)} scale={5} anim={card?.trail ? 'walk' : 'idle'} />
        </div>
        <div className="grow">
          <h2 className="title">{petNameOf(e)}</h2>
          <div className="row wrap">
            <span className="level-badge">Lv {e.level}</span>
            <span className="muted">{game.stages.find((s) => s.stage === e.stage)?.name}</span>
            {vibe && (
              <span className="badge">
                <Icon name={VIBE[vibe].icon} /> {VIBE[vibe].label}
              </span>
            )}
          </div>
          {e.isMe && (
            <div className="vibes">
              <span className="muted small">Tell your friends what you are up to:</span>
              <div className="chips">
                {VIBES.map((v) => (
                  <button
                    key={v}
                    className="chip"
                    aria-pressed={game.vibe === v}
                    onClick={() => void window.devpetApp.setVibe(game.vibe === v ? null : v)}
                  >
                    <Icon name={VIBE[v].icon} /> {VIBE[v].label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>
      <div className="stats-grid">
        <Stat icon="clock" label="Coded this week" value={formatDuration(e.weekSeconds)} />
        <Stat icon="commit" label="Commits this week" value={e.weekCommits} />
        <Stat icon="flame" label="Day streak" value={e.streak} />
        {card && <Stat icon="gamepad" label="Hotfix record" value={card.best} />}
      </div>
      {card ? (
        <>
          <section className="panel">
            <div className="header-line">
              <h2>
                {unlocked.size} of {ACHIEVEMENTS.length} achievements
              </h2>
              {toEarn > 0 && (
                <span className="muted small">
                  {toEarn} you {toEarn === 1 ? "don't have yet" : 'still have to earn'}
                </span>
              )}
            </div>
            <ul className="badges">
              {ACHIEVEMENTS.map((a) => (
                <li key={a.id} className={unlocked.has(a.id) ? 'on' : ''} title={`${a.name}: ${a.description}`}>
                  <Icon
                    name={ACHIEVEMENT_ICON[a.id] ?? 'trophy'}
                    scale={3}
                    label={unlocked.has(a.id) ? a.name : `${a.name}, locked`}
                  />
                </li>
              ))}
            </ul>
          </section>
          <section className="panel">
            <h2>
              {card.plants.length} of {SPECIES.length} flowers grown
            </h2>
            <ul className="profile-flowers">
              {SPECIES.map((s) => (
                <li key={s.id} className={card.plants.includes(s.id) ? '' : 'unknown'} title={s.name}>
                  <img className="pixel-img" src={plantArt(s.id)} width={48} height={72} alt={s.name} />
                </li>
              ))}
            </ul>
          </section>
        </>
      ) : (
        <p className="muted small">{e.isMe
            ? 'Your friends cannot see your pet profile yet: the friends server is missing it.'
            : `${e.username} has not shared a profile yet. It appears once they update Devpet.`}</p>
      )}
    </>
  )
}
