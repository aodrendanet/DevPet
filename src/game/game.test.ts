import { describe, expect, it } from 'vitest'
import { type DayStats, emptyDay } from '@shared/activity'
import { ACHIEVEMENTS, newlyUnlocked, totalsOf } from './achievements'
import { Game, newGame, normalizeGame } from './game'
import { levelFor, nextStage, stageFor, xpForLevel } from './progression'
import { buy, equip, equippedLayers, type Wallet } from './shop'
import { claimDailyBonus, currentStreak, newStreak, settle } from './streak'

const H = 3600
const day = (activeSeconds: number, patch: Partial<DayStats> = {}): DayStats => ({ ...emptyDay(), activeSeconds, ...patch })

describe('progression', () => {
  it('évolue à 10 h, 50 h et 100 h de code', () => {
    expect(stageFor(9.9 * H).stage).toBe(1)
    expect(stageFor(10 * H).stage).toBe(2)
    expect(stageFor(50 * H).stage).toBe(3)
    expect(stageFor(100 * H).stage).toBe(4)
    expect(nextStage(12 * H)?.hours).toBe(50)
    expect(nextStage(200 * H)).toBeNull()
  })

  it('niveaux : courbe croissante, cohérente aux bornes', () => {
    expect(levelFor(0)).toEqual({ level: 1, into: 0, span: 100 })
    expect(levelFor(99).level).toBe(1)
    expect(levelFor(100).level).toBe(2)
    for (let l = 1; l < 40; l++) {
      expect(levelFor(xpForLevel(l)).level).toBe(l)
      expect(levelFor(xpForLevel(l + 1) - 0.01).level).toBe(l)
    }
  })
})

describe('série (streak)', () => {
  it('compte les jours d’au moins 15 min ; la journée en cours ne casse rien', () => {
    const s = newStreak('2026-06-01')
    const days = { '2026-06-01': day(20 * 60), '2026-06-02': day(16 * 60), '2026-06-03': day(5 * 60) }
    settle(s, days, '2026-06-03')
    expect(s.length).toBe(2)
    expect(currentStreak(s, days, '2026-06-03')).toBe(2) // 5 min aujourd'hui : pas encore compté, pas cassé
    days['2026-06-03'] = day(15 * 60)
    expect(currentStreak(s, days, '2026-06-03')).toBe(3)
  })

  it('un jour manqué casse la série… sauf si un gel est disponible', () => {
    const days = { '2026-06-01': day(H), '2026-06-02': day(H), '2026-06-04': day(H) }
    const sans = newStreak('2026-06-01')
    settle(sans, days, '2026-06-05')
    expect(sans.length).toBe(1) // 06-03 manqué → 0, puis 06-04 → 1
    expect(sans.best).toBe(2)

    const avec = newStreak('2026-06-01')
    avec.freezes = 1
    settle(avec, days, '2026-06-05')
    expect(avec.length).toBe(3) // le gel sauve le 06-03
    expect(avec.freezes).toBe(0)
    expect(avec.frozenDays).toEqual(['2026-06-03'])
  })

  it('pas de gel gaspillé quand il n’y a pas de série à sauver', () => {
    const s = newStreak('2026-06-01')
    s.freezes = 2
    settle(s, {}, '2026-06-10')
    expect(s.freezes).toBe(2)
  })

  it('le bonus du jour est versé une seule fois, quand la journée compte', () => {
    const s = newStreak('2026-06-01')
    const days: Record<string, DayStats> = { '2026-06-01': day(H), '2026-06-02': day(60) }
    settle(s, days, '2026-06-02')
    expect(claimDailyBonus(s, days, '2026-06-02')).toBe(0)
    days['2026-06-02'] = day(20 * 60)
    expect(claimDailyBonus(s, days, '2026-06-02')).toBe(20) // série de 2 → 10 × 2
    expect(claimDailyBonus(s, days, '2026-06-02')).toBe(0)
  })

  it('n’applique aucune pénalité pour l’historique d’avant Devpet', () => {
    const s = newStreak('2026-06-10')
    settle(s, {}, '2026-06-10')
    expect(s.length).toBe(0)
    expect(s.settledThrough).toBe('2026-06-09')
  })
})

describe('succès', () => {
  it('se débloquent sur l’historique (nuit, marathon, polyglotte…)', () => {
    const byHour = new Array<number>(24).fill(0)
    byHour[1] = 700
    const days = {
      '2026-06-01': day(4 * H, { byHour, longestSessionSeconds: 3 * H, commits: 1, byLanguage: { GML: 1900, 'C#': 1900, TypeScript: 1900 } })
    }
    const ids = newlyUnlocked({}, totalsOf(days, 0)).map((a) => a.id)
    expect(ids).toEqual(expect.arrayContaining(['first-steps', 'first-commit', 'night-owl', 'marathon', 'polyglot']))
    expect(ids).not.toContain('early-bird')
    expect(ids).not.toContain('hours-10')
  })

  it('un succès déjà obtenu ne revient pas', () => {
    const t = totalsOf({ a: day(H) }, 0)
    expect(newlyUnlocked({ 'first-steps': 1 }, t).map((a) => a.id)).not.toContain('first-steps')
  })

  it('les identifiants sont uniques', () => {
    expect(new Set(ACHIEVEMENTS.map((a) => a.id)).size).toBe(ACHIEVEMENTS.length)
  })
})

describe('boutique', () => {
  const wallet = (coins: number): Wallet => ({ coins, owned: [], equipped: {}, freezes: 0 })

  it('achète, débite et équipe ; refuse sans assez de pièces ou en double', () => {
    const w = wallet(200)
    expect(buy(w, 'cap', 1)).toEqual({ ok: true })
    expect(w.coins).toBe(50)
    expect(w.equipped.head).toBe('cap')
    expect(buy(w, 'cap', 1)).toMatchObject({ ok: false, reason: 'Already owned' })
    expect(buy(w, 'shades', 1)).toMatchObject({ ok: false, reason: 'Not enough coins' })
    expect(w.coins).toBe(50)
  })

  it('certains objets demandent une évolution', () => {
    const w = wallet(5000)
    expect(buy(w, 'crown', 2)).toMatchObject({ ok: false })
    expect(buy(w, 'crown', 3)).toEqual({ ok: true })
  })

  it('gels : 2 au maximum', () => {
    const w = wallet(1000)
    expect(buy(w, 'streak-freeze', 1).ok).toBe(true)
    expect(buy(w, 'streak-freeze', 1).ok).toBe(true)
    expect(buy(w, 'streak-freeze', 1).ok).toBe(false)
    expect(w.freezes).toBe(2)
    expect(w.coins).toBe(600)
  })

  it('équiper : seulement ce qu’on possède, dans le bon emplacement ; ordre de dessin', () => {
    const w = wallet(2000)
    buy(w, 'cap', 1)
    buy(w, 'scarf', 1)
    buy(w, 'shades', 1)
    expect(equip(w, 'head', 'party-hat')).toBe(false) // pas possédé
    expect(equip(w, 'face', 'cap')).toBe(false) // mauvais emplacement
    expect(equippedLayers(w)).toEqual(['cap', 'shades', 'scarf'])
    expect(equip(w, 'head', null)).toBe(true)
    expect(equippedLayers(w)).toEqual(['shades', 'scarf'])
  })
})

describe('Game', () => {
  it('points → pièces + XP, avec annonce des niveaux', () => {
    const g = new Game(newGame('2026-06-01'), {})
    expect(g.credit(50)).toEqual([])
    expect(g.credit(60)).toEqual([{ type: 'level-up', level: 2, amber: 3 }])
    expect(g.view('2026-06-01').coins).toBe(110)
  })

  it("la prochaine évolution suit le stade atteint, pas seulement les heures", () => {
    const g = new Game({ ...newGame('2026-06-01'), stage: 3 }, {})
    expect(g.view('2026-06-01').stage.name).toBe('Bloom')
    expect(g.view('2026-06-01').nextStage?.name).toBe('Legend')
    expect(new Game({ ...newGame('2026-06-01'), stage: 4 }, {}).view('2026-06-01').nextStage).toBeNull()
  })

  it('update : évolution annoncée une fois, succès payés une fois, bonus de série', () => {
    const days: Record<string, DayStats> = { '2026-06-01': day(10 * H) }
    const g = new Game(newGame('2026-06-01'), days)
    const events = g.update('2026-06-01', 1000)
    expect(events).toContainEqual({ type: 'evolved', stage: expect.objectContaining({ stage: 2 }) })
    expect(events.some((e) => e.type === 'achievement' && e.name === 'Sprouting')).toBe(true)
    expect(events).toContainEqual({ type: 'streak-bonus', coins: 10, streak: 1, amber: 2, seed: expect.any(String) })
    const coins = g.view('2026-06-01').coins
    expect(g.update('2026-06-01', 2000)).toEqual([])
    expect(g.view('2026-06-01').coins).toBe(coins)
  })

  it('normalizeGame : fichier abîmé → valeurs sûres, objets inconnus ignorés', () => {
    const g = normalizeGame(
      { coins: -5, xp: 'x', owned: ['cap', 'hack'], equipped: { head: 'cap', face: 'shades' }, streak: { freezes: 99 } },
      '2026-06-01'
    )
    expect(g.coins).toBe(0)
    expect(g.owned).toEqual(['cap'])
    expect(g.equipped).toEqual({ head: 'cap' }) // shades pas possédé
    expect(g.streak.freezes).toBe(2)
    expect(normalizeGame(undefined, '2026-06-01')).toEqual(newGame('2026-06-01'))
  })
})

describe('jardin, nom et caresses dans la partie', () => {
  it('une graine avec l’objectif du jour, une autre avec la dernière quête', () => {
    const g = new Game(newGame('2026-06-01'), { '2026-06-01': day(16 * 60) }, () => 0)
    const before = g.view('2026-06-01').garden.species.find((s) => s.id === 'daisy')!.seeds
    const seeds = g.update('2026-06-01', 1000).flatMap((e) => ('seed' in e && e.seed ? [e.seed] : []))
    expect(seeds).toEqual(['Daisy'])
    expect(g.view('2026-06-01').garden.species.find((s) => s.id === 'daisy')!.seeds).toBe(before + 1)
    expect(g.update('2026-06-01', 2000)).toEqual([])
  })

  it('la fleur cueillie devient un meuble, qui ne s’achète pas', () => {
    const g = new Game(newGame('2026-06-01'), {})
    expect(g.buyFurniture('grown-daisy')).toEqual({ ok: false, reason: 'Grow it in the garden' })
    g.plant(0, 'daisy')
    expect(g.coded(45 * 60)).toEqual([{ type: 'bloom', name: 'Daisy' }])
    expect(g.harvest(0)).toEqual({ name: 'Daisy', first: true })
    expect(g.view('2026-06-01').room.furniture['grown-daisy']).toBe(1)
    const unlocked = g.update('2026-06-01', 1).flatMap((e) => (e.type === 'achievement' ? [e.name] : []))
    expect(unlocked).toContain('Green thumb')
  })

  it('caresses, records et nom survivent à une sauvegarde ; une ancienne partie se charge', () => {
    const g = new Game(newGame('2026-06-01'), {})
    for (let i = 0; i < 50; i++) g.cuddle()
    g.setPetName('  Pixel!  ')
    g.setVibe('nope')
    g.submitScore(1200, '2026-06-01')
    const names = g.update('2026-06-01', 1).flatMap((e) => (e.type === 'achievement' ? [e.name] : []))
    expect(names).toEqual(expect.arrayContaining(['Best friends', 'Hotfix hero']))
    const again = normalizeGame(JSON.parse(JSON.stringify(g.state)), '2026-06-01')
    expect(again).toMatchObject({ petName: 'Pixel', vibe: null, cuddles: 50, arcade: { best: 1200 } })
    expect(new Game(again, {}).view('2026-06-09').arcade).toMatchObject({ best: 1200, weekBest: 0 })
    expect(normalizeGame({ coins: 5 }, '2026-06-01')).toMatchObject({ petName: '', cuddles: 0, garden: { seeds: { daisy: 1, tulip: 1 } } })
  })
})
