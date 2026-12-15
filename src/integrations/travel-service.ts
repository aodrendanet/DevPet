// Voyages du pet entre amis : lancé hors de l'écran, il atterrit sur celui d'un ami.
// Aucun module Electron ici ; le serveur et le bureau (fenêtres) sont injectés.
//
// Le serveur garde UN voyage par pet : flying → landed → returning → home.
//  - Je lance : `throwPet`, puis on attend que l'ami confirme l'atterrissage. Pas de réponse en
//    quelques secondes (PC éteint, pet masqué…) : le pet revient en rebondissant.
//  - Un ami me lance le sien : on confirme d'abord au serveur, et on ne montre le visiteur que
//    s'il a accepté. Un pet n'est donc jamais à deux endroits.
//
// Direct : le serveur prévient d'un changement (Realtime). Le message ne sert que de sonnette, on
// relit toujours l'état par `visits()`. La connexion n'est ouverte que si mon bureau accepte les
// visites ou que mon pet est en voyage ; une relecture lente rattrape un message perdu.
import { type Arrival, type Launch, type Person, type TravelView, opposite } from '@shared/travel'
import { friendlyError, isMissing } from './friends-service'

export interface VisitRow {
  trip: number
  owner: string
  host: string
  /** L'autre joueur. */
  username: string
  state: 'flying' | 'landed' | 'returning'
  launch: Launch
  /** Secondes depuis le lancer ou l'atterrissage. */
  age: number
}

/** De quoi dessiner le pet d'un ami. */
export interface VisitorLook {
  petName: string
  stage: number
  cosmetics: string[]
  aura: string | null
  trail: string | null
}

export interface Visitor extends VisitorLook {
  ownerId: string
  username: string
  arrival: Omit<Arrival, 'say'>
}

export interface TravelBackend {
  setDesk(userId: string, open: boolean): Promise<void>
  /** Amis (sans moi) dont le bureau accepte les lancers. */
  desks(userId: string): Promise<Person[]>
  throwPet(hostId: string, launch: Launch): Promise<number>
  land(ownerId: string, trip: number): Promise<boolean>
  returnPet(ownerId: string, trip: number, launch: Launch): Promise<void>
  /** null : le voyage en cours, quel qu'il soit. */
  recall(trip: number | null): Promise<void>
  visits(): Promise<VisitRow[]>
  look(ownerId: string): Promise<VisitorLook>
  /** Prévient à chaque changement d'un voyage qui me concerne (et à chaque reconnexion). */
  watch(userId: string, onChange: () => void): () => void
}

export type HomeReason =
  /** L'ami l'a relancé. */
  | 'returned'
  /** Rappelé, ou séjour terminé. */
  | 'recalled'
  /** Personne ne l'a attrapé. */
  | 'away'
  /** Refusé par le serveur (bureau fermé, déjà un visiteur, trop de lancers…). */
  | 'refused'

export interface TravelDeps {
  backend: TravelBackend | null
  /** Réglages gardés d'un lancement à l'autre. */
  settings: {
    deskOpen: boolean
    target: Person | null
    save(patch: { deskOpen?: boolean; target?: Person | null }): void
  }
  /** Mon bureau peut-il montrer un visiteur maintenant (pet affiché, quelqu'un devant le PC) ? */
  canReceive(): boolean
  /** Mon pet rentre : à faire réapparaître. */
  petHome(arrival: Omit<Arrival, 'say'>, reason: HomeReason, username: string, message?: string): void
  petLanded(username: string): void
  visitorArrives(visitor: Visitor): void
  /** Le visiteur est parti ailleurs : à faire sortir. `now` : sans animation. */
  visitorLeaves(now: boolean): void
  onView(view: TravelView): void
  now?(): number
}

/** Durée d'un séjour. */
export const STAY_MS = 10 * 60_000
/** Sans confirmation d'atterrissage, le pet revient. */
export const CATCH_MS = 6_000
/** Relectures pendant le vol, au cas où le direct ne marche pas. */
const FLIGHT_CHECKS = [1_200, 2_500, 4_200]
/** Relecture lente pendant un séjour. */
export const STAY_CHECK_MS = 20_000
/** Liste des amis qui acceptent les lancers : relue au plus à ce rythme. */
const DESKS_FRESH_MS = 30_000

interface Away {
  host: Person
  launch: Launch
  /** null : le serveur n'a pas encore répondu. */
  trip: number | null
  landed: boolean
  until: number
}

export class TravelService {
  private me: Person | null = null
  private available = true
  private candidates: Person[] = []
  private desksAt = 0
  private away: Away | null = null
  private visitor: { ownerId: string; trip: number; username: string; petName: string } | null = null
  /** Voyages dont je me suis déjà occupé : une relecture en retard ne doit pas les rejouer. */
  private readonly done = new Set<string>()
  private unwatch: (() => void) | null = null
  private timers: Array<ReturnType<typeof setTimeout>> = []
  private stayTimer: ReturnType<typeof setInterval> | null = null
  private refreshing = false
  private again = false

  constructor(private readonly deps: TravelDeps) {}

  private get now(): number {
    return (this.deps.now ?? Date.now)()
  }

  get isAway(): boolean {
    return this.away !== null
  }

  /** Un lancer contre le bord fait-il sortir le pet ? */
  get armed(): boolean {
    const { target } = this.deps.settings
    return this.ready && this.away === null && target !== null && this.candidates.some((c) => c.userId === target.userId)
  }

  private get ready(): boolean {
    return this.deps.backend !== null && this.me !== null && this.available
  }

  view(): TravelView {
    const { deskOpen, target } = this.deps.settings
    return {
      available: this.ready,
      deskOpen,
      target,
      candidates: this.candidates,
      away: this.away && { username: this.away.host.username, landed: this.away.landed, until: this.away.until },
      visitor: this.visitor && { username: this.visitor.username, petName: this.visitor.petName }
    }
  }

  /** Connexion, déconnexion, changement de compte (appelé à chaque changement d'état du compte). */
  async setUser(me: Person | null): Promise<void> {
    if (me?.userId === this.me?.userId) return
    this.reset()
    this.me = me
    this.emit()
    const { backend, settings } = this.deps
    if (!backend || !me) return
    try {
      // L'app vient de démarrer : mon pet est ici, quoi qu'en dise un voyage resté ouvert.
      await backend.recall(null)
      if (settings.deskOpen) await backend.setDesk(me.userId, true)
      await this.loadDesks()
    } catch (err) {
      this.failed(err)
    }
    if (this.me !== me) return
    this.connect()
    await this.refresh()
    this.emit()
  }

  /** Avant une déconnexion volontaire : tout le monde rentre, et mon bureau se ferme côté serveur. */
  async leave(): Promise<void> {
    const { backend, settings } = this.deps
    if (!backend || !this.me) return
    const id = this.me.userId
    this.callBack()
    this.sendHome()
    if (settings.deskOpen) await backend.setDesk(id, false).catch(() => {})
  }

  stop(): void {
    this.clearTimers()
    this.unwatch?.()
    this.unwatch = null
  }

  async setDeskOpen(open: boolean): Promise<{ ok: true } | { ok: false; error: string }> {
    const { backend, settings } = this.deps
    if (!backend || !this.me) return { ok: false, error: 'Not signed in.' }
    try {
      await backend.setDesk(this.me.userId, open)
      this.available = true
      settings.save({ deskOpen: open })
      if (!open) this.sendHome()
      this.connect()
      this.emit()
      return { ok: true }
    } catch (err) {
      this.failed(err)
      return { ok: false, error: friendlyError(err) }
    }
  }

  setTarget(userId: string | null): void {
    this.deps.settings.save({ target: this.candidates.find((c) => c.userId === userId) ?? null })
    this.emit()
  }

  /** Relit la liste des amis qui acceptent les lancers (au plus toutes les 30 s). */
  async refreshDesks(): Promise<void> {
    if (!this.deps.backend || !this.me || this.now - this.desksAt < DESKS_FRESH_MS) return
    try {
      await this.loadDesks()
    } catch (err) {
      this.failed(err)
    }
    this.emit()
  }

  private async loadDesks(): Promise<void> {
    const me = this.me!
    this.desksAt = this.now
    const list = await this.deps.backend!.desks(me.userId)
    if (this.me !== me) return
    this.available = true
    this.candidates = list.sort((a, b) => a.username.localeCompare(b.username))
  }

  // ─── Mon pet ───────────────────────────────────────────────────────────────────────────────

  /** Mon pet vient de sortir de l'écran. */
  async throwPet(launch: Launch): Promise<void> {
    const { backend, settings } = this.deps
    const host = settings.target
    if (!backend || !host || !this.armed) {
      this.deps.petHome(bounce(launch), 'refused', host?.username ?? '')
      return
    }
    const away: Away = { host, launch, trip: null, landed: false, until: this.now + CATCH_MS }
    this.away = away
    this.connect()
    this.emit()
    try {
      away.trip = await backend.throwPet(host.userId, launch)
    } catch (err) {
      if (this.away !== away) return
      this.desksAt = 0 // la liste n'est peut-être plus à jour
      return this.home(bounce(launch), 'refused', friendlyError(err))
    }
    if (this.away !== away) {
      // Rappelé pendant l'envoi : le voyage ne doit pas continuer sans nous.
      void backend.recall(away.trip).catch(() => {})
      return
    }
    for (const ms of FLIGHT_CHECKS) this.after(ms, () => void this.refresh())
    this.after(CATCH_MS, () => {
      if (this.away === away && !away.landed) this.home(bounce(launch), 'away')
    })
    void this.refresh()
  }

  /** Rappelle mon pet. */
  callBack(): void {
    if (this.away) this.home({ from: this.away.launch.side, speed: 900, lift: -500, height: 0.6 }, 'recalled')
  }

  private home(arrival: Omit<Arrival, 'say'>, reason: HomeReason, message?: string): void {
    const away = this.away
    if (!away) return
    this.away = null
    this.clearTimers()
    if (away.trip !== null) this.done.add(key(this.me?.userId, away.trip))
    if (away.trip !== null) void this.deps.backend?.recall(away.trip).catch(() => {})
    this.deps.petHome(arrival, reason, away.host.username, message)
    this.connect()
    this.emit()
  }

  // ─── Le pet d'un ami chez moi ──────────────────────────────────────────────────────────────

  /** Le visiteur vient de sortir de mon écran : il repart vers chez lui. */
  returnVisitor(launch: Launch): void {
    const v = this.visitor
    if (!v) return
    this.forgetVisitor()
    this.deps.visitorLeaves(true)
    void this.deps.backend?.returnPet(v.ownerId, v.trip, launch).catch(() => {})
    this.emit()
  }

  /** Renvoie le visiteur chez lui, sans le lancer. */
  sendHome(): void {
    const v = this.visitor
    if (!v) return
    this.forgetVisitor()
    this.deps.visitorLeaves(false)
    void this.deps.backend?.returnPet(v.ownerId, v.trip, { side: 'right', speed: 900, lift: -500, height: 0.6 }).catch(() => {})
    this.emit()
  }

  private forgetVisitor(): void {
    if (this.visitor) this.done.add(key(this.visitor.ownerId, this.visitor.trip))
    this.visitor = null
    this.watchStay()
  }

  // ─── Relecture de l'état du serveur ────────────────────────────────────────────────────────

  /** Une seule relecture à la fois ; une demande pendant ce temps en relance une. */
  async refresh(): Promise<void> {
    if (this.refreshing) {
      this.again = true
      return
    }
    this.refreshing = true
    try {
      do {
        this.again = false
        await this.read()
      } while (this.again)
    } catch {
      // Hors ligne : la relecture suivante (ou la reconnexion) rattrapera.
    } finally {
      this.refreshing = false
    }
  }

  private async read(): Promise<void> {
    const { backend } = this.deps
    const me = this.me
    if (!backend || !me || !this.available) return
    const rows = await backend.visits()
    if (this.me !== me) return
    this.readMine(rows.find((r) => r.owner === me.userId))
    await this.readGuest(rows.find((r) => r.host === me.userId && r.state !== 'returning'))
  }

  private readMine(row: VisitRow | undefined): void {
    const away = this.away
    if (!away || away.trip === null) return
    // Plus de trace du voyage (amitié retirée…) : il rentre. En vol, on laisse le délai décider.
    if (!row || row.trip !== away.trip) {
      if (away.landed) this.callBack()
      return
    }
    if (row.state === 'returning') {
      const { side, speed, lift, height } = row.launch
      return this.home({ from: opposite(side), speed, lift, height }, 'returned')
    }
    if (row.state === 'landed' && !away.landed) {
      away.landed = true
      this.clearTimers()
      const left = Math.max(0, STAY_MS - row.age * 1000)
      away.until = this.now + left
      this.after(left, () => this.away === away && this.callBack())
      this.watchStay()
      this.deps.petLanded(away.host.username)
      this.emit()
    }
  }

  private async readGuest(row: VisitRow | undefined): Promise<void> {
    const { backend, settings } = this.deps
    const current = this.visitor
    if (current && (!row || row.owner !== current.ownerId || row.trip !== current.trip)) {
      this.forgetVisitor()
      this.deps.visitorLeaves(false)
      this.emit()
    }
    if (!row || this.visitor || this.done.has(key(row.owner, row.trip))) return
    if (!settings.deskOpen || !this.deps.canReceive()) return
    const me = this.me
    // 'landed' sans visiteur ici : l'app a redémarré pendant la visite, on le montre à nouveau.
    if (row.state === 'flying' && !(await backend!.land(row.owner, row.trip))) return
    const look = await backend!.look(row.owner).catch((): VisitorLook => ({ petName: '', stage: 1, cosmetics: [], aura: null, trail: null }))
    if (this.me !== me || !settings.deskOpen) return
    this.visitor = { ownerId: row.owner, trip: row.trip, username: row.username, petName: look.petName }
    const { side, speed, lift, height } = row.launch
    this.deps.visitorArrives({ ...look, ownerId: row.owner, username: row.username, arrival: { from: opposite(side), speed, lift, height } })
    this.watchStay()
    this.emit()
  }

  // ─── Connexion et minuteries ───────────────────────────────────────────────────────────────

  private connect(): void {
    const wanted = this.ready && (this.deps.settings.deskOpen || this.away !== null)
    if (wanted && !this.unwatch) this.unwatch = this.deps.backend!.watch(this.me!.userId, () => void this.refresh())
    else if (!wanted && this.unwatch) {
      this.unwatch()
      this.unwatch = null
    }
  }

  /** Relecture lente, seulement pendant un séjour. */
  private watchStay(): void {
    const wanted = this.visitor !== null || this.away?.landed === true
    if (wanted) this.stayTimer ??= setInterval(() => void this.refresh(), STAY_CHECK_MS)
    else if (this.stayTimer) {
      clearInterval(this.stayTimer)
      this.stayTimer = null
    }
  }

  private after(ms: number, run: () => void): void {
    this.timers.push(setTimeout(run, ms))
  }

  private clearTimers(): void {
    for (const t of this.timers) clearTimeout(t)
    this.timers = []
    if (this.stayTimer && !this.visitor) {
      clearInterval(this.stayTimer)
      this.stayTimer = null
    }
  }

  /** Compte changé ou déconnecté : on rend à chacun son bureau. */
  private reset(): void {
    if (this.away) this.home({ from: this.away.launch.side, speed: 900, lift: -500, height: 0.6 }, 'recalled')
    if (this.visitor) {
      this.forgetVisitor()
      this.deps.visitorLeaves(true)
    }
    this.stop()
    this.candidates = []
    this.desksAt = 0
    this.available = true
    this.done.clear()
  }

  private failed(err: unknown): void {
    if (isMissing(err)) this.available = false
  }

  private emit(): void {
    this.deps.onView(this.view())
  }
}

const key = (owner: string | undefined, trip: number): string => `${owner ?? ''}:${trip}`

/** Personne ne l'a attrapé : il revient par où il est parti, comme s'il avait rebondi plus loin. */
const bounce = (l: Launch): Omit<Arrival, 'say'> => ({ from: l.side, speed: Math.round(l.speed * 0.6), lift: -300, height: Math.min(l.height, 0.7) })
