// La partie : pièces, XP, évolutions, série, succès, boutique. Module PUR (le temps est passé
// en paramètre), exécuté dans le process main — la fenêtre de stats ne fait qu'afficher `view()`.
//
// Sources de gains :
//   - chaque point de progrès (tracker, déjà plafonné par heure) = 1 pièce + 1 XP ;
//   - bonus de série quand la journée compte (15 min) : 10 × série (max 7 jours) ;
//   - pièces de chaque succès débloqué.
// L'ambre (coffres) se gagne aux ÉTAPES : objectif du jour, série de 7 jours, niveau, succès.
import type { DayStats } from '@shared/activity'
import type { ChestResult, GameView } from '@shared/game'
import { ACHIEVEMENTS, newlyUnlocked, totalsOf } from './achievements'
import {
  AMBER,
  CHEST,
  type ChestState,
  type TradeState,
  amberForAchievement,
  newChestState,
  newTradeState,
  openChest,
  pityIn,
  tradeCoins,
  tradesLeft
} from './chests'
import { STAGES, type Stage, levelFor, stageFor } from './progression'
import { CATALOG, SLOTS, type Slot, type Wallet, buy, equip, equippedEffects, equippedLayers } from './shop'
import { type StreakState, claimDailyBonus, currentStreak, newStreak, settle } from './streak'

export interface GameState {
  version: 1
  /** Pièces (fractionnaires en interne ; affichées arrondies vers le bas). */
  coins: number
  xp: number
  /** Total de pièces gagnées depuis le début (stats). */
  earned: number
  owned: string[]
  equipped: Partial<Record<Slot, string>>
  /** id du succès → date de déblocage (ms). */
  achievements: Record<string, number>
  streak: StreakState
  /** Dernier stade d'évolution vu (pour annoncer une évolution une seule fois). */
  stage: number
  /** Deuxième monnaie (entière) : ouvre les coffres. */
  amber: number
  chests: ChestState
  trades: TradeState
}

export type GameEvent =
  | { type: 'level-up'; level: number; amber: number }
  | { type: 'evolved'; stage: Stage }
  | { type: 'achievement'; name: string; description: string; reward: number; amber: number }
  | { type: 'streak-bonus'; coins: number; streak: number; amber: number }

export const newGame = (todayKey: string): GameState => ({
  version: 1,
  coins: 0,
  xp: 0,
  earned: 0,
  owned: [],
  equipped: {},
  achievements: {},
  streak: newStreak(todayKey),
  stage: 1,
  amber: AMBER.starter,
  chests: newChestState(),
  trades: newTradeState()
})

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : 0)
const dayKeyRe = /^\d{4}-\d{2}-\d{2}$/

/** Lecture tolérante de game.json (un champ abîmé ne fait pas tout perdre). */
export function normalizeGame(raw: unknown, todayKey: string): GameState {
  const g = newGame(todayKey)
  if (!isRecord(raw)) return g
  g.coins = num(raw.coins)
  g.xp = num(raw.xp)
  g.earned = num(raw.earned)
  const known = new Set(CATALOG.map((i) => i.id))
  if (Array.isArray(raw.owned)) g.owned = [...new Set(raw.owned.filter((id): id is string => typeof id === 'string' && known.has(id)))]
  if (isRecord(raw.equipped)) {
    for (const slot of SLOTS) {
      const id = raw.equipped[slot]
      const item = CATALOG.find((i) => i.id === id)
      if (typeof id === 'string' && g.owned.includes(id) && item?.kind === 'cosmetic' && item.slot === slot) g.equipped[slot] = id
    }
  }
  if (isRecord(raw.achievements)) {
    for (const [id, at] of Object.entries(raw.achievements)) if (num(at) > 0) g.achievements[id] = num(at)
  }
  if (isRecord(raw.streak)) {
    const s = raw.streak
    if (typeof s.settledThrough === 'string' && dayKeyRe.test(s.settledThrough)) g.streak.settledThrough = s.settledThrough
    g.streak.length = Math.floor(num(s.length))
    g.streak.best = Math.floor(num(s.best))
    g.streak.freezes = Math.min(Math.floor(num(s.freezes)), 2)
    if (Array.isArray(s.frozenDays)) g.streak.frozenDays = s.frozenDays.filter((d): d is string => typeof d === 'string' && dayKeyRe.test(d))
    g.streak.bonusPaidFor = typeof s.bonusPaidFor === 'string' ? s.bonusPaidFor : null
  }
  g.stage = Math.min(4, Math.max(1, Math.floor(num(raw.stage)) || 1))
  // Sauvegarde d'avant les coffres : pas de champ `amber` → le cadeau de bienvenue.
  g.amber = raw.amber === undefined ? AMBER.starter : Math.floor(num(raw.amber))
  if (isRecord(raw.chests)) {
    g.chests.opened = Math.floor(num(raw.chests.opened))
    g.chests.sinceEpic = Math.min(CHEST.pity, Math.floor(num(raw.chests.sinceEpic)))
  }
  if (isRecord(raw.trades) && typeof raw.trades.week === 'string' && dayKeyRe.test(raw.trades.week)) {
    g.trades.week = raw.trades.week
    g.trades.count = Math.min(AMBER.trade.perWeek, Math.floor(num(raw.trades.count)))
  }
  return g
}

export class Game {
  constructor(
    readonly state: GameState,
    /** Historique d'activité (référence vivante tenue par le tracker). */
    private readonly days: Readonly<Record<string, DayStats>>
  ) {}

  private totalSeconds(): number {
    let s = 0
    for (const d of Object.values(this.days)) s += d.activeSeconds
    return s
  }

  private addCoins(n: number): void {
    this.state.coins += n
    this.state.earned += n
  }

  /** Points de progrès gagnés (tracker.onCredit). */
  credit(points: number): GameEvent[] {
    if (!(points > 0)) return []
    const before = levelFor(this.state.xp).level
    this.state.xp += points
    this.addCoins(points)
    const after = levelFor(this.state.xp).level
    if (after <= before) return []
    const amber = (after - before) * AMBER.levelUp
    this.state.amber += amber
    return [{ type: 'level-up', level: after, amber }]
  }

  /** Règle série, bonus, évolutions et succès. À appeler régulièrement (et au changement de jour). */
  update(todayKey: string, now: number): GameEvent[] {
    const events: GameEvent[] = []
    settle(this.state.streak, this.days, todayKey)
    const bonus = claimDailyBonus(this.state.streak, this.days, todayKey)
    if (bonus > 0) {
      this.addCoins(bonus)
      const streak = currentStreak(this.state.streak, this.days, todayKey)
      const amber = AMBER.dailyGoal + (streak > 0 && streak % AMBER.streakEvery === 0 ? AMBER.streakMilestone : 0)
      this.state.amber += amber
      events.push({ type: 'streak-bonus', coins: bonus, streak, amber })
    }

    const stage = stageFor(this.totalSeconds())
    if (stage.stage > this.state.stage) {
      this.state.stage = stage.stage
      events.push({ type: 'evolved', stage })
    }

    const totals = totalsOf(
      this.days,
      Math.max(this.state.streak.best, currentStreak(this.state.streak, this.days, todayKey)),
      this.progressTotals()
    )
    for (const a of newlyUnlocked(this.state.achievements, totals)) {
      this.state.achievements[a.id] = now
      this.addCoins(a.reward)
      const amber = amberForAchievement(a.reward)
      this.state.amber += amber
      events.push({ type: 'achievement', name: a.name, description: a.description, reward: a.reward, amber })
    }
    return events
  }

  /** Ce que mesurent les succès "partie" (collection, niveau). */
  private progressTotals(): { owned: number; level: number } {
    return { owned: this.state.owned.length, level: levelFor(this.state.xp).level }
  }

  private wallet(): Wallet {
    return { coins: this.state.coins, owned: this.state.owned, equipped: this.state.equipped, freezes: this.state.streak.freezes }
  }

  buy(id: string): { ok: boolean; reason?: string } {
    const w = this.wallet()
    const result = buy(w, id, this.state.stage)
    if (result.ok) {
      this.state.coins = w.coins
      this.state.streak.freezes = w.freezes
    }
    return result
  }

  equip(slot: Slot, id: string | null): boolean {
    return equip(this.wallet(), slot, id)
  }

  /** Ouvre un coffre (payé en ambre). `rng` injecté pour les tests. */
  openChest(rng: () => number): ChestResult {
    const w = { amber: this.state.amber, owned: this.state.owned }
    const result = openChest(w, this.state.chests, rng)
    this.state.amber = w.amber
    return result
  }

  /** Échange des pièces contre de l'ambre (limité par semaine). */
  tradeCoins(todayKey: string): { ok: boolean; reason?: string } {
    const w = { coins: this.state.coins, amber: this.state.amber }
    const result = tradeCoins(w, this.state.trades, todayKey)
    this.state.coins = w.coins
    this.state.amber = w.amber
    return result
  }

  /** Cosmétiques à dessiner sur le pet, dans l'ordre. */
  layers(): string[] {
    return equippedLayers(this.state)
  }

  /** Aura et traînée portées. */
  effects(): { aura: string | null; trail: string | null } {
    return equippedEffects(this.state)
  }

  view(todayKey: string): GameView {
    const total = this.totalSeconds()
    // Le stade atteint ne redescend jamais : la prochaine évolution est celle qui le suit.
    const next = STAGES[this.state.stage] ?? null
    const best = Math.max(this.state.streak.best, currentStreak(this.state.streak, this.days, todayKey))
    const totals = totalsOf(this.days, best, this.progressTotals())
    return {
      coins: Math.floor(this.state.coins),
      amber: this.state.amber,
      chest: {
        price: CHEST.price,
        odds: { ...CHEST.odds },
        pityIn: pityIn(this.state.chests),
        pity: CHEST.pity,
        duplicateRefund: CHEST.duplicateRefund,
        opened: this.state.chests.opened,
        trade: {
          coins: AMBER.trade.coins,
          amber: AMBER.trade.amber,
          left: tradesLeft(this.state.trades, todayKey),
          perWeek: AMBER.trade.perWeek
        },
        earn: {
          dailyGoal: AMBER.dailyGoal,
          streakMilestone: AMBER.streakMilestone,
          streakEvery: AMBER.streakEvery,
          levelUp: AMBER.levelUp,
          achievement: [amberForAchievement(0), amberForAchievement(Infinity)]
        }
      },
      earned: Math.floor(this.state.earned),
      xp: Math.floor(this.state.xp),
      level: levelFor(this.state.xp),
      stage: { stage: this.state.stage, name: STAGES[this.state.stage - 1]!.name },
      nextStage: next ? { stage: next.stage, name: next.name, hours: next.hours } : null,
      stages: STAGES.map((s) => ({ stage: s.stage, name: s.name, hours: s.hours })),
      totalSeconds: total,
      streak: {
        current: currentStreak(this.state.streak, this.days, todayKey),
        best,
        freezes: this.state.streak.freezes,
        frozenDays: this.state.streak.frozenDays.slice(-10)
      },
      shop: CATALOG.map((item) => ({
        id: item.id,
        name: item.name,
        price: item.price,
        kind: item.kind,
        rarity: item.rarity,
        animated: item.kind === 'cosmetic' && item.animated === true,
        slot: item.kind === 'cosmetic' ? item.slot : null,
        chestOnly: item.kind === 'cosmetic' && item.chestOnly === true,
        description: item.kind === 'consumable' ? item.description : null,
        minStage: item.kind === 'cosmetic' ? (item.minStage ?? null) : null,
        owned: item.kind === 'cosmetic' ? this.state.owned.includes(item.id) : false,
        equipped: item.kind === 'cosmetic' ? this.state.equipped[item.slot] === item.id : false,
        count: item.kind === 'consumable' ? this.state.streak.freezes : null,
        max: item.kind === 'consumable' ? item.max : null
      })),
      achievements: ACHIEVEMENTS.map((a) => ({
        id: a.id,
        name: a.name,
        description: a.description,
        reward: a.reward,
        unlockedAt: this.state.achievements[a.id] ?? null,
        value: Math.min(a.measure(totals), a.goal),
        goal: a.goal,
        unit: a.unit
      }))
    }
  }
}
