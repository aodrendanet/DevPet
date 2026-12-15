// Adaptateur Supabase pour le classement entre amis (voir supabase/schema.sql et
// integrations/friends-service.ts). Mince exprès : toute la logique est dans FriendsService.
import { type SupportedStorage, createClient } from '@supabase/supabase-js'
import { isTreat } from '@shared/friends'
import type { FriendsBackend } from '../integrations/friends-service'
import type { StatsRow } from '../game/friends'

const COLUMNS = 'user_id, week_key, week_seconds, week_commits, streak, level, stage, cosmetics, updated_at, profiles(username)'

type RawRow = Omit<StatsRow, 'username'> & { profiles: { username: string } | { username: string }[] | null }

interface RawFriend {
  user_id: string
  username: string
  status: string
  outgoing: boolean
  since: string
}

const usernameOf = (p: RawRow['profiles']): string => (Array.isArray(p) ? p[0]?.username : p?.username) ?? '?'

export function supabaseBackend(url: string, key: string, storage: SupportedStorage): FriendsBackend {
  const sb = createClient(url, key, {
    auth: {
      storage,
      persistSession: true,
      // Pas de minuterie de rafraîchissement en tâche de fond (CPU nul au repos) : le jeton est
      // rafraîchi à la demande, juste avant chaque requête qui en a besoin.
      autoRefreshToken: false,
      detectSessionInUrl: false
    }
  })

  return {
    async currentUser() {
      const { data, error } = await sb.auth.getSession()
      if (error) throw error
      const user = data.session?.user
      return user ? { id: user.id, email: user.email ?? null } : null
    },
    async signUp(email, password, username) {
      const { data, error } = await sb.auth.signUp({ email, password, options: { data: { username } } })
      if (error) throw error
      return { session: data.session !== null }
    },
    async signIn(email, password) {
      const { error } = await sb.auth.signInWithPassword({ email, password })
      if (error) throw error
    },
    async signOut() {
      // "local" : oublie la session sur ce PC sans dépendre du réseau.
      await sb.auth.signOut({ scope: 'local' })
    },
    async usernameAvailable(name) {
      const { data, error } = await sb.rpc('username_available', { name })
      if (error) throw error
      return data === true
    },
    async username(userId) {
      const { data, error } = await sb.from('profiles').select('username').eq('id', userId).maybeSingle()
      if (error) throw error
      return (data as { username: string } | null)?.username ?? null
    },
    async push(userId, payload) {
      const { error } = await sb.from('stats').upsert({ user_id: userId, ...payload })
      if (error) throw error
    },
    async rows() {
      const { data, error } = await sb.from('stats').select(COLUMNS).limit(500)
      if (error) throw error
      return (data as unknown as RawRow[]).map(({ profiles, ...r }) => ({ ...r, username: usernameOf(profiles) }))
    },
    async deleteAccount() {
      const { error } = await sb.rpc('delete_my_account')
      if (error) throw error
      await sb.auth.signOut({ scope: 'local' })
    },
    async friends() {
      const { data, error } = await sb.rpc('list_friends')
      if (error) throw error
      return (data as RawFriend[]).map((f) => ({
        userId: f.user_id,
        username: f.username,
        status: f.status === 'accepted' ? 'accepted' : 'pending',
        outgoing: f.outgoing,
        since: Date.parse(f.since) || 0
      }))
    },
    async sendRequest(username) {
      const { data, error } = await sb.rpc('send_friend_request', { friend_username: username })
      if (error) throw error
      return data === 'accepted' ? 'accepted' : 'sent'
    },
    async respond(requesterId, accept) {
      const { error } = await sb.rpc('respond_friend_request', { requester_id: requesterId, accept })
      if (error) throw error
    },
    async removeFriend(userId) {
      const { error } = await sb.rpc('remove_friend', { friend_id: userId })
      if (error) throw error
    },
    async pushRoom(userId, layout) {
      const { error } = layout
        ? await sb.from('rooms').upsert({ user_id: userId, layout })
        : await sb.from('rooms').delete().eq('user_id', userId)
      if (error) throw error
    },
    async openRooms() {
      const { data, error } = await sb.from('rooms').select('user_id').limit(500)
      if (error) throw error
      return (data as Array<{ user_id: string }>).map((r) => r.user_id)
    },
    async room(userId) {
      const { data, error } = await sb.from('rooms').select('layout').eq('user_id', userId).maybeSingle()
      if (error) throw error
      return (data as { layout: unknown } | null)?.layout ?? null
    },
    async sendTreat(userId, kind) {
      const { error } = await sb.rpc('send_treat', { friend_id: userId, treat_kind: kind })
      if (error) throw error
    },
    async pushCard(userId, card) {
      const { error } = await sb.from('cards').upsert({ user_id: userId, card })
      if (error) throw error
    },
    async cards() {
      const { data, error } = await sb.from('cards').select('user_id, card').limit(500)
      if (error) throw error
      return data as Array<{ user_id: string; card: unknown }>
    },
    async treats() {
      const { data, error } = await sb.rpc('list_treats')
      if (error) throw error
      return (data as Array<{ id: number; username: string; kind: string; at: string }>).flatMap((t) =>
        isTreat(t.kind) ? [{ id: Number(t.id), username: t.username, kind: t.kind, at: Date.parse(t.at) || 0 }] : []
      )
    }
  }
}
