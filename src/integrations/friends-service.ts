// Compte et synchronisation du classement entre amis. Aucun module Electron ici : le serveur
// (Supabase) est injecté derrière l'interface FriendsBackend, ce qui rend le tout testable.
//
// Rythme : envoi des totaux à la connexion, puis toutes les 15 min SI ils ont changé, et juste
// avant d'afficher le classement. Les demandes d'ami reçues sont vérifiées au même rythme
// (notification si une nouvelle arrive). Pas de compte = rien n'est jamais envoyé.
//
// Pièces : l'aménagement n'est envoyé que si le joueur a ouvert sa pièce (deps.room() non null) ;
// la refermer l'efface du serveur. Les attentions reçues sont relevées toutes les 3 min.
import type { FriendEntry, FriendsResult, FriendsStatus, Leaderboard, ReceivedTreat, TreatKind } from '@shared/friends'
import type { RoomLayout } from '@shared/room'
import {
  type StatsPayload,
  type StatsRow,
  emailError,
  passwordError,
  rankLeaderboard,
  samePayload,
  usernameError
} from '../game/friends'

export interface FriendsBackend {
  /** Session enregistrée (restaurée au démarrage), ou null. */
  currentUser(): Promise<{ id: string; email: string | null } | null>
  /** `session: false` si le serveur exige de confirmer l'email avant de se connecter. */
  signUp(email: string, password: string, username: string): Promise<{ session: boolean }>
  signIn(email: string, password: string): Promise<void>
  signOut(): Promise<void>
  usernameAvailable(name: string): Promise<boolean>
  username(userId: string): Promise<string | null>
  push(userId: string, payload: StatsPayload): Promise<void>
  /** Classement : ses propres stats et celles de ses amis acceptés (filtré par le serveur). */
  rows(): Promise<StatsRow[]>
  deleteAccount(): Promise<void>
  friends(): Promise<FriendEntry[]>
  /** 'accepted' si l'autre nous avait déjà envoyé une demande. Lève une erreur lisible sinon. */
  sendRequest(username: string): Promise<'sent' | 'accepted'>
  respond(requesterId: string, accept: boolean): Promise<void>
  removeFriend(userId: string): Promise<void>
  /** Ouvre ma pièce (ou la met à jour) ; null : la referme et l'efface du serveur. */
  pushRoom(userId: string, layout: RoomLayout | null): Promise<void>
  /** Joueurs visibles dont la pièce est ouverte. */
  openRooms(): Promise<string[]>
  /** Aménagement BRUT (à valider avant de s'en servir) ; null : pièce fermée. */
  room(userId: string): Promise<unknown>
  sendTreat(userId: string, kind: TreatKind): Promise<void>
  treats(): Promise<ReceivedTreat[]>
}

export interface FriendsDeps {
  /** null : app construite sans serveur (fonction indisponible). */
  backend: FriendsBackend | null
  payload(): StatsPayload
  onStatus(status: FriendsStatus): void
  /** Nouvelle demande d'ami reçue (pour une notification). */
  onFriendRequest?(username: string): void
  /** Ma pièce si elle est ouverte aux amis, sinon null. */
  room?(): RoomLayout | null
  /** Dernière attention déjà annoncée (gardée d'un lancement à l'autre). */
  lastTreat?: { get(): number; set(id: number): void }
  onTreats?(treats: ReceivedTreat[]): void
  now?(): number
}

export const SYNC_EVERY_MS = 15 * 60_000
export const TREATS_EVERY_MS = 3 * 60_000

/** Le serveur n'a pas (encore) cette table ou cette fonction : schéma installé avant les pièces. */
const isMissing = (err: unknown): boolean => {
  const e = (typeof err === 'object' && err ? err : {}) as { code?: unknown; message?: unknown }
  return ['PGRST202', 'PGRST205', '42P01', '42883'].includes(String(e.code)) || /schema cache/i.test(String(e.message))
}

/** Message lisible à partir d'une erreur réseau ou serveur. */
export function friendlyError(err: unknown): string {
  const msg = err instanceof Error ? err.message : typeof err === 'object' && err && 'message' in err ? String(err.message) : String(err)
  if (/fetch failed|network|ENOTFOUND|ECONNREFUSED|ETIMEDOUT|EAI_AGAIN/i.test(msg)) {
    return "Can't reach the server. Check your internet connection."
  }
  if (/invalid login credentials/i.test(msg)) return 'Wrong email or password.'
  if (/already registered|already been registered/i.test(msg)) return 'An account already exists with this email. Log in instead.'
  if (/email not confirmed/i.test(msg)) return 'Confirm your email first (check your inbox), then log in.'
  if (isMissing(err)) return "The friends server doesn't support rooms yet. Its owner needs to run supabase/migrations/003-rooms.sql."
  if (/rate limit/i.test(msg)) return 'Too many attempts. Wait a few minutes and try again.'
  return msg || 'Something went wrong.'
}

export class FriendsService {
  private user: { id: string; email: string | null } | null = null
  private username: string | null = null
  private lastPayload: StatsPayload | null = null
  private lastSyncAt: number | null = null
  private error: string | null = null
  private timer: ReturnType<typeof setInterval> | null = null
  private treatTimer: ReturnType<typeof setInterval> | null = null
  /** Dernière pièce envoyée (JSON) ; undefined : on ne sait pas ce qu'a le serveur. */
  private lastRoom: string | null | undefined
  private roomsAvailable = true
  private syncing: Promise<void> | null = null
  private incoming = new Set<string>()
  /** Pas de notification pour les demandes déjà là au démarrage / à la connexion. */
  private incomingKnown = false

  constructor(private readonly deps: FriendsDeps) {}

  status(): FriendsStatus {
    return {
      configured: this.deps.backend !== null,
      signedIn: this.user !== null,
      username: this.username,
      email: this.user?.email ?? null,
      lastSyncAt: this.lastSyncAt,
      error: this.error,
      incomingRequests: this.incoming.size,
      roomOpen: this.deps.room ? this.deps.room() !== null : false,
      roomsAvailable: this.roomsAvailable
    }
  }

  /** Restaure la session enregistrée et lance la synchro périodique. */
  async start(): Promise<void> {
    const backend = this.deps.backend
    if (!backend) return
    try {
      this.user = await backend.currentUser()
      if (this.user) await this.afterSignIn()
    } catch (err) {
      this.fail(err)
    }
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer)
    if (this.treatTimer) clearInterval(this.treatTimer)
    this.timer = this.treatTimer = null
  }

  async signUp(email: string, password: string, username: string): Promise<FriendsResult> {
    const backend = this.deps.backend
    if (!backend) return { ok: false, error: 'Friends are not available in this build.' }
    email = email.trim()
    username = username.trim()
    const invalid = usernameError(username) ?? emailError(email) ?? passwordError(password)
    if (invalid) return { ok: false, error: invalid }
    try {
      if (!(await backend.usernameAvailable(username))) return { ok: false, error: 'This username is taken.' }
      const { session } = await backend.signUp(email, password, username)
      if (!session) return { ok: true, needsConfirmation: true }
      this.user = await backend.currentUser()
      await this.afterSignIn()
      return { ok: true }
    } catch (err) {
      return { ok: false, error: friendlyError(err) }
    }
  }

  async signIn(email: string, password: string): Promise<FriendsResult> {
    const backend = this.deps.backend
    if (!backend) return { ok: false, error: 'Friends are not available in this build.' }
    email = email.trim()
    const invalid = emailError(email) ?? (password ? null : 'Enter your password.')
    if (invalid) return { ok: false, error: invalid }
    try {
      await backend.signIn(email, password)
      this.user = await backend.currentUser()
      await this.afterSignIn()
      return { ok: true }
    } catch (err) {
      return { ok: false, error: friendlyError(err) }
    }
  }

  async signOut(): Promise<void> {
    try {
      await this.deps.backend?.signOut()
    } finally {
      this.forget()
    }
  }

  async deleteAccount(): Promise<FriendsResult> {
    const backend = this.deps.backend
    if (!backend || !this.user) return { ok: false, error: 'Not signed in.' }
    try {
      await backend.deleteAccount()
      this.forget()
      return { ok: true }
    } catch (err) {
      return { ok: false, error: friendlyError(err) }
    }
  }

  /** Ma liste d'amis et de demandes (rafraîchit aussi le compteur de demandes reçues). */
  async friendList(): Promise<FriendEntry[] | { error: string }> {
    const backend = this.deps.backend
    if (!backend || !this.user) return { error: 'Not signed in.' }
    try {
      const list = await backend.friends()
      this.updateIncoming(list)
      return list
    } catch (err) {
      return { error: friendlyError(err) }
    }
  }

  async addFriend(username: string): Promise<FriendsResult> {
    const backend = this.deps.backend
    if (!backend || !this.user) return { ok: false, error: 'Not signed in.' }
    username = username.trim()
    if (!username) return { ok: false, error: "Enter your friend's username." }
    try {
      const result = await backend.sendRequest(username)
      return {
        ok: true,
        message:
          result === 'accepted'
            ? `${username} had already asked you: you're now friends!`
            : `Request sent to ${username}. They'll show up once they accept.`
      }
    } catch (err) {
      return { ok: false, error: friendlyError(err) }
    }
  }

  async respond(requesterId: string, accept: boolean): Promise<FriendsResult> {
    return this.friendAction(() => this.deps.backend!.respond(requesterId, accept))
  }

  /** Retirer un ami ou annuler une demande envoyée. */
  async removeFriend(userId: string): Promise<FriendsResult> {
    return this.friendAction(() => this.deps.backend!.removeFriend(userId))
  }

  private async friendAction(action: () => Promise<void>): Promise<FriendsResult> {
    if (!this.deps.backend || !this.user) return { ok: false, error: 'Not signed in.' }
    try {
      await action()
      await this.friendList() // met à jour le compteur de demandes
      return { ok: true }
    } catch (err) {
      return { ok: false, error: friendlyError(err) }
    }
  }

  /** Demandes reçues : met à jour le compteur et signale les nouvelles. */
  private updateIncoming(list: readonly FriendEntry[]): void {
    const pending = list.filter((f) => f.status === 'pending' && !f.outgoing)
    const before = this.incoming
    this.incoming = new Set(pending.map((f) => f.userId))
    if (this.incomingKnown) {
      for (const f of pending) if (!before.has(f.userId)) this.deps.onFriendRequest?.(f.username)
    }
    this.incomingKnown = true
    if (before.size !== this.incoming.size || [...this.incoming].some((id) => !before.has(id))) this.emit()
  }

  /** Classement de la semaine (après avoir envoyé ses propres totaux à jour). */
  async leaderboard(): Promise<Leaderboard | { error: string }> {
    const backend = this.deps.backend
    if (!backend || !this.user) return { error: 'Not signed in.' }
    await this.sync()
    try {
      const [rows, rooms] = await Promise.all([backend.rows(), this.rooms(() => backend.openRooms(), [])])
      return rankLeaderboard(rows, this.deps.payload().week_key, this.user?.id ?? null, rooms)
    } catch (err) {
      return { error: friendlyError(err) }
    }
  }

  /**
   * Appel qui a besoin des tables "pièces" : si le serveur ne les a pas, ou en cas d'erreur, on
   * renvoie `fallback` (le classement, lui, doit continuer de marcher).
   */
  private async rooms<T>(call: () => Promise<T>, fallback: T): Promise<T> {
    try {
      const result = await call()
      this.setRoomsAvailable(true)
      return result
    } catch (err) {
      if (isMissing(err)) this.setRoomsAvailable(false)
      return fallback
    }
  }

  private setRoomsAvailable(v: boolean): void {
    if (v === this.roomsAvailable) return
    this.roomsAvailable = v
    this.emit()
  }

  /** Envoie ma pièce si elle a changé (ou l'efface si je viens de la refermer). */
  async syncRoom(): Promise<FriendsResult> {
    const backend = this.deps.backend
    if (!backend || !this.user) return { ok: false, error: 'Not signed in.' }
    const room = this.deps.room?.() ?? null
    const json = room && JSON.stringify(room)
    if (json === this.lastRoom) return { ok: true }
    try {
      await backend.pushRoom(this.user.id, room)
      this.lastRoom = json
      this.setRoomsAvailable(true)
      return { ok: true }
    } catch (err) {
      if (isMissing(err)) this.setRoomsAvailable(false)
      return { ok: false, error: friendlyError(err) }
    }
  }

  async visit(userId: string): Promise<{ layout: unknown } | { error: string }> {
    const backend = this.deps.backend
    if (!backend || !this.user) return { error: 'Not signed in.' }
    try {
      const layout = await backend.room(userId)
      return layout === null ? { error: 'This room is closed.' } : { layout }
    } catch (err) {
      return { error: friendlyError(err) }
    }
  }

  async sendTreat(userId: string, kind: TreatKind): Promise<FriendsResult> {
    if (!this.deps.backend || !this.user) return { ok: false, error: 'Not signed in.' }
    try {
      await this.deps.backend.sendTreat(userId, kind)
      return { ok: true }
    } catch (err) {
      return { ok: false, error: friendlyError(err) }
    }
  }

  /** Attentions reçues ; annonce celles qui ne l'ont pas encore été. */
  async treats(): Promise<ReceivedTreat[]> {
    const backend = this.deps.backend
    const user = this.user
    if (!backend || !user) return []
    const list = await this.rooms(() => backend.treats(), [])
    if (this.user !== user) return [] // déconnecté entre-temps
    const seen = this.deps.lastTreat?.get() ?? 0
    const fresh = list.filter((t) => t.id > seen)
    if (fresh.length > 0) {
      this.deps.lastTreat?.set(Math.max(...fresh.map((t) => t.id)))
      this.deps.onTreats?.(fresh)
    }
    return list
  }

  /** Envoie les totaux s'ils ont changé depuis le dernier envoi réussi. */
  sync(): Promise<void> {
    // Un seul envoi à la fois (minuterie + ouverture du classement en même temps).
    this.syncing ??= this.doSync().finally(() => (this.syncing = null))
    return this.syncing
  }

  private async doSync(): Promise<void> {
    const backend = this.deps.backend
    const user = this.user
    if (!backend || !user) return
    const payload = this.deps.payload()
    if (samePayload(this.lastPayload, payload)) return
    try {
      await backend.push(user.id, payload)
      this.lastPayload = payload
      this.lastSyncAt = (this.deps.now ?? Date.now)()
      this.setError(null)
    } catch (err) {
      this.fail(err)
    }
  }

  /** Toutes les 15 min : totaux (s'ils ont changé) et demandes d'ami reçues. */
  private async tick(): Promise<void> {
    await this.sync()
    await this.syncRoom()
    await this.friendList()
  }

  private async afterSignIn(): Promise<void> {
    const backend = this.deps.backend!
    if (!this.user) return
    this.username = await backend.username(this.user.id)
    this.error = null
    this.lastPayload = null
    this.lastRoom = undefined
    await this.sync()
    this.stop()
    await this.friendList()
    await this.syncRoom()
    await this.treats()
    if (!this.user) return
    this.timer = setInterval(() => void this.tick(), SYNC_EVERY_MS)
    // Serveur sans les pièces : inutile d'insister toutes les 3 min (tick() réessaiera).
    this.treatTimer = setInterval(() => this.roomsAvailable && void this.treats(), TREATS_EVERY_MS)
    this.emit()
  }

  private forget(): void {
    this.stop()
    this.user = null
    this.username = null
    this.lastPayload = null
    this.lastSyncAt = null
    this.error = null
    this.incoming = new Set()
    this.incomingKnown = false
    this.lastRoom = undefined
    this.roomsAvailable = true
    this.emit()
  }

  private fail(err: unknown): void {
    this.setError(friendlyError(err))
  }

  private setError(error: string | null): void {
    const changed = error !== this.error
    this.error = error
    if (changed || error === null) this.emit()
  }

  private emit(): void {
    this.deps.onStatus(this.status())
  }
}
