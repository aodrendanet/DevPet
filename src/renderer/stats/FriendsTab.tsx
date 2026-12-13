// Onglet Friends : créer un compte / se connecter, puis classement entre amis, demandes d'ami,
// ajout par pseudo et liste d'amis.
import { useCallback, useEffect, useState } from 'react'
import type { FriendEntry, FriendsStatus, Leaderboard } from '@shared/friends'
import { formatDuration } from '@shared/format'
import { useFriends } from '../ui/hooks'
import { Icon } from '../ui/Icon'
import { PetPreview } from './PetPreview'

/** Ce qui est partagé, dit une seule fois et clairement. */
const SHARED =
  'Only your weekly coding time, commits, streak, level and pet look are shared with other players. Nothing else.'

const REFRESH_MS = 60_000

export function FriendsTab(): React.JSX.Element {
  const status = useFriends()
  if (!status) return <p className="muted">Loading…</p>
  if (!status.configured) {
    return (
      <section className="panel">
        <h2>Friends</h2>
        <p className="small">The friends leaderboard isn't set up in this version of Devpet.</p>
        <p className="muted small" style={{ margin: 0 }}>
          Developer: see <code>supabase/README.md</code> to connect a free Supabase project, then rebuild.
        </p>
      </section>
    )
  }
  return status.signedIn ? <Board status={status} /> : <AccountForm />
}

function AccountForm(): React.JSX.Element {
  const [mode, setMode] = useState<'signup' | 'login'>('signup')
  const [username, setUsername] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ kind: 'error' | 'info'; text: string } | null>(null)

  const submit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault()
    setBusy(true)
    setMessage(null)
    const result =
      mode === 'signup'
        ? await window.devpetApp.friendsSignUp(email, password, username)
        : await window.devpetApp.friendsSignIn(email, password)
    setBusy(false)
    if (!result.ok) setMessage({ kind: 'error', text: result.error })
    else if (result.needsConfirmation) {
      setMode('login')
      setMessage({ kind: 'info', text: 'Almost there: confirm your email (check your inbox), then log in here.' })
    }
    // Sinon : connecté, le statut poussé par le main affiche le classement.
  }

  return (
    <section className="panel">
      <h2>Friends leaderboard</h2>
      <p className="small" style={{ marginTop: 0 }}>
        {mode === 'signup'
          ? 'Create an account to compare your coding week with your friends.'
          : 'Welcome back! Log in to see the leaderboard.'}
      </p>
      <form className="account-form" onSubmit={(e) => void submit(e)}>
        {mode === 'signup' && (
          <label>
            Username
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              maxLength={20}
              autoComplete="username"
              placeholder="3–20 letters, digits or _"
              required
            />
          </label>
        )}
        <label>
          Email
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required />
        </label>
        <label>
          Password
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
            placeholder={mode === 'signup' ? 'At least 8 characters' : ''}
            required
          />
        </label>
        {message && <p className={message.kind === 'error' ? 'warn small' : 'small'}>{message.text}</p>}
        <div className="row">
          <button type="submit" className="primary" disabled={busy}>
            {busy ? 'Please wait…' : mode === 'signup' ? 'Create account' : 'Log in'}
          </button>
          <button
            type="button"
            className="link"
            onClick={() => {
              setMode(mode === 'signup' ? 'login' : 'signup')
              setMessage(null)
            }}
          >
            {mode === 'signup' ? 'I already have an account' : 'Create an account instead'}
          </button>
        </div>
      </form>
      <p className="muted small" style={{ marginBottom: 0 }}>
        {SHARED}
      </p>
    </section>
  )
}

/** Connecté : classement (soi + amis acceptés), demandes reçues, ajout d'ami, liste d'amis. */
function Board({ status }: { status: FriendsStatus }): React.JSX.Element {
  const [board, setBoard] = useState<Leaderboard | null>(null)
  const [friends, setFriends] = useState<FriendEntry[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    const [b, f] = await Promise.all([window.devpetApp.getLeaderboard(), window.devpetApp.getFriendList()])
    setLoading(false)
    const err = 'error' in b ? b.error : 'error' in f ? f.error : null
    setError(err)
    if (!('error' in b)) setBoard(b)
    if (!('error' in f)) setFriends(f)
  }, [])

  // Rafraîchi chaque minute, seulement tant que l'onglet est affiché.
  useEffect(() => {
    const timer = setInterval(() => void load(), REFRESH_MS)
    return () => clearInterval(timer)
  }, [load])

  // À l'ouverture, et dès qu'une nouvelle demande d'ami arrive pendant que l'onglet est ouvert.
  useEffect(() => {
    void load()
  }, [status.incomingRequests, load])

  const incoming = friends?.filter((f) => f.status === 'pending' && !f.outgoing) ?? []
  const outgoing = friends?.filter((f) => f.status === 'pending' && f.outgoing) ?? []
  const accepted = friends?.filter((f) => f.status === 'accepted') ?? []

  return (
    <>
      {incoming.length > 0 && <Requests requests={incoming} onChange={load} />}

      <section className="panel">
        <div className="header-line">
          <h2 style={{ margin: 0 }}>This week</h2>
          <button onClick={() => void load()} disabled={loading}>
            {loading ? 'Refreshing…' : 'Refresh'}
          </button>
        </div>
        {(error ?? status.error) && <div className="error-banner">{error ?? status.error}</div>}
        {!board && !error && <p className="muted">Loading…</p>}
        {board && (
          <ol className="leaderboard">
            {board.entries.map((e) => (
              <li key={e.username} className={`${e.isMe ? 'me' : ''} ${e.rank !== null && e.rank <= 3 ? `top top-${e.rank}` : ''}`}>
                <span className="rank">
                  {e.rank === null ? (
                    '–'
                  ) : e.rank <= 3 ? (
                    <Icon name={`medal-${e.rank as 1 | 2 | 3}`} scale={3} label={`Rank ${e.rank}`} />
                  ) : (
                    `#${e.rank}`
                  )}
                </span>
                <PetPreview stage={e.stage} cosmetics={e.cosmetics} scale={2} />
                <span className="who">
                  <span className="name">
                    {e.username}
                    {e.isMe && <span className="muted"> (you)</span>}
                  </span>
                  <span className="meta muted small">
                    <span>Level {e.level}</span>
                    <span title="Streak (days)">
                      <Icon name="flame" className={e.streak > 0 ? '' : 'off'} /> {e.streak}
                    </span>
                    <span>
                      {e.weekCommits} commit{e.weekCommits === 1 ? '' : 's'}
                    </span>
                  </span>
                </span>
                <span className="time">{formatDuration(e.weekSeconds)}</span>
              </li>
            ))}
          </ol>
        )}
        {friends && accepted.length === 0 && (
          <p className="small">No friends yet. Add them by their Devpet username below: they show up here once they accept.</p>
        )}
        <p className="muted small" style={{ marginBottom: 0 }}>
          Ranked by coding time this week (Monday to Sunday), then commits.
        </p>
      </section>

      <AddFriend onChange={load} />

      {(accepted.length > 0 || outgoing.length > 0) && (
        <section className="panel">
          <h2>Your friends</h2>
          <ul className="friend-list">
            {accepted.map((f) => (
              <FriendRow key={f.userId} friend={f} action="Remove" confirm={`Remove ${f.username} from your friends?`} onChange={load} />
            ))}
            {outgoing.map((f) => (
              <FriendRow key={f.userId} friend={f} action="Cancel request" note="request sent" onChange={load} />
            ))}
          </ul>
        </section>
      )}

      <p className="muted small">
        Signed in as <strong>{status.username ?? status.email}</strong>. {SHARED}
      </p>
    </>
  )
}

function Requests({ requests, onChange }: { requests: FriendEntry[]; onChange(): Promise<void> }): React.JSX.Element {
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const answer = async (id: string, accept: boolean): Promise<void> => {
    setBusy(id)
    const result = await window.devpetApp.respondFriend(id, accept)
    setBusy(null)
    setError(result.ok ? null : result.error)
    await onChange()
  }
  return (
    <section className="panel requests">
      <h2>Friend requests</h2>
      <ul className="friend-list">
        {requests.map((r) => (
          <li key={r.userId}>
            <span className="grow">
              <strong>{r.username}</strong> <span className="muted small">wants to be your friend</span>
            </span>
            <button className="primary" disabled={busy !== null} onClick={() => void answer(r.userId, true)}>
              Accept
            </button>
            <button disabled={busy !== null} onClick={() => void answer(r.userId, false)}>
              Decline
            </button>
          </li>
        ))}
      </ul>
      {error && <p className="warn small">{error}</p>}
    </section>
  )
}

function AddFriend({ onChange }: { onChange(): Promise<void> }): React.JSX.Element {
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ kind: 'error' | 'info'; text: string } | null>(null)
  const submit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault()
    setBusy(true)
    const result = await window.devpetApp.addFriend(name)
    setBusy(false)
    if (result.ok) {
      setName('')
      setMessage({ kind: 'info', text: result.message ?? 'Request sent.' })
      await onChange()
    } else setMessage({ kind: 'error', text: result.error })
  }
  return (
    <section className="panel">
      <h2>Add a friend</h2>
      <form className="row" onSubmit={(e) => void submit(e)}>
        <input
          type="text"
          className="grow"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Their Devpet username"
          maxLength={20}
          aria-label="Friend's username"
        />
        <button type="submit" className="primary" disabled={busy || !name.trim()}>
          {busy ? 'Sending…' : 'Send request'}
        </button>
      </form>
      {message && <p className={message.kind === 'error' ? 'warn small' : 'small'}>{message.text}</p>}
    </section>
  )
}

function FriendRow(props: {
  friend: FriendEntry
  action: string
  note?: string
  confirm?: string
  onChange(): Promise<void>
}): React.JSX.Element {
  const [busy, setBusy] = useState(false)
  const run = async (): Promise<void> => {
    if (props.confirm && !window.confirm(props.confirm)) return
    setBusy(true)
    await window.devpetApp.removeFriend(props.friend.userId)
    setBusy(false)
    await props.onChange()
  }
  return (
    <li>
      <span className="grow">
        {props.friend.username}
        {props.note && <span className="muted small"> ({props.note})</span>}
      </span>
      <button className="link" disabled={busy} onClick={() => void run()}>
        {props.action}
      </button>
    </li>
  )
}
