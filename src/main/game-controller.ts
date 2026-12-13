// Relie la partie (game/game.ts, pure) au reste de l'app : gains venant du tracker, sauvegarde
// (game.json), notifications, apparence du pet, fenêtre de stats.
import type { LiveStatus } from '@shared/activity'
import type { ChestResult, GameView, PetAppearance, PetFx } from '@shared/game'
import type { Slot } from '@shared/ipc'
import type { PetReaction } from '@shared/mood'
import { formatDuration } from '@shared/format'
import { Game, type GameEvent, type GameState } from '@game/game'
import { SLOTS } from '@game/shop'
import type { Tracker } from '@tracker/tracker'

export interface GameOutput {
  save(state: GameState): void
  appearance(a: PetAppearance): void
  react(r: PetReaction): void
  /** Effet de récompense au-dessus du pet. */
  fx(fx: PetFx): void
  notify(title: string, body: string): void
  /** Pousse la vue aux fenêtres ouvertes (no-op si aucune). */
  view(v: GameView): void
}

/** Règles du jeu réévaluées au plus toutes les 10 s (série, succès, évolutions). */
const UPDATE_EVERY_MS = 10_000
/**
 * Sauvegarde périodique pendant qu'on code. (Le store regroupe les écritures rapprochées : sans
 * ce rythme, des appels chaque seconde repousseraient l'écriture indéfiniment.)
 */
const SAVE_EVERY_MS = 30_000
/** "+N" au-dessus du pet : dès N pièces gagnées en codant, et pas plus d'une fois par 30 s. */
const COIN_FX_MIN = 10
const COIN_FX_EVERY_MS = 30_000

export class GameController {
  private readonly game: Game
  private dayKey: string
  private lastUpdate = 0
  private lastSave = 0
  private viewDirty = true
  private pendingCoins = 0
  private lastCoinFx = 0

  constructor(
    tracker: Tracker,
    state: GameState,
    private readonly out: GameOutput
  ) {
    this.game = new Game(state, tracker.data.days)
    const status = tracker.status()
    this.dayKey = status.dayKey
    this.handle(this.game.update(this.dayKey, Date.now()))

    tracker.onCredit((c) => {
      if (c.points <= 0) return
      this.handle(this.game.credit(c.points))
      this.viewDirty = true
      this.pendingCoins += c.points
      const now = Date.now()
      if (this.pendingCoins >= COIN_FX_MIN && now - this.lastCoinFx >= COIN_FX_EVERY_MS) {
        this.out.fx({ kind: 'coins', amount: Math.floor(this.pendingCoins) })
        this.pendingCoins -= Math.floor(this.pendingCoins)
        this.lastCoinFx = now
      }
    })
    tracker.onStatus((s) => this.onStatus(s))
  }

  appearance(): PetAppearance {
    return { stage: this.game.state.stage, cosmetics: this.game.layers(), ...this.game.effects() }
  }

  view(): GameView {
    return this.game.view(this.dayKey)
  }

  buy(id: string): { ok: boolean; reason?: string } {
    const result = this.game.buy(id)
    if (result.ok) {
      this.changed(true)
      this.out.fx({ kind: 'purchase' })
    }
    return result
  }

  openChest(): ChestResult {
    const result = this.game.openChest(Math.random)
    if (result.ok) {
      this.changed(false)
      this.out.fx({ kind: 'chest', rarity: result.rarity })
    }
    return result
  }

  tradeAmber(): { ok: boolean; reason?: string } {
    const result = this.game.tradeCoins(this.dayKey)
    if (result.ok) this.changed(false)
    return result
  }

  equip(slot: string, id: string | null): GameView {
    if ((SLOTS as readonly string[]).includes(slot) && this.game.equip(slot as Slot, id)) this.changed(true)
    return this.view()
  }

  private onStatus(s: LiveStatus): void {
    const now = Date.now()
    const newDay = s.dayKey !== this.dayKey
    this.dayKey = s.dayKey
    if (newDay || now - this.lastUpdate >= UPDATE_EVERY_MS) {
      this.lastUpdate = now
      this.handle(this.game.update(s.dayKey, now))
      this.viewDirty = true
    }
    // Vue poussée au plus une fois par seconde, et seulement si quelque chose a bougé.
    if (this.viewDirty) {
      this.viewDirty = false
      this.out.view(this.view())
      if (now - this.lastSave >= SAVE_EVERY_MS) this.save()
    }
  }

  /** À appeler aussi à la fermeture (avant le flush du store). */
  save(): void {
    this.lastSave = Date.now()
    this.out.save(this.game.state)
  }

  private changed(appearance: boolean): void {
    this.save()
    if (appearance) this.out.appearance(this.appearance())
    this.out.view(this.view())
  }

  private handle(events: GameEvent[]): void {
    if (events.length === 0) return
    let appearance = false
    for (const e of events) {
      switch (e.type) {
        case 'level-up':
          this.out.react('happy')
          this.out.fx({ kind: 'level-up', level: e.level })
          this.out.notify(`Level ${e.level}!`, `Your pet is getting stronger. +${e.amber} amber.`)
          break
        case 'evolved':
          appearance = true
          this.out.react('happy')
          this.out.fx({ kind: 'evolve', stage: e.stage.stage })
          this.out.notify(`Your pet evolved: ${e.stage.name}!`, `${e.stage.hours} hours of real coding. Impressive.`)
          break
        case 'achievement':
          this.out.react('happy')
          this.out.fx({ kind: 'achievement', reward: e.reward })
          this.out.notify(`Achievement: ${e.name}`, `${e.description}. +${e.reward} coins, +${e.amber} amber.`)
          break
        case 'streak-bonus':
          this.out.fx({ kind: 'streak', days: e.streak })
          this.out.notify(
            `${e.streak}-day streak`,
            `Today counts! +${e.coins} coins, +${e.amber} amber. (${formatDuration(15 * 60)} of coding keeps the streak alive.)`
          )
          break
      }
    }
    this.changed(appearance)
  }
}
