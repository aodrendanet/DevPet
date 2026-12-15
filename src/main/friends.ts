// Classement entre amis côté main : serveur Supabase (adresse fixée au build, voir .env.example),
// session enregistrée chiffrée, handlers IPC.
import { ipcMain, safeStorage } from 'electron'
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { SupportedStorage } from '@supabase/supabase-js'
import { type FriendCard, type FriendsStatus, type Leaderboard, type ReceivedTreat, isTreat } from '@shared/friends'
import type { RoomLayout } from '@shared/room'
import { APP_IPC } from '@shared/ipc'
import type { StatsPayload } from '../game/friends'
import { visitedLayout } from '../game/furniture'
import { FriendsService } from '../integrations/friends-service'
import { supabaseBackend } from './supabase-backend'

// Remplis au build depuis .env (MAIN_VITE_… : seulement visibles du process main).
const SUPABASE_URL = (import.meta.env.MAIN_VITE_SUPABASE_URL ?? '').trim()
const SUPABASE_KEY = (import.meta.env.MAIN_VITE_SUPABASE_KEY ?? '').trim()

/**
 * Stockage de la session (jetons de connexion) dans userData, CHIFFRÉ avec la clé du compte
 * Windows (DPAPI via safeStorage) : un autre compte ou un autre PC ne peut pas la réutiliser.
 */
function sessionStorage(file: string): SupportedStorage {
  const encrypt = safeStorage.isEncryptionAvailable()
  let items: Record<string, string> = {}
  try {
    if (existsSync(file)) {
      const raw = readFileSync(file)
      items = JSON.parse(encrypt ? safeStorage.decryptString(raw) : raw.toString('utf8')) as Record<string, string>
    }
  } catch {
    items = {} // fichier illisible (autre compte Windows…) : on se reconnectera
  }
  const save = (): void => {
    if (Object.keys(items).length === 0) {
      rmSync(file, { force: true })
      return
    }
    const json = JSON.stringify(items)
    writeFileSync(file, encrypt ? safeStorage.encryptString(json) : json)
  }
  return {
    getItem: (key) => items[key] ?? null,
    setItem: (key, value) => {
      items[key] = value
      save()
    },
    removeItem: (key) => {
      delete items[key]
      save()
    }
  }
}

export type Backend = ReturnType<typeof supabaseBackend>

/** Le serveur, partagé par le classement et les voyages ; null si l'app a été construite sans. */
export const createBackend = (userData: string): Backend | null =>
  SUPABASE_URL && SUPABASE_KEY
    ? supabaseBackend(SUPABASE_URL, SUPABASE_KEY, sessionStorage(join(userData, 'friends-session.bin')))
    : null

export function setupFriends(opts: {
  backend: Backend | null
  /** Juste avant une déconnexion voulue (la session marche encore). */
  beforeSignOut(): Promise<void>
  payload(): StatsPayload
  broadcast(status: FriendsStatus): void
  /** Nouvelle demande d'ami reçue. */
  notifyRequest(username: string): void
  /** Ma pièce si je l'ai ouverte aux amis, sinon null. */
  room(): RoomLayout | null
  setRoomOpen(open: boolean): void
  lastTreat: { get(): number; set(id: number): void }
  onTreats(treats: ReceivedTreat[]): void
  card(): FriendCard
  onBoard(board: Leaderboard): void
}): FriendsService {
  const service = new FriendsService({
    backend: opts.backend,
    payload: opts.payload,
    onStatus: opts.broadcast,
    onFriendRequest: opts.notifyRequest,
    room: opts.room,
    lastTreat: opts.lastTreat,
    onTreats: opts.onTreats,
    card: opts.card,
    onBoard: opts.onBoard
  })

  const str = (v: unknown): string => (typeof v === 'string' ? v : '')
  ipcMain.handle(APP_IPC.getFriends, () => service.status())
  ipcMain.handle(APP_IPC.friendsSignUp, (_e, email: unknown, password: unknown, username: unknown) =>
    service.signUp(str(email), str(password), str(username))
  )
  ipcMain.handle(APP_IPC.friendsSignIn, (_e, email: unknown, password: unknown) =>
    service.signIn(str(email), str(password))
  )
  ipcMain.handle(APP_IPC.friendsSignOut, async () => {
    await opts.beforeSignOut()
    await service.signOut()
    return service.status()
  })
  ipcMain.handle(APP_IPC.friendsDelete, () => service.deleteAccount())
  ipcMain.handle(APP_IPC.getLeaderboard, () => service.leaderboard())
  ipcMain.handle(APP_IPC.getFriendList, () => service.friendList())
  ipcMain.handle(APP_IPC.addFriend, (_e, username: unknown) => service.addFriend(str(username)))
  ipcMain.handle(APP_IPC.respondFriend, (_e, id: unknown, accept: unknown) => service.respond(str(id), accept === true))
  ipcMain.handle(APP_IPC.removeFriend, (_e, id: unknown) => service.removeFriend(str(id)))
  ipcMain.handle(APP_IPC.setRoomOpen, async (_e, open: unknown) => {
    opts.setRoomOpen(open === true)
    const result = await service.syncRoom()
    // Ouverture refusée par le serveur : on ne laisse pas croire que la pièce est visible.
    if (!result.ok && open === true) opts.setRoomOpen(false)
    opts.broadcast(service.status())
    return result
  })
  ipcMain.handle(APP_IPC.visitRoom, async (_e, id: unknown) => {
    const result = await service.visit(str(id))
    // Le plan vient d'un autre joueur : il est validé comme n'importe quelle donnée extérieure.
    return 'error' in result ? result : { layout: visitedLayout(result.layout) }
  })
  ipcMain.handle(APP_IPC.sendTreat, (_e, id: unknown, kind: unknown) =>
    isTreat(kind) ? service.sendTreat(str(id), kind) : { ok: false, error: 'Unknown treat.' }
  )
  ipcMain.handle(APP_IPC.getTreats, () => service.treats())

  void service.start()
  return service
}
