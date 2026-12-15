import { describe, expect, it } from 'vitest'
import { emptyDay } from '@shared/activity'
import { Game, newGame, normalizeGame } from './game'
import { QUESTS, newQuestState, pickQuests, settleQuests } from './quests'

const DAY = '2026-12-15'

describe('quêtes du jour', () => {
  it('trois quêtes différentes par jour, les mêmes toute la journée, sans objectif "projet" impossible', () => {
    const seen = new Set<string>()
    for (let d = 1; d <= 60; d++) {
      const key = `day-${d}`
      const ids = pickQuests(key, true)
      expect(pickQuests(key, true)).toEqual(ids)
      expect(new Set(ids.map((id) => id.split('-')[0])).size).toBe(3)
      ids.forEach((id) => seen.add(id))
      for (const id of pickQuests(key, false)) expect(QUESTS.find((q) => q.id === id)!.group).not.toBe('project')
    }
    expect(seen.size).toBe(QUESTS.length)
  })

  it('se valide une seule fois, puis repart le lendemain', () => {
    const s = newQuestState()
    const full = { ...emptyDay(), activeSeconds: 1e5, longestSessionSeconds: 1e5, keys: 1e5, points: 1e5 }
    expect(settleQuests(s, emptyDay(), DAY, false)).toEqual([])
    expect(settleQuests(s, full, DAY, false)).toHaveLength(3)
    expect(settleQuests(s, full, DAY, false)).toEqual([])
    expect(s.total).toBe(3)
    expect(settleQuests(s, undefined, '2026-12-16', false)).toEqual([])
    expect(s).toMatchObject({ day: '2026-12-16', done: [], total: 3 })
  })

  it('paie les pièces et signale la dernière des trois', () => {
    const days = { [DAY]: { ...emptyDay(), activeSeconds: 1e5, longestSessionSeconds: 1e5, keys: 1e5, points: 1e5 } }
    const g = new Game(newGame(DAY), days)
    const quests = g.update(DAY, 1).filter((e) => e.type === 'quest')
    expect(quests.map((q) => q.last)).toEqual([false, false, true])
    expect(g.view(DAY).quests.every((q) => q.done && q.value === q.goal)).toBe(true)
  })
})

describe('meubles et concentration dans la partie', () => {
  it('achat : pièces débitées, refus clairs, meubles de départ pas à vendre', () => {
    const g = new Game(newGame(DAY), {})
    expect(g.buyFurniture('desk')).toEqual({ ok: false, reason: 'Not enough coins' })
    g.state.coins = 1000
    expect(g.buyFurniture('desk')).toEqual({ ok: true })
    expect(g.state.coins).toBe(580)
    expect(g.state.room.furniture.desk).toBe(1)
    expect(g.buyFurniture('plant').ok).toBe(false)
    expect(g.buyFurniture('nope').ok).toBe(false)
    expect(g.buyFurniture('wall-rose').ok).toBe(true)
    expect(g.buyFurniture('wall-rose')).toEqual({ ok: false, reason: 'Already yours' })
  })

  it('la pièce ne change pas les gains de pièces : 1 point = 1 pièce', () => {
    const g = new Game(newGame(DAY), {})
    g.credit(40)
    expect(g.state.coins).toBe(40)
  })

  it('sauvegarde d’avant la pièce : meubles de départ offerts, le reste intact', () => {
    const g = normalizeGame({ coins: 166, xp: 96, amber: 5, trades: { week: '2026-12-14', count: 2 } }, DAY)
    expect(g).toMatchObject({ coins: 166, amber: 5, trades: { week: '2026-12-14', count: 2 } })
    expect(g.room).toEqual(newGame(DAY).room)
  })

  it('aller-retour sur disque : rien ne se perd', () => {
    const g = new Game(newGame(DAY), {})
    g.state.coins = 1000
    g.buyFurniture('desk')
    const { layout } = g.state.room
    g.setRoom({ ...layout, items: [...layout.items, { id: 'desk', x: 50, y: 60 }] })
    g.completeFocus(25)
    const back = normalizeGame(JSON.parse(JSON.stringify(g.state)), DAY)
    expect(back).toEqual(g.state)
    expect(back.room.layout.items.at(-1)!.id).toBe('desk')
    expect(back.focusDone).toBe(1)
  })
})
