// Adaptateur Supabase pour le classement entre amis (voir supabase/schema.sql et
// integrations/friends-service.ts). Mince exprès : toute la logique est dans FriendsService.
import { type SupportedStorage, createClient } from '@supabase/supabase-js'
import { isTreat } from '@shared/friends'
import type { FriendsBackend } from '../integrations/friends-service'
import type { TravelBackend, VisitRow } from '../integrations/travel-service'
import { parseCard } from '../game/profile'
import { parseLaunch } from '@shared/travel'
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

interface RawVisit {
  trip: number
  owner: string
  host: string
  username: string
  state: string
  age: number
}

const usernameOf = (p: RawRow['profiles']): string => (Array.isArray(p) ? p[0]?.username : p?.username) ?? '?'

export function supabaseBackend(url: string, key: string, storage: SupportedStorage): FriendsBackend & TravelBackend {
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

  let channels = 0
  return {
    async setDesk(userId, open) {
      const { error } = open
        ? await sb.from('desks').upsert({ user_id: userId }, { ignoreDuplicates: true })
        : await sb.from('desks').delete().eq('user_id', userId)
      if (error) throw error
    },
    async desks(userId) {
      const { data, error } = await sb.from('desks').select('user_id, profiles(username)').limit(500)
      if (error) throw error
      return (data as unknown as Array<{ user_id: string; profiles: RawRow['profiles'] }>)
        .filter((d) => d.user_id !== userId)
        .map((d) => ({ userId: d.user_id, username: usernameOf(d.profiles) }))
    },
    async throwPet(hostId, l) {
      const { data, error } = await sb.rpc('throw_pet', {
        friend_id: hostId,
        exit_side: l.side,
        exit_speed: l.speed,
        exit_lift: l.lift,
        exit_height: l.height
      })
      if (error) throw error
      return Number(data)
    },
    async land(ownerId, trip) {
      const { data, error } = await sb.rpc('land_visit', { owner_id: ownerId, trip_id: trip })
      if (error) throw error
      return data === true
    },
    async returnPet(ownerId, trip, l) {
      const { error } = await sb.rpc('return_pet', {
        owner_id: ownerId,
        trip_id: trip,
        exit_side: l.side,
        exit_speed: l.speed,
        exit_lift: l.lift,
        exit_height: l.height
      })
      if (error) throw error
    },
    async recall(trip) {
      const { error } = await sb.rpc('recall_pet', { trip_id: trip })
      if (error) throw error
    },
    async visits() {
      const { data, error } = await sb.rpc('list_visits')
      if (error) throw error
      return (data as RawVisit[]).flatMap((v): VisitRow[] => {
        const launch = parseLaunch(v)
        if (!launch || (v.state !== 'flying' && v.state !== 'landed' && v.state !== 'returning')) return []
        return [{ trip: Number(v.trip), owner: v.owner, host: v.host, username: v.username, state: v.state, launch, age: Number(v.age) || 0 }]
      })
    },
    async look(ownerId) {
      const [stats, card] = await Promise.all([
        sb.from('stats').select('stage, cosmetics').eq('user_id', ownerId).maybeSingle(),
        sb.from('cards').select('card').eq('user_id', ownerId).maybeSingle() // absent sans la migration 004
      ])
      if (stats.error) throw stats.error
      const row = stats.data as { stage: number; cosmetics: unknown } | null
      const profile = parseCard((card.data as { card: unknown } | null)?.card)
      return {
        petName: profile?.petName ?? '',
        stage: Math.min(4, Math.max(1, Math.round(Number(row?.stage)) || 1)),
        cosmetics: Array.isArray(row?.cosmetics) ? row.cosmetics.filter((c): c is string => typeof c === 'string') : [],
        aura: profile?.aura ?? null,
        trail: profile?.trail ?? null
      }
    },
    watch(userId, onChange) {
      // Nom unique : un canal refermé met un instant à disparaître, et on ne peut pas le réutiliser.
      const channel = sb.channel(`visits-${++channels}`)
      for (const column of ['owner', 'host'])
        channel.on('postgres_changes', { event: '*', schema: 'public', table: 'visits', filter: `${column}=eq.${userId}` }, onChange)
      // 'system' : le serveur confirme qu'il écoute la table, un instant après la connexion. À chaque
      // (re)connexion, on relit : un message a pu se perdre pendant la coupure.
      channel.on('system', {}, onChange)
      // D'abord le jeton du joueur : sans lui, le canal s'ouvrirait en anonyme, et les règles
      // d'accès de la table lui cacheraient tous les changements.
      let closed = false
      void sb.realtime
        .setAuth()
        .catch(() => {})
        .then(() => closed || channel.subscribe((status) => status === 'SUBSCRIBED' && onChange()))
      return () => {
        closed = true
        void sb.removeChannel(channel)
      }
    },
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
