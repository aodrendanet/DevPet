import { afterEach, describe, expect, it, vi } from 'vitest'
import type { FriendCard, FriendEntry, FriendsStatus, Leaderboard, ReceivedTreat } from '@shared/friends'
import type { RoomLayout } from '@shared/room'
import type { StatsPayload, StatsRow } from '../game/friends'
import { type FriendsBackend, FriendsService, SYNC_EVERY_MS, TREATS_EVERY_MS, friendlyError } from './friends-service'

/** Faux serveur en mémoire. */
function fakeBackend(opts: { confirmEmail?: boolean } = {}) {
  const accounts = new Map<string, { id: string; password: string; username: string }>()
  const pushes: StatsPayload[] = []
  let session: { id: string; email: string } | null = null
  let offline = false
  let oldSchema = false
  const rooms = new Map<string, RoomLayout>()
  const cards = new Map<string, unknown>()
  let cardPushes = 0
  let noCards = false
  const treats: ReceivedTreat[] = []
  const links: Array<{ from: string; to: string; status: 'pending' | 'accepted' }> = []
  const check = (): void => {
    if (offline) throw new TypeError('fetch failed')
  }
  const checkRooms = (): void => {
    check()
    if (oldSchema) throw { code: 'PGRST205', message: "Could not find the table 'public.rooms' in the schema cache" }
  }
  const checkCards = (): void => {
    check()
    if (noCards) throw { code: 'PGRST205', message: "Could not find the table 'public.cards' in the schema cache" }
  }
  const backend: FriendsBackend = {
    async pushCard(id, card) {
      checkCards()
      cardPushes++
      cards.set(id, card)
    },
    async cards() {
      checkCards()
      return [...cards].map(([user_id, card]) => ({ user_id, card }))
    },
    async pushRoom(id, layout) {
      checkRooms()
      if (layout) rooms.set(id, layout)
      else rooms.delete(id)
    },
    async openRooms() {
      checkRooms()
      return [...rooms.keys()]
    },
    async room(id) {
      checkRooms()
      return rooms.get(id) ?? null
    },
    async sendTreat() {
      checkRooms()
    },
    async treats() {
      checkRooms()
      return [...treats].reverse()
    },
    async currentUser() {
      check()
      return session
    },
    async signUp(email, password, username) {
      check()
      if (accounts.has(email)) throw new Error('User already registered')
      const id = `id-${accounts.size + 1}`
      accounts.set(email, { id, password, username })
      if (opts.confirmEmail) return { session: false }
      session = { id, email }
      return { session: true }
    },
    async signIn(email, password) {
      check()
      const a = accounts.get(email)
      if (!a || a.password !== password) throw new Error('Invalid login credentials')
      session = { id: a.id, email }
    },
    async signOut() {
      session = null
    },
    async usernameAvailable(name) {
      check()
      return ![...accounts.values()].some((a) => a.username.toLowerCase() === name.toLowerCase())
    },
    async username(id) {
      return [...accounts.values()].find((a) => a.id === id)?.username ?? null
    },
    async push(_id, payload) {
      check()
      pushes.push(payload)
    },
    async rows(): Promise<StatsRow[]> {
      check()
      return [...accounts.entries()].map(([, a], i) => ({
        ...(pushes.at(-1) ?? { week_key: '2026-12-07', week_seconds: 0, week_commits: 0, streak: 0, level: 1, stage: 1, cosmetics: [] }),
        week_seconds: i === 0 ? (pushes.at(-1)?.week_seconds ?? 0) : 10_000,
        user_id: a.id,
        username: a.username,
        updated_at: '2026-12-10T10:00:00Z'
      }))
    },
    async deleteAccount() {
      check()
      for (const [email, a] of accounts) if (a.id === session?.id) accounts.delete(email)
      session = null
    },
    async friends(): Promise<FriendEntry[]> {
      check()
      const me = session!.id
      return links
        .filter((l) => l.from === me || l.to === me)
        .map((l) => {
          const other = l.from === me ? l.to : l.from
          const name = [...accounts.values()].find((a) => a.id === other)!.username
          return { userId: other, username: name, status: l.status, outgoing: l.from === me, since: 0 }
        })
    },
    async sendRequest(username) {
      check()
      const me = session!.id
      const target = [...accounts.values()].find((a) => a.username.toLowerCase() === username.toLowerCase())
      if (!target) throw new Error(`No player named "${username}".`)
      const reverse = links.find((l) => l.from === target.id && l.to === me)
      if (reverse) {
        reverse.status = 'accepted'
        return 'accepted'
      }
      links.push({ from: me, to: target.id, status: 'pending' })
      return 'sent'
    },
    async respond(requesterId, accept) {
      const i = links.findIndex((l) => l.from === requesterId && l.to === session!.id)
      if (i < 0) throw new Error('This request no longer exists.')
      if (accept) links[i]!.status = 'accepted'
      else links.splice(i, 1)
    },
    async removeFriend(userId) {
      const me = session!.id
      for (let i = links.length - 1; i >= 0; i--) {
        const l = links[i]!
        if ((l.from === me && l.to === userId) || (l.to === me && l.from === userId)) links.splice(i, 1)
      }
    }
  }
  return {
    backend,
    accounts,
    pushes,
    rooms,
    treats,
    cards,
    cardPushes: () => cardPushes,
    setNoCards: (v: boolean) => (noCards = v),
    setOffline: (v: boolean) => (offline = v),
    setOldSchema: (v: boolean) => (oldSchema = v),
    setSession: (s: typeof session) => (session = s),
    links,
    /** Simule une demande envoyée par un autre joueur. */
    requestFrom: (fromId: string, toId: string) => links.push({ from: fromId, to: toId, status: 'pending' })
  }
}

function service(backend: FriendsBackend | null, seconds = { v: 600 }) {
  const statuses: FriendsStatus[] = []
  const requests: string[] = []
  const mine: { room: RoomLayout | null; seen: number; announced: number[][] } = { room: null, seen: 0, announced: [] }
  const card: { v: FriendCard } = {
    v: { petName: 'Pixel', vibe: null, aura: null, trail: null, best: 0, weekBest: 0, week: '', achievements: [], plants: [] }
  }
  const boards: Leaderboard[] = []
  const s = new FriendsService({
    card: () => card.v,
    onBoard: (b) => boards.push(b),
    room: () => mine.room,
    lastTreat: { get: () => mine.seen, set: (id) => (mine.seen = id) },
    onTreats: (list) => mine.announced.push(list.map((t) => t.id)),
    backend,
    payload: () => ({ week_key: '2026-12-07', week_seconds: seconds.v, week_commits: 1, streak: 2, level: 3, stage: 1, cosmetics: [] }),
    onStatus: (st) => statuses.push(st),
    onFriendRequest: (name) => requests.push(name)
  })
  return { s, statuses, seconds, requests, mine, card, boards }
}

afterEach(() => vi.useRealTimers())

describe('FriendsService', () => {
  it('sans serveur configuré : indisponible, rien ne plante', async () => {
    const { s } = service(null)
    await s.start()
    expect(s.status()).toMatchObject({ configured: false, signedIn: false })
    expect(await s.signUp('a@b.co', 'password1', 'alice')).toEqual({ ok: false, error: expect.stringMatching(/not available/) })
  })

  it("inscription : vérifie le formulaire, le pseudo, puis envoie aussitôt les totaux", async () => {
    const f = fakeBackend()
    const { s } = service(f.backend)
    expect(await s.signUp('a@b.co', 'short', 'alice')).toMatchObject({ ok: false, error: expect.stringMatching(/at least 8/) })
    expect(await s.signUp('not-an-email', 'password1', 'alice')).toMatchObject({ ok: false })
    expect(await s.signUp('a@b.co', 'password1', 'alice')).toEqual({ ok: true })
    expect(s.status()).toMatchObject({ signedIn: true, username: 'alice', email: 'a@b.co' })
    expect(f.pushes).toHaveLength(1)
    s.stop()
    const other = service(f.backend).s
    expect(await other.signUp('c@d.co', 'password1', 'ALICE')).toEqual({ ok: false, error: 'This username is taken.' })
    expect(await other.signUp('a@b.co', 'password1', 'bob')).toMatchObject({ ok: false, error: expect.stringMatching(/already exists/) })
  })

  it("serveur qui exige la confirmation de l'email", async () => {
    const f = fakeBackend({ confirmEmail: true })
    const { s } = service(f.backend)
    expect(await s.signUp('a@b.co', 'password1', 'alice')).toEqual({ ok: true, needsConfirmation: true })
    expect(s.status().signedIn).toBe(false)
  })

  it('connexion, mauvais mot de passe, déconnexion', async () => {
    const f = fakeBackend()
    f.accounts.set('a@b.co', { id: 'id-1', password: 'password1', username: 'alice' })
    const { s } = service(f.backend)
    expect(await s.signIn('a@b.co', 'nope')).toEqual({ ok: false, error: 'Wrong email or password.' })
    expect(await s.signIn('a@b.co', 'password1')).toEqual({ ok: true })
    expect(s.status().username).toBe('alice')
    await s.signOut()
    expect(s.status()).toMatchObject({ signedIn: false, username: null })
  })

  it("restaure la session au démarrage ; n'envoie que si les totaux ont changé, toutes les 15 min", async () => {
    vi.useFakeTimers()
    const f = fakeBackend()
    f.accounts.set('a@b.co', { id: 'id-1', password: 'password1', username: 'alice' })
    f.setSession({ id: 'id-1', email: 'a@b.co' })
    const { s, seconds } = service(f.backend)
    await s.start()
    expect(s.status().signedIn).toBe(true)
    expect(f.pushes).toHaveLength(1)
    await vi.advanceTimersByTimeAsync(SYNC_EVERY_MS)
    expect(f.pushes).toHaveLength(1) // rien de neuf
    seconds.v = 1500
    await vi.advanceTimersByTimeAsync(SYNC_EVERY_MS)
    expect(f.pushes.map((p) => p.week_seconds)).toEqual([600, 1500])
    s.stop()
  })

  it('hors ligne : message clair, puis renvoi quand le réseau revient', async () => {
    const f = fakeBackend()
    f.accounts.set('a@b.co', { id: 'id-1', password: 'password1', username: 'alice' })
    f.setSession({ id: 'id-1', email: 'a@b.co' })
    const { s } = service(f.backend)
    await s.start()
    f.setOffline(true)
    const board = await s.leaderboard()
    expect(board).toEqual({ error: "Can't reach the server. Check your internet connection." })
    f.setOffline(false)
    const ok = await s.leaderboard()
    expect('entries' in ok && ok.entries.map((e) => [e.username, e.isMe])).toEqual([['alice', true]])
    s.stop()
  })

  it('supprimer son compte', async () => {
    const f = fakeBackend()
    const { s } = service(f.backend)
    await s.signUp('a@b.co', 'password1', 'alice')
    expect(await s.deleteAccount()).toEqual({ ok: true })
    expect(f.accounts.size).toBe(0)
    expect(s.status().signedIn).toBe(false)
  })

  it('ajouter un ami, accepter, refuser, retirer', async () => {
    const f = fakeBackend()
    f.accounts.set('b@b.co', { id: 'bob', password: 'password1', username: 'bob' })
    f.accounts.set('c@c.co', { id: 'carl', password: 'password1', username: 'carl' })
    const { s } = service(f.backend)
    await s.signUp('a@b.co', 'password1', 'alice')
    expect(await s.addFriend('  ')).toMatchObject({ ok: false })
    expect(await s.addFriend('nobody')).toEqual({ ok: false, error: 'No player named "nobody".' })
    expect(await s.addFriend('bob')).toEqual({ ok: true, message: expect.stringMatching(/Request sent to bob/) })
    // Carl avait déjà demandé Alice : demander Carl en retour = amis tout de suite.
    f.requestFrom('carl', 'id-3')
    expect(await s.addFriend('carl')).toEqual({ ok: true, message: expect.stringMatching(/now friends/) })
    const list = await s.friendList()
    expect(Array.isArray(list) && list.map((e) => [e.username, e.status, e.outgoing])).toEqual([
      ['bob', 'pending', true],
      ['carl', 'accepted', false]
    ])
    expect(await s.removeFriend('bob')).toEqual({ ok: true })
    expect(await s.respond('bob', true)).toEqual({ ok: false, error: 'This request no longer exists.' })
    s.stop()
  })

  it("demandes reçues : compteur, notification seulement pour les nouvelles", async () => {
    vi.useFakeTimers()
    const f = fakeBackend()
    f.accounts.set('a@b.co', { id: 'me', password: 'password1', username: 'alice' })
    f.accounts.set('b@b.co', { id: 'bob', password: 'password1', username: 'bob' })
    f.accounts.set('c@c.co', { id: 'carl', password: 'password1', username: 'carl' })
    f.requestFrom('bob', 'me') // déjà là avant le démarrage : pas de notification
    f.setSession({ id: 'me', email: 'a@b.co' })
    const { s, requests } = service(f.backend)
    await s.start()
    expect(s.status().incomingRequests).toBe(1)
    expect(requests).toEqual([])
    f.requestFrom('carl', 'me')
    await vi.advanceTimersByTimeAsync(SYNC_EVERY_MS)
    expect(requests).toEqual(['carl'])
    expect(s.status().incomingRequests).toBe(2)
    expect(await s.respond('bob', true)).toEqual({ ok: true })
    expect(await s.respond('carl', false)).toEqual({ ok: true })
    expect(s.status().incomingRequests).toBe(0)
    s.stop()
  })

  const ROOM: RoomLayout = { wall: 'wall-teal', floor: 'floor-oak', items: [] }

  it('pièce : envoyée seulement si elle est ouverte, mise à jour, puis effacée du serveur', async () => {
    const f = fakeBackend()
    const { s, mine } = service(f.backend)
    await s.signUp('a@b.co', 'password1', 'alice')
    expect(f.rooms.size).toBe(0)
    expect(s.status().roomOpen).toBe(false)
    mine.room = ROOM
    expect(await s.syncRoom()).toEqual({ ok: true })
    expect(f.rooms.get('id-1')).toEqual(ROOM)
    const board = await s.leaderboard()
    expect('entries' in board && board.entries[0]!.hasRoom).toBe(true)
    expect(await s.visit('id-1')).toEqual({ layout: ROOM })
    mine.room = null
    await s.syncRoom()
    expect(f.rooms.size).toBe(0)
    expect(await s.visit('id-1')).toEqual({ error: 'This room is closed.' })
    s.stop()
  })

  it('attentions : chacune annoncée une seule fois, même après un redémarrage', async () => {
    vi.useFakeTimers()
    const f = fakeBackend()
    f.accounts.set('a@b.co', { id: 'me', password: 'password1', username: 'alice' })
    f.setSession({ id: 'me', email: 'a@b.co' })
    f.treats.push({ id: 7, username: 'bob', kind: 'coffee', at: 0 })
    const { s, mine } = service(f.backend)
    await s.start()
    expect(mine.announced).toEqual([[7]]) // reçue pendant que l'app était fermée
    await vi.advanceTimersByTimeAsync(TREATS_EVERY_MS)
    f.treats.push({ id: 9, username: 'bob', kind: 'star', at: 0 })
    await vi.advanceTimersByTimeAsync(TREATS_EVERY_MS)
    expect(mine.announced).toEqual([[7], [9]])
    expect(mine.seen).toBe(9)
    s.stop()
  })

  it('serveur sans les tables des pièces : le classement marche, le reste dit quoi faire', async () => {
    const f = fakeBackend()
    f.setOldSchema(true)
    const { s, mine } = service(f.backend)
    await s.signUp('a@b.co', 'password1', 'alice')
    expect(s.status()).toMatchObject({ roomsAvailable: false, error: null })
    expect('entries' in (await s.leaderboard())).toBe(true)
    mine.room = ROOM
    expect(await s.syncRoom()).toEqual({ ok: false, error: expect.stringMatching(/003-rooms\.sql/) })
    expect(await s.sendTreat('bob', 'star')).toMatchObject({ ok: false })
    f.setOldSchema(false)
    expect(await s.syncRoom()).toEqual({ ok: true })
    expect(s.status().roomsAvailable).toBe(true)
    s.stop()
  })

  it('profils : envoyés seulement quand ils changent, et revérifiés à la lecture', async () => {
    vi.useFakeTimers()
    const f = fakeBackend()
    const { s, card, boards } = service(f.backend)
    await s.signUp('a@b.co', 'password1', 'alice')
    expect(f.cards.get('id-1')).toMatchObject({ petName: 'Pixel' })
    expect(f.cardPushes()).toBe(1)
    await vi.advanceTimersByTimeAsync(SYNC_EVERY_MS)
    expect(f.cardPushes()).toBe(1)
    card.v = { ...card.v, vibe: 'shipping' }
    await vi.advanceTimersByTimeAsync(SYNC_EVERY_MS)
    expect(f.cardPushes()).toBe(2)
    // Un autre client peut avoir écrit n'importe quoi.
    f.accounts.set('c@d.co', { id: 'id-2', password: 'password1', username: 'bob' })
    f.cards.set('id-2', { petName: '<i>Bob', vibe: 'evil', best: 'x' })
    const board = await s.leaderboard()
    if ('error' in board) throw new Error(board.error)
    expect(board.entries.find((e) => e.username === 'bob')!.card).toMatchObject({ petName: 'iBob', vibe: null, best: 0 })
    expect(board.entries.find((e) => e.isMe)!.card).toMatchObject({ petName: 'Pixel', vibe: 'shipping' })
    expect(boards.at(-1)).toEqual(board)
    s.stop()
  })

  it('serveur sans la table des profils : classement et pièces marchent', async () => {
    const f = fakeBackend()
    f.setNoCards(true)
    const { s } = service(f.backend)
    expect(await s.signUp('a@b.co', 'password1', 'alice')).toEqual({ ok: true })
    const board = await s.leaderboard()
    if ('error' in board) throw new Error(board.error)
    expect(board.entries[0]).toMatchObject({ username: 'alice', card: null })
    expect(s.status()).toMatchObject({ cardsAvailable: false, roomsAvailable: true, error: null })
    s.stop()
  })

  it('friendlyError', () => {
    expect(friendlyError(new Error('Email rate limit exceeded'))).toMatch(/Too many attempts/)
    expect(friendlyError({ message: 'Email not confirmed' })).toMatch(/Confirm your email/)
  })
})
