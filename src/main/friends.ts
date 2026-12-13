// Classement entre amis côté main : serveur Supabase (adresse fixée au build, voir .env.example),
// session enregistrée chiffrée, handlers IPC.
import { ipcMain, safeStorage } from 'electron'
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { SupportedStorage } from '@supabase/supabase-js'
import type { FriendsStatus } from '@shared/friends'
import { APP_IPC } from '@shared/ipc'
import type { StatsPayload } from '../game/friends'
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

export function setupFriends(opts: {
  userData: string
  payload(): StatsPayload
  broadcast(status: FriendsStatus): void
  /** Nouvelle demande d'ami reçue. */
  notifyRequest(username: string): void
}): FriendsService {
  const backend =
    SUPABASE_URL && SUPABASE_KEY
      ? supabaseBackend(SUPABASE_URL, SUPABASE_KEY, sessionStorage(join(opts.userData, 'friends-session.bin')))
      : null
  const service = new FriendsService({
    backend,
    payload: opts.payload,
    onStatus: opts.broadcast,
    onFriendRequest: opts.notifyRequest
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
    await service.signOut()
    return service.status()
  })
  ipcMain.handle(APP_IPC.friendsDelete, () => service.deleteAccount())
  ipcMain.handle(APP_IPC.getLeaderboard, () => service.leaderboard())
  ipcMain.handle(APP_IPC.getFriendList, () => service.friendList())
  ipcMain.handle(APP_IPC.addFriend, (_e, username: unknown) => service.addFriend(str(username)))
  ipcMain.handle(APP_IPC.respondFriend, (_e, id: unknown, accept: unknown) => service.respond(str(id), accept === true))
  ipcMain.handle(APP_IPC.removeFriend, (_e, id: unknown) => service.removeFriend(str(id)))

  void service.start()
  return service
}
