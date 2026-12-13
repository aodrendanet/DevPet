// Le tracker : relie les collecteurs (app au premier plan, clavier/souris, fichiers, git) aux
// règles pures (Session, InputFilter, SaveFilter, ProgressLedger) et au journal (ActivityLog).
//
// Il n'importe PAS Electron : les collecteurs lui sont injectés (`TrackerDeps`). En production,
// main/index.ts lui passe les vrais (koffi, uiohook, fs.watch, simple-git) ; les tests lui
// passent des faux et pilotent le temps à la main.
//
// Rythme : un tick par seconde (une requête Win32 + quelques additions). Tout le reste est
// événementiel : frappes, écritures de fichiers. Git est appelé 5 s après une sauvegarde
// (lignes) et toutes les 60 s pendant que tu codes (commits). Le hook clavier/souris ne tourne
// que lorsqu'une app de code est au premier plan.
import type { LiveStatus, TrackingState } from '@shared/activity'
import type { TrackingSettings } from '@shared/types'
import { type ActivityData, ActivityLog } from './activity-log'
import { AppMatcher, type CodeApp } from './app-matcher'
import { dayKey } from './day'
import type { ForegroundSource } from './foreground'
import { type InputEvent, InputFilter } from './input-filter'
import { languageOf } from './languages'
import type { LinesDelta } from './numstat'
import { type ProgressSource, ProgressLedger } from './progress'
import { SaveFilter } from './save-filter'
import { DEFAULT_SESSION_RULES, Session } from './session'

/** Ce dont le tracker a besoin d'un dépôt git (implémenté par GitRepo). */
export interface RepoLike {
  readonly root: string
  linesDelta(): Promise<LinesDelta>
  newCommits(sinceMs: number): Promise<{ count: number; newestMs: number }>
}

export interface TrackerDeps {
  /** null si indisponible sur cette plateforme (l'erreur est dans `foregroundError`). */
  foreground: ForegroundSource | null
  foregroundError?: string
  createInputMonitor(onEvent: (e: InputEvent) => void): { start(): void; stop(): void }
  createWatcher(
    onFileWritten: (path: string, folder: string) => void,
    onError: (folder: string, message: string) => void
  ): { setFolders(folders: readonly string[]): void; close(): void }
  openRepo(folder: string): Promise<RepoLike | null>
  /** Persistance (débouncée côté store). */
  save(data: ActivityData): void
  now?: () => number
}

/** Un gain de progrès, pour la couche jeu (Phase 4). */
export interface Credit {
  source: ProgressSource
  /** Unités brutes : secondes, sauvegardes, lignes, commits. */
  amount: number
  /** Points accordés après plafonds anti-triche (peut être 0). */
  points: number
  at: number
}

export const TRACKER_TIMING = {
  tickMs: 1_000,
  /** Le langage "en cours" = celui du dernier fichier sauvegardé, pendant ce délai. */
  languageTtlMs: 15 * 60_000,
  /** Attente après la dernière sauvegarde avant de demander le diff à git (rafales de saves). */
  linesDebounceMs: 5_000,
  commitPollMs: 60_000,
  /** Les commits faits pendant que Devpet était fermé comptent, mais pas plus vieux que ça. */
  commitLookbackMs: 24 * 3_600_000,
  persistEveryMs: 30_000,
  /**
   * Le hook clavier/souris ne tourne QUE quand une app de code est au premier plan (le reste du
   * temps : zéro coût, et Devpet ne voit même pas tes frappes ailleurs). On l'arrête après ce
   * délai hors app de code, pour ne pas le relancer à chaque alt-tab.
   */
  inputGraceMs: 30_000
} as const

export class Tracker {
  private readonly now: () => number
  private matcher = new AppMatcher([])
  private readonly session = new Session()
  private readonly filter = new InputFilter()
  private readonly saveFilter = new SaveFilter()
  private readonly ledger: ProgressLedger
  private readonly log: ActivityLog

  private readonly input: { start(): void; stop(): void }
  private readonly watcher: { setFolders(folders: readonly string[]): void; close(): void }

  private paused = true
  private started = false
  private inputRunning = false
  private interval: ReturnType<typeof setInterval> | null = null

  private app: CodeApp | null = null
  private state: TrackingState = 'paused'
  private language: { name: string; at: number } | null = null
  private inputError: string | null = null
  private readonly watchErrors = new Map<string, string>()

  /** Dossier suivi → dépôt (null = pas un dépôt git ; absent = ouverture en cours). */
  private readonly repos = new Map<string, RepoLike | null>()
  private folders: readonly string[] = []
  private readonly linesTimers = new Map<string, ReturnType<typeof setTimeout>>()
  private lastCommitPoll = -Infinity
  private commitPollRunning = false
  private lastPersist: number

  private readonly statusListeners = new Set<(s: LiveStatus) => void>()
  private readonly creditListeners = new Set<(c: Credit) => void>()

  constructor(
    private readonly deps: TrackerDeps,
    readonly data: ActivityData
  ) {
    this.now = deps.now ?? Date.now
    this.log = new ActivityLog(data)
    this.ledger = new ProgressLedger(data.progressHour)
    this.input = deps.createInputMonitor((e) => this.handleInput(e))
    this.watcher = deps.createWatcher(
      (path, folder) => this.handleFileWritten(path, folder),
      (folder, message) => this.watchErrors.set(folder, message)
    )
    this.lastPersist = this.now()
  }

  // ─── Cycle de vie ──────────────────────────────────────────────────────────────────────────

  /** Démarre le tick à 1 Hz. `paused` = état initial (config). */
  start(settings: TrackingSettings, paused: boolean): void {
    this.configure(settings)
    this.paused = !paused // force setPaused à appliquer l'état initial
    this.setPaused(paused)
    this.started = true
    this.interval = setInterval(() => this.tick(), TRACKER_TIMING.tickMs)
  }

  stop(): void {
    if (this.interval) clearInterval(this.interval)
    this.interval = null
    for (const t of this.linesTimers.values()) clearTimeout(t)
    this.linesTimers.clear()
    this.setInputRunning(false)
    this.watcher.close()
    this.persist()
    this.started = false
  }

  /** Applique les réglages (apps, dossiers, délai d'inactivité) à chaud. */
  configure(settings: TrackingSettings): void {
    this.matcher = new AppMatcher(settings.apps)
    this.session.setRules({ ...DEFAULT_SESSION_RULES, idleTimeoutMs: settings.idleTimeoutMinutes * 60_000 })
    this.folders = [...settings.folders]
    this.watcher.setFolders(this.folders)
    for (const folder of [...this.repos.keys()]) if (!this.folders.includes(folder)) this.repos.delete(folder)
    for (const folder of [...this.watchErrors.keys()]) if (!this.folders.includes(folder)) this.watchErrors.delete(folder)
    for (const folder of this.folders) if (!this.repos.has(folder)) void this.openRepo(folder)
  }

  setPaused(paused: boolean): void {
    if (paused === this.paused) return
    this.paused = paused
    // Pause = on n'écoute plus RIEN : le hook clavier/souris est arrêté, pas juste ignoré.
    // (À la reprise, c'est le tick qui le relance si une app de code est au premier plan.)
    if (paused) {
      this.setInputRunning(false)
      this.session.resetActivity()
      this.filter.reset()
    } else {
      // Reprise après une pause manuelle : les commits faits pendant la pause ne comptent pas.
      // (Au démarrage, `started` est faux : les commits faits app fermée comptent, sur 24 h max.)
      if (this.started) {
        const t = this.now()
        for (const repo of this.uniqueRepos()) this.data.commitCursor[repo.root] = t
      }
    }
    this.tick()
  }

  /** Mise en veille / verrouillage : il faudra une nouvelle frappe pour reprendre. */
  suspend(): void {
    this.session.resetActivity()
    this.filter.reset()
  }

  onStatus(cb: (s: LiveStatus) => void): () => void {
    this.statusListeners.add(cb)
    return () => this.statusListeners.delete(cb)
  }

  onCredit(cb: (c: Credit) => void): () => void {
    this.creditListeners.add(cb)
    return () => this.creditListeners.delete(cb)
  }

  /** Écrit l'état dans le store (le store regroupe les écritures). */
  persist(): void {
    this.data.progressHour = this.ledger.state
    this.deps.save(this.data)
    this.lastPersist = this.now()
  }

  // ─── Boucle ────────────────────────────────────────────────────────────────────────────────

  /** Un tick (public pour les tests). */
  tick(): void {
    const t = this.now()
    const date = new Date(t)

    let app: CodeApp | null = null
    if (!this.paused && this.deps.foreground) {
      try {
        app = this.matcher.match(this.deps.foreground.currentProcessPath())
      } catch {
        app = null
      }
    }
    this.app = app
    this.session.setForeground(app, t)
    this.setInputRunning(!this.paused && t - this.session.lastCodeForegroundAt <= TRACKER_TIMING.inputGraceMs)

    const result = this.session.tick(t, this.paused)
    this.state = result.state
    if (result.seconds > 0 && result.app) {
      this.log.addTime(date, result.seconds, result.app.id, this.currentLanguage(t))
      this.credit('time', result.seconds, t)
    }

    // Commits : seulement si tu as codé dans les 10 dernières minutes (sinon, pas de process git
    // toutes les minutes pour rien). Rien n'est perdu : le curseur rattrape au retour.
    const recentlyCoding = t - this.session.lastCodeForegroundAt <= 10 * 60_000
    if (!this.paused && recentlyCoding && t - this.lastCommitPoll >= TRACKER_TIMING.commitPollMs) {
      this.lastCommitPoll = t
      void this.pollCommits()
    }
    if (t - this.lastPersist >= TRACKER_TIMING.persistEveryMs) this.persist()
    this.emitStatus()
  }

  /** État en direct (aussi envoyé à chaque tick aux abonnés). */
  status(): LiveStatus {
    const t = this.now()
    const date = new Date(t)
    const foldersWithoutGit = this.folders.filter((f) => this.repos.get(f) === null)
    return {
      state: this.state,
      appName: this.app?.name ?? null,
      language: this.state === 'coding' ? this.currentLanguage(t) : null,
      sessionSeconds: this.log.currentSession(date),
      dayKey: dayKey(date),
      today: this.log.day(date),
      foldersWithoutGit,
      error: this.deps.foregroundError ?? this.inputError ?? [...this.watchErrors.values()][0] ?? null
    }
  }

  // ─── Événements des collecteurs ────────────────────────────────────────────────────────────

  /** Événement clavier/souris anonymisé (public pour les tests). */
  handleInput(e: InputEvent): void {
    if (this.paused) return
    const verdict = this.filter.judge(e)
    if (verdict === null) return
    this.session.onInput(verdict, e.t)
    // On ne compte que les entrées humaines faites dans une app de code (pas dans le navigateur).
    if (verdict === 'counted' && this.app && e.kind !== 'wheel') this.log.addInput(new Date(e.t), e.kind)
  }

  /** Un fichier de code vient d'être écrit dans un dossier suivi (public pour les tests). */
  handleFileWritten(path: string, folder: string): void {
    if (this.paused) return
    const t = this.now()
    if (this.saveFilter.judge(path, t, this.session.lastCodeForegroundAt) !== 'counted') return
    const lang = languageOf(path)
    if (lang) this.language = { name: lang, at: t }
    this.log.addSave(new Date(t))
    this.credit('save', 1, t)
    this.scheduleLines(folder)
  }

  // ─── Interne ───────────────────────────────────────────────────────────────────────────────

  private setInputRunning(run: boolean): void {
    if (run === this.inputRunning) return
    if (run) {
      try {
        this.input.start()
        this.inputRunning = true
        this.inputError = null
      } catch (err) {
        // On réessaiera au prochain tick ; l'erreur s'affiche dans la fenêtre de stats.
        this.inputError = `Keyboard/mouse hook unavailable: ${err instanceof Error ? err.message : String(err)}`
      }
    } else {
      this.input.stop()
      this.inputRunning = false
      // Les rythmes/touches en cours n'ont plus de sens après une coupure.
      this.filter.reset()
    }
  }

  private currentLanguage(t: number): string | null {
    return this.language && t - this.language.at <= TRACKER_TIMING.languageTtlMs ? this.language.name : null
  }

  private credit(source: ProgressSource, amount: number, t: number): void {
    const date = new Date(t)
    const points = this.ledger.award(source, amount, date)
    this.log.addPoints(date, points)
    const c: Credit = { source, amount, points, at: t }
    for (const cb of this.creditListeners) cb(c)
  }

  private emitStatus(): void {
    if (this.statusListeners.size === 0) return
    const s = this.status()
    for (const cb of this.statusListeners) cb(s)
  }

  private async openRepo(folder: string): Promise<void> {
    const repo = await this.deps.openRepo(folder).catch(() => null)
    if (!this.folders.includes(folder)) return // retiré entre-temps
    // Deux dossiers suivis dans le même dépôt → une seule instance (sinon lignes comptées 2 fois).
    const same = repo ? this.uniqueRepos().find((r) => r.root === repo.root) : undefined
    this.repos.set(folder, same ?? repo)
    // Dépôt jamais vu : l'historique existant n'est pas un gain, on compte à partir de maintenant
    // (dès l'ouverture, pour ne pas rater un commit fait avant le premier sondage).
    if (repo && this.data.commitCursor[repo.root] === undefined) this.data.commitCursor[repo.root] = this.now()
  }

  private uniqueRepos(): RepoLike[] {
    const out: RepoLike[] = []
    for (const r of this.repos.values()) if (r && !out.includes(r)) out.push(r)
    return out
  }

  private scheduleLines(folder: string): void {
    const repo = this.repos.get(folder)
    if (!repo) return
    const previous = this.linesTimers.get(repo.root)
    if (previous) clearTimeout(previous)
    this.linesTimers.set(
      repo.root,
      setTimeout(() => {
        this.linesTimers.delete(repo.root)
        repo
          .linesDelta()
          .then((d) => {
            if (this.paused || d.added + d.removed === 0) return
            const t = this.now()
            this.log.addLines(new Date(t), d.added, d.removed)
            this.credit('lines', d.added + d.removed, t)
          })
          .catch(() => undefined)
      }, TRACKER_TIMING.linesDebounceMs)
    )
  }

  /** Public pour les tests (sinon appelé par le tick toutes les 60 s). */
  async pollCommits(): Promise<void> {
    if (this.commitPollRunning) return
    this.commitPollRunning = true
    try {
      for (const repo of this.uniqueRepos()) {
        const t = this.now()
        const cursor = this.data.commitCursor[repo.root]
        if (cursor === undefined) {
          // Premier passage sur ce dépôt : l'historique existant n'est pas un gain.
          this.data.commitCursor[repo.root] = t
          continue
        }
        const since = Math.max(cursor, t - TRACKER_TIMING.commitLookbackMs)
        const { count, newestMs } = await repo.newCommits(since)
        if (this.paused) return
        this.data.commitCursor[repo.root] = Math.max(cursor, newestMs)
        if (count > 0) {
          this.log.addCommits(new Date(t), count)
          this.credit('commit', count, t)
        }
      }
    } catch {
      // git indisponible / dépôt verrouillé : on réessaiera au prochain passage.
    } finally {
      this.commitPollRunning = false
    }
  }
}
