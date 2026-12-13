import { describe, expect, it } from 'vitest'
import {
  AMBER,
  CHEST,
  CHEST_EXCLUSIVES,
  amberForAchievement,
  newChestState,
  newTradeState,
  openChest,
  pityIn,
  rollRarity,
  tradeCoins,
  tradesLeft
} from './chests'
import { Game, newGame, normalizeGame } from './game'
import { CATALOG, RARITIES, buy } from './shop'

/** Générateur pseudo-aléatoire déterministe (mulberry32). */
function seeded(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const always = (v: number) => () => v
const cosmeticsOf = (rarity: string): string[] =>
  CATALOG.filter((i) => i.kind === 'cosmetic' && i.rarity === rarity).map((i) => i.id)

describe('coffres', () => {
  it('les chances affichées font 100 % et chaque rareté a des objets', () => {
    expect(Object.values(CHEST.odds).reduce((a, b) => a + b, 0)).toBe(100)
    for (const r of RARITIES) expect(cosmeticsOf(r).length).toBeGreaterThan(0)
    expect(CHEST_EXCLUSIVES.length).toBeGreaterThanOrEqual(10)
    expect(CHEST_EXCLUSIVES.every((i) => i.price === 0)).toBe(true)
  })

  it('tirage : suit les chances annoncées (sans garantie)', () => {
    const rng = seeded(42)
    const counts = { common: 0, rare: 0, epic: 0, legendary: 0 }
    const n = 20000
    for (let i = 0; i < n; i++) counts[rollRarity({ opened: 0, sinceEpic: 0 }, rng)]++
    for (const r of RARITIES) expect(Math.abs((counts[r] / n) * 100 - CHEST.odds[r])).toBeLessThan(1.5)
  })

  it('garantie : jamais plus de 10 coffres d’affilée sans épique ou mieux', () => {
    const rng = seeded(7)
    const w = { amber: 100000, owned: [] as string[] }
    const c = newChestState()
    let run = 0
    let worst = 0
    for (let i = 0; i < 2000; i++) {
      const r = openChest(w, c, rng)
      if (!r.ok) throw new Error('ambre')
      run = r.rarity === 'epic' || r.rarity === 'legendary' ? 0 : run + 1
      worst = Math.max(worst, run)
    }
    expect(worst).toBeLessThanOrEqual(CHEST.pity - 1)
    // Le tirage le plus malchanceux (toujours "commun") déclenche la garantie au 10e coffre.
    const unlucky = newChestState()
    const w2 = { amber: 1000, owned: [] as string[] }
    const rarities = Array.from({ length: CHEST.pity }, () => {
      const r = openChest(w2, unlucky, always(0))
      return r.ok ? r.rarity : null
    })
    expect(rarities.slice(0, CHEST.pity - 1).every((r) => r === 'common')).toBe(true)
    expect(rarities[CHEST.pity - 1]).toBe('epic')
    expect(unlucky.sinceEpic).toBe(0)
  })

  it('pityIn compte à rebours', () => {
    expect(pityIn({ opened: 0, sinceEpic: 0 })).toBe(10)
    expect(pityIn({ opened: 9, sinceEpic: 9 })).toBe(1)
  })

  it('donne d’abord les objets qu’on n’a pas, puis rembourse les doublons', () => {
    const commons = cosmeticsOf('common')
    const w = { amber: 1000, owned: [] as string[] }
    const c = newChestState()
    const got: string[] = []
    // rng 0 : toujours "commun" (hors garantie, qu'on neutralise), premier objet libre.
    for (let i = 0; i < commons.length; i++) {
      c.sinceEpic = 0
      const r = openChest(w, c, always(0))
      expect(r.ok && !r.duplicate).toBe(true)
      if (r.ok) got.push(r.itemId)
    }
    expect(new Set(got).size).toBe(commons.length)
    expect([...got].sort()).toEqual([...commons].sort())
    const before = w.amber
    c.sinceEpic = 0
    const dup = openChest(w, c, always(0))
    expect(dup).toMatchObject({ ok: true, duplicate: true, refund: CHEST.duplicateRefund })
    expect(w.amber).toBe(before - CHEST.price + CHEST.duplicateRefund)
    expect(w.owned.length).toBe(commons.length) // rien de nouveau
  })

  it('refuse sans assez d’ambre, sans rien changer', () => {
    const w = { amber: CHEST.price - 1, owned: [] as string[] }
    const c = newChestState()
    expect(openChest(w, c, always(0.5))).toEqual({ ok: false, reason: 'Not enough amber' })
    expect(w).toEqual({ amber: CHEST.price - 1, owned: [] })
    expect(c).toEqual(newChestState())
  })

  it('les exclusivités ne s’achètent pas avec des pièces', () => {
    const w = { coins: 1e6, owned: [] as string[], equipped: {}, freezes: 0 }
    expect(buy(w, CHEST_EXCLUSIVES[0]!.id, 4)).toEqual({ ok: false, reason: 'Only found in chests' })
    expect(w.coins).toBe(1e6)
  })
})

describe('échange pièces → ambre', () => {
  it('limité à 5 par semaine, remis à zéro le lundi', () => {
    const w = { coins: 10000, amber: 0 }
    const t = newTradeState()
    for (let i = 0; i < AMBER.trade.perWeek; i++) expect(tradeCoins(w, t, '2026-06-03').ok).toBe(true)
    expect(tradeCoins(w, t, '2026-06-07')).toEqual({ ok: false, reason: 'No trades left this week' })
    expect(w).toEqual({ coins: 10000 - 5 * AMBER.trade.coins, amber: 5 })
    expect(tradesLeft(t, '2026-06-07')).toBe(0)
    // Lundi suivant : nouvelle semaine.
    expect(tradesLeft(t, '2026-06-08')).toBe(AMBER.trade.perWeek)
    expect(tradeCoins(w, t, '2026-06-08').ok).toBe(true)
    expect(t.count).toBe(1)
  })

  it('refuse sans assez de pièces', () => {
    const w = { coins: AMBER.trade.coins - 1, amber: 0 }
    const t = newTradeState()
    expect(tradeCoins(w, t, '2026-06-03')).toEqual({ ok: false, reason: 'Not enough coins' })
    expect(t.count).toBe(0)
  })
})

describe('ambre dans le jeu', () => {
  it('cadeau de bienvenue, y compris pour une sauvegarde d’avant les coffres', () => {
    expect(newGame('2026-06-01').amber).toBe(AMBER.starter)
    expect(normalizeGame({ coins: 50 }, '2026-06-01').amber).toBe(AMBER.starter)
    expect(normalizeGame({ coins: 50, amber: 0 }, '2026-06-01').amber).toBe(0)
    expect(normalizeGame({ amber: -3, chests: { opened: 2, sinceEpic: 99 } }, '2026-06-01').chests).toEqual({
      opened: 2,
      sinceEpic: CHEST.pity
    })
  })

  it('succès : plus d’ambre pour les plus durs', () => {
    expect(amberForAchievement(20)).toBe(3)
    expect(amberForAchievement(200)).toBe(5)
    expect(amberForAchievement(1000)).toBe(8)
  })

  it('ouvrir un coffre ajoute l’objet sans l’équiper, et la vue le montre', () => {
    const g = new Game(newGame('2026-06-01'), {})
    const r = g.openChest(always(0.99))
    expect(r.ok).toBe(true)
    const v = g.view('2026-06-01')
    expect(v.amber).toBe(AMBER.starter - CHEST.price)
    if (!r.ok) return
    const item = v.shop.find((i) => i.id === r.itemId)!
    expect(item.owned).toBe(true)
    expect(item.equipped).toBe(false)
    expect(v.chest.opened).toBe(1)
    expect(g.openChest(always(0.5))).toEqual({ ok: false, reason: 'Not enough amber' })
  })

  it('aura et traînée se portent et sortent dans effects(), pas dans les calques', () => {
    const g = new Game({ ...newGame('2026-06-01'), owned: ['fireflies', 'stardust'] }, {})
    expect(g.equip('aura', 'fireflies')).toBe(true)
    expect(g.equip('trail', 'stardust')).toBe(true)
    expect(g.equip('trail', 'fireflies')).toBe(false) // mauvais emplacement
    expect(g.effects()).toEqual({ aura: 'fireflies', trail: 'stardust' })
    expect(g.layers()).toEqual([])
  })
})
