// Mises à jour automatiques : cherche une nouvelle version publiée sur GitHub, la télécharge en
// tâche de fond, puis l'installe quand on quitte Devpet (ou tout de suite, si on le demande).
// Aucun module Electron ici : electron-updater est injecté, ce qui rend le tout testable.
//
// Une version n'existe pour les joueurs qu'une fois PUBLIÉE (voir CONTRIBUTING.md) : accepter un
// changement dans le code n'envoie rien à personne.
import type { UpdateView } from '@shared/ipc'

/** La partie d'electron-updater dont on se sert. */
export interface UpdateEngine {
  autoDownload: boolean
  autoInstallOnAppQuit: boolean
  on(event: 'update-available' | 'update-downloaded', listener: (info: { version: string }) => void): unknown
  on(event: 'update-not-available', listener: () => void): unknown
  on(event: 'error', listener: (err: Error) => void): unknown
  checkForUpdates(): Promise<unknown>
  quitAndInstall(isSilent: boolean, isForceRunAfter: boolean): void
}

export interface UpdaterDeps {
  version: string
  /** null : app non installée (mode dev), rien à mettre à jour. */
  engine: UpdateEngine | null
  auto: { get(): boolean; set(on: boolean): void }
  onView(view: UpdateView): void
  /** Une nouvelle version est prête à être installée. */
  onReady(version: string): void
}

/** Laisse l'app démarrer tranquillement avant d'aller sur le réseau. */
export const FIRST_CHECK_MS = 30_000
export const CHECK_EVERY_MS = 6 * 3_600_000

export class Updater {
  private state: UpdateView['state'] = 'idle'
  private next: string | null = null
  private first: ReturnType<typeof setTimeout> | null = null
  private timer: ReturnType<typeof setInterval> | null = null

  constructor(private readonly deps: UpdaterDeps) {
    const { engine } = deps
    if (!engine) {
      this.state = 'unavailable'
      return
    }
    engine.autoDownload = true
    engine.autoInstallOnAppQuit = true
    engine.on('update-available', ({ version }) => this.set('downloading', version))
    engine.on('update-not-available', () => this.set('current'))
    engine.on('update-downloaded', ({ version }) => {
      this.set('ready', version)
      this.stop() // rien de plus à chercher avant le redémarrage
      deps.onReady(version)
    })
    engine.on('error', () => this.set('error'))
  }

  view(): UpdateView {
    return { version: this.deps.version, state: this.state, next: this.next, auto: this.deps.auto.get() }
  }

  start(): void {
    this.stop()
    if (!this.deps.engine || !this.deps.auto.get() || this.state === 'ready') return
    this.first = setTimeout(() => void this.check(), FIRST_CHECK_MS)
    this.timer = setInterval(() => void this.check(), CHECK_EVERY_MS)
  }

  stop(): void {
    if (this.first) clearTimeout(this.first)
    if (this.timer) clearInterval(this.timer)
    this.first = this.timer = null
  }

  setAuto(on: boolean): void {
    this.deps.auto.set(on)
    if (on) this.start()
    else this.stop()
    this.emit()
  }

  async check(): Promise<void> {
    const { engine } = this.deps
    if (!engine || this.state === 'checking' || this.state === 'downloading' || this.state === 'ready') return
    this.set('checking')
    try {
      await engine.checkForUpdates()
    } catch {
      this.set('error') // hors ligne, aucune version publiée… : on réessaiera
    }
  }

  install(): void {
    // Silencieux, puis relance l'app : les données (%APPDATA%) ne sont pas touchées.
    if (this.state === 'ready') this.deps.engine?.quitAndInstall(true, true)
  }

  private set(state: UpdateView['state'], next: string | null = null): void {
    // Une erreur tardive n'efface pas une mise à jour déjà téléchargée.
    if (this.state === 'ready') return
    this.state = state
    this.next = next
    this.emit()
  }

  private emit(): void {
    this.deps.onView(this.view())
  }
}
