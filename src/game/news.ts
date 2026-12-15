// Fil d'actualité entre amis : déduit en comparant deux classements successifs, sur ce PC. Rien de
// plus n'est demandé au serveur ni envoyé. Module PUR.
import type { FriendCard, Leaderboard, LeaderboardEntry, NewsItem } from '@shared/friends'
import { ACHIEVEMENTS } from './achievements'

export const MAX_NEWS = 40

/** Ce qu'on retient d'un classement pour le comparer au suivant. */
export interface Snapshot {
  weekKey: string
  /** Joueur connecté : en changeant de compte, on repart de zéro. */
  me: string
  players: Record<string, { seconds: number; level: number; stage: number; streak: number; best: number; achievements: string[] | null }>
}
export interface NewsState {
  snapshot: Snapshot | null
  items: NewsItem[]
}
export const newNews = (): NewsState => ({ snapshot: null, items: [] })

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const KINDS: ReadonlySet<string> = new Set<NewsItem['kind']>(['level', 'evolved', 'streak', 'achievement', 'record', 'passed-me', 'i-passed'])

export function normalizeNews(raw: unknown): NewsState {
  if (!isRecord(raw)) return newNews()
  const items = Array.isArray(raw.items)
    ? raw.items.filter(
        (i): i is NewsItem =>
          isRecord(i) && typeof i.username === 'string' && typeof i.at === 'number' && typeof i.kind === 'string' && KINDS.has(i.kind) && typeof i.value === 'string'
      )
    : []
  const s = raw.snapshot
  const valid = isRecord(s) && typeof s.weekKey === 'string' && typeof s.me === 'string' && isRecord(s.players) && Object.values(s.players).every(isRecord)
  return { snapshot: valid ? (s as unknown as Snapshot) : null, items: items.slice(0, MAX_NEWS) }
}

const entryOf = (e: LeaderboardEntry): Snapshot['players'][string] => ({
  seconds: e.weekSeconds,
  level: e.level,
  stage: e.stage,
  streak: e.streak,
  best: e.card?.best ?? 0,
  achievements: e.card ? e.card.achievements : null
})

const nameOf = (id: string): string => ACHIEVEMENTS.find((a) => a.id === id)?.name ?? id

/** Compare au classement précédent, met l'état à jour et renvoie les nouveautés. */
export function updateNews(state: NewsState, board: Leaderboard, now: number): NewsItem[] {
  const me = board.entries.find((e) => e.isMe)
  if (!me) return []
  const prev = state.snapshot?.me === me.userId ? state.snapshot : null
  const fresh: NewsItem[] = []
  if (prev) {
    const mine = prev.players[me.userId]
    for (const e of board.entries) {
      const old = prev.players[e.userId]
      if (e.isMe || !old) continue
      const add = (kind: NewsItem['kind'], value = ''): void => void fresh.push({ at: now, username: e.username, kind, value })
      if (e.stage > old.stage) add('evolved', String(e.stage))
      else if (e.level > old.level) add('level', String(e.level))
      if (e.streak > old.streak && e.streak % 7 === 0) add('streak', String(e.streak))
      if (e.card && old.achievements)
        for (const id of e.card.achievements.filter((a) => !old.achievements!.includes(a)).slice(0, 3)) add('achievement', nameOf(id))
      if (e.card && old.achievements && e.card.best > old.best) add('record', String(e.card.best))
      // Dépassements : seulement dans la même semaine, entre deux joueurs qui ont codé.
      if (mine && prev.weekKey === board.weekKey && old.seconds > 0 && mine.seconds > 0) {
        if (old.seconds <= mine.seconds && e.weekSeconds > me.weekSeconds) add('passed-me')
        if (old.seconds >= mine.seconds && e.weekSeconds < me.weekSeconds) add('i-passed')
      }
    }
  }
  state.snapshot = { weekKey: board.weekKey, me: me.userId, players: Object.fromEntries(board.entries.map((e) => [e.userId, entryOf(e)])) }
  if (!prev) state.items = []
  state.items = [...fresh, ...state.items].slice(0, MAX_NEWS)
  return fresh
}

/** Classement d'arcade de la semaine (sans ceux qui n'ont pas joué). */
export function arcadeRanking(board: Leaderboard, mine: Pick<FriendCard, 'weekBest' | 'week'>): Array<{ entry: LeaderboardEntry; score: number }> {
  const score = (c: Pick<FriendCard, 'weekBest' | 'week'> | null): number => (c && c.week === board.weekKey ? c.weekBest : 0)
  return board.entries
    .map((entry) => ({ entry, score: score(entry.isMe ? mine : entry.card) }))
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score || a.entry.username.localeCompare(b.entry.username))
}
