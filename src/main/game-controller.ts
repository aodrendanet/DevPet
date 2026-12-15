// Relie la partie (game/game.ts, pure) au reste de l'app : gains venant du tracker, sauvegarde
// (game.json), notifications, apparence du pet, fenêtre de stats.
import type { LiveStatus } from '@shared/activity'
import type { ChestResult, GameView, PetAppearance, PetFx } from '@shared/game'
import type { Cue } from '@game/chatter'
import { DEFAULT_NAME } from '@game/profile'
import type { Slot } from '@shared/ipc'
import type { PetReaction } from '@shared/mood'
import { formatDuration } from '@shared/format'
import { FOCUS_OPTIONS, Game, type GameEvent, type GameState } from '@game/game'
import { SLOTS } from '@game/shop'
import { FocusTimer } from './focus-timer'
import type { Tracker } from '@tracker/tracker'

export interface GameOutput {
  save(state: GameState): void
  appearance(a: PetAppearance): void
  react(r: PetReaction): void
  /** Effet de récompense au-dessus du pet. */
  fx(fx: PetFx): void
  notify(title: string, body: string): void
  /** Occasion de dire quelque chose (le pet décide s'il parle). */
  cue(cue: Cue): void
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
  /** Secondes de code validées depuis le lancement (mesure des sessions de concentration). */
  private codedSeconds = 0
  private readonly focus = new FocusTimer(
    () => this.codedSeconds,
    (minutes, focused) => this.focusEnded(minutes, focused)
  )

  constructor(
    tracker: Tracker,
    state: GameState,
    private readonly out: GameOutput,
    /** Un dossier de projet est-il suivi ? (quêtes de sauvegardes, lignes, commits) */
    private readonly hasProject: () => boolean
  ) {
    this.game = new Game(state, tracker.data.days)
    const status = tracker.status()
    this.dayKey = status.dayKey
    this.handle(this.game.update(this.dayKey, Date.now(), hasProject()))

    tracker.onCredit((c) => {
      // Le temps compte pour la concentration même quand le plafond horaire de points est atteint.
      if (c.source === 'time') {
        this.codedSeconds += c.amount
        this.viewDirty = true
        this.handle(this.game.coded(c.amount))
      }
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
    const view = this.game.view(this.dayKey)
    return { ...view, focus: { ...view.focus, running: this.focus.running } }
  }

  /** Nom à afficher (notifications, menu). */
  get petName(): string {
    return this.game.state.petName || DEFAULT_NAME
  }

  setPetName(name: unknown): GameView {
    this.game.setPetName(name)
    this.changed(false)
    return this.view()
  }

  setVibe(vibe: unknown): GameView {
    this.game.setVibe(vibe)
    this.changed(false)
    return this.view()
  }

  plant(pot: number, id: string): { ok: boolean; reason?: string } {
    const result = this.game.plant(pot, id)
    if (result.ok) this.changed(false)
    return result
  }

  harvest(pot: number): { name: string; first: boolean } | null {
    const result = this.game.harvest(pot)
    if (result) {
      this.handle(this.game.update(this.dayKey, Date.now(), this.hasProject()))
      this.changed(false)
      this.out.cue('harvest')
    }
    return result
  }

  submitScore(score: number): boolean {
    const record = this.game.submitScore(score, this.dayKey)
    this.handle(this.game.update(this.dayKey, Date.now(), this.hasProject()))
    this.changed(false)
    return record
  }

  /** Caresse sur le bureau (sauvegardée avec le reste, pas d'écriture à chaque clic). */
  petted(): void {
    this.game.cuddle()
    this.viewDirty = true
    this.out.cue('petted')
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

  buyFurniture(id: string): { ok: boolean; reason?: string } {
    const result = this.game.buyFurniture(id)
    if (result.ok) this.changed(false)
    return result
  }

  setRoom(layout: unknown): GameView {
    this.game.setRoom(layout)
    this.changed(false)
    return this.view()
  }

  /** Lance une session de concentration de `minutes`, ou arrête celle en cours (null). */
  setFocus(minutes: number | null): GameView {
    if (minutes === null) this.focus.stop()
    else if (FOCUS_OPTIONS.some((o) => o.minutes === minutes)) this.focus.start(minutes)
    const view = this.view()
    this.out.view(view)
    return view
  }

  private focusEnded(minutes: number, focused: boolean): void {
    if (focused) {
      const reward = this.game.completeFocus(minutes)
      this.out.react('happy')
      this.out.fx({ kind: 'quest', reward })
      this.out.notify('Focus session complete', `${minutes} minutes of real work. +${reward} coins. Time for a break!`)
    } else {
      this.out.notify('Focus session over', 'You coded less than half of the time, so no reward for this one.')
    }
    this.changed(false)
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
      this.handle(this.game.update(s.dayKey, now, this.hasProject()))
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
          this.out.notify(`Level ${e.level}!`, `${this.petName} is getting stronger. +${e.amber} amber.`)
          break
        case 'evolved':
          appearance = true
          this.out.react('happy')
          this.out.fx({ kind: 'evolve', stage: e.stage.stage })
          this.out.notify(`${this.petName} evolved: ${e.stage.name}!`, `${e.stage.hours} hours of real coding. Impressive.`)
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
            `Today counts! +${e.coins} coins, +${e.amber} amber${e.seed ? `, and a ${e.seed} seed for the garden` : ''}. (${formatDuration(15 * 60)} of coding keeps the streak alive.)`
          )
          break
        case 'quest':
          this.out.react('happy')
          this.out.fx({ kind: 'quest', reward: e.reward })
          this.out.notify(
            e.last ? 'All daily quests done!' : 'Quest done',
            `${e.name}. +${e.reward} coins${e.seed ? ` and a ${e.seed} seed` : ''}.`
          )
          break
        case 'bloom':
          this.out.react('happy')
          this.out.fx({ kind: 'bloom' })
          this.out.notify(`Your ${e.name} is in bloom`, 'Pick it in the garden to put it in the room.')
          this.out.cue('bloom')
          break
      }
    }
    this.changed(appearance)
  }
}
