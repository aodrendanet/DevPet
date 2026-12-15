import { describe, expect, it } from 'vitest'
import type { FriendCard, Leaderboard, LeaderboardEntry } from '@shared/friends'
import { Game, newGame } from './game'
import { MAX_NEWS, arcadeRanking, newNews, normalizeNews, updateNews } from './news'
import { buildCard, cleanName, parseCard } from './profile'

const card = (patch: Partial<FriendCard> = {}): FriendCard => ({
  petName: '',
  vibe: null,
  aura: null,
  trail: null,
  best: 0,
  weekBest: 0,
  week: '',
  achievements: [],
  plants: [],
  ...patch
})
const entry = (username: string, patch: Partial<LeaderboardEntry> = {}): LeaderboardEntry => ({
  userId: username,
  rank: 1,
  username,
  isMe: username === 'me',
  weekSeconds: 600,
  weekCommits: 0,
  streak: 1,
  level: 1,
  stage: 1,
  cosmetics: [],
  hasRoom: false,
  card: card(),
  updatedAt: 0,
  ...patch
})
const board = (entries: LeaderboardEntry[], weekKey = '2026-12-14'): Leaderboard => ({ weekKey, entries })
const kinds = (list: Array<{ kind: string; value: string }>): string[] => list.map((n) => `${n.kind}:${n.value}`)

describe("fil d'actualité", () => {
  it('le premier classement ne dit rien ; ensuite, seulement ce qui change chez les amis', () => {
    const s = newNews()
    expect(updateNews(s, board([entry('me'), entry('bob')]), 1)).toEqual([])
    const next = board([
      entry('me', { level: 9 }),
      entry('bob', { level: 2, streak: 7, card: card({ achievements: ['first-commit'], best: 450 }) }),
      entry('new', { level: 30 })
    ])
    expect(kinds(updateNews(s, next, 2))).toEqual(['level:2', 'streak:7', 'achievement:Shipped it', 'record:450'])
    expect(updateNews(s, next, 3)).toEqual([])
    expect(s.items).toHaveLength(4)
  })

  it('dépassements : dans la même semaine, entre joueurs qui ont codé', () => {
    const s = newNews()
    const week = (me: number, bob: number, key?: string): string[] =>
      kinds(updateNews(s, board([entry('me', { weekSeconds: me }), entry('bob', { weekSeconds: bob })], key), 1))
    week(600, 300)
    expect(week(700, 900)).toEqual(['passed-me:'])
    expect(week(700, 950)).toEqual([])
    expect(week(1200, 950)).toEqual(['i-passed:'])
    expect(week(10, 50, '2026-12-21')).toEqual([])
    expect(week(0, 60, '2026-12-28')).toEqual([])
    expect(week(0, 90, '2026-12-28')).toEqual([])
  })

  it('une carte qui apparaît (mise à jour de l’app) ne déclenche pas une avalanche', () => {
    const s = newNews()
    updateNews(s, board([entry('me'), entry('bob', { card: null })]), 1)
    expect(
      updateNews(s, board([entry('me'), entry('bob', { card: card({ achievements: ['first-steps'], best: 900 }) })]), 2)
    ).toEqual([])
  })

  it('changer de compte repart de zéro ; fichier abîmé toléré ; liste limitée', () => {
    const s = newNews()
    updateNews(s, board([entry('me'), entry('bob')]), 1)
    updateNews(s, board([entry('me'), entry('bob', { level: 5 })]), 2)
    expect(updateNews(s, board([{ ...entry('me'), userId: 'other' }, entry('bob', { level: 8 })]), 3)).toEqual([])
    expect(s.items).toEqual([])
    expect(normalizeNews({ items: [{ kind: 'level' }, 3], snapshot: { players: 4 } })).toEqual(newNews())
    for (let l = 9; l < 80; l++)
      updateNews(s, board([{ ...entry('me'), userId: 'other' }, entry('bob', { level: l })]), l)
    expect(s.items).toHaveLength(MAX_NEWS)
    expect(s.items[0]!.value).toBe('79')
  })

  it('classement de l’arcade : la semaine en cours seulement', () => {
    const week = '2026-12-14'
    const b = board([
      entry('me'),
      entry('bob', { card: card({ weekBest: 500, week }) }),
      entry('old', { card: card({ weekBest: 900, week: '2026-12-07' }) }),
      entry('none', { card: null })
    ])
    expect(arcadeRanking(b, { weekBest: 700, week }).map((r) => [r.entry.username, r.score])).toEqual([
      ['me', 700],
      ['bob', 500]
    ])
  })
})

describe('profil', () => {
  it('nom du pet nettoyé', () => {
    expect(cleanName('  Comète   n-1 ')).toBe('Comète n-1')
    expect(cleanName('<script>')).toBe('script')
    expect(cleanName('abcdefghijklmnopqrst')).toHaveLength(14)
    expect([cleanName(null), cleanName('!!!'), cleanName('‮')]).toEqual(['', '', ''])
  })

  it('la carte envoyée se relit telle quelle et ne contient aucune activité', () => {
    const g = new Game(newGame('2026-06-01'), {})
    g.setPetName('Pixel')
    g.setVibe('learning')
    g.submitScore(120, '2026-06-03')
    const c = buildCard(g.view('2026-06-03'), { aura: 'fireflies', trail: null })
    expect(c).toEqual(
      card({ petName: 'Pixel', vibe: 'learning', aura: 'fireflies', best: 120, weekBest: 120, week: '2026-06-01' })
    )
    expect(parseCard(JSON.parse(JSON.stringify(c)))).toEqual(c)
  })

  it("carte d'un autre joueur : tout est revérifié", () => {
    expect([parseCard(null), parseCard('x'), parseCard([])]).toEqual([null, null, null])
    expect(
      parseCard({
        petName: '<b>Bob</b>',
        vibe: 'evil',
        aura: 'stardust',
        trail: 'stardust',
        best: 1e99,
        weekBest: 'x',
        week: 'x',
        achievements: ['first-steps', 'hack'],
        plants: 'daisy'
      })
    ).toEqual(card({ petName: 'bBobb', trail: 'stardust', best: 1_000_000, achievements: ['first-steps'] }))
  })
})
