import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { TrackingSettings } from '@shared/types'
import { normalizeActivity } from './activity-log'
import { DEFAULT_CODE_APPS } from './app-matcher'
import type { InputEvent } from './input-filter'
import { type Credit, type RepoLike, TRACKER_TIMING, Tracker } from './tracker'

const SETTINGS: TrackingSettings = {
  apps: DEFAULT_CODE_APPS.map((a) => ({ ...a })),
  folders: ['C:/proj'],
  idleTimeoutMinutes: 2
}

/** Un faux PC : horloge, app au premier plan, dépôt git. */
function setup() {
  let clock = new Date(2026, 5, 10, 14, 0, 0).getTime()
  let foreground: string | null = 'C:/Program Files/Microsoft VS Code/Code.exe'
  const repo: RepoLike & { delta: { added: number; removed: number }; commitTimes: number[] } = {
    root: 'C:/proj',
    delta: { added: 0, removed: 0 },
    /** Dates d'auteur des commits du dépôt. */
    commitTimes: [],
    linesDelta: vi.fn(async () => ({ ...repo.delta, topLanguage: null })),
    newCommits: vi.fn(async (since: number) => {
      const fresh = repo.commitTimes.filter((t) => t > since)
      return { count: fresh.length, newestMs: Math.max(since, ...fresh) }
    })
  }
  const input = { start: vi.fn(), stop: vi.fn() }
  const watcher = { setFolders: vi.fn(), close: vi.fn() }
  const saves: unknown[] = []
  const tracker = new Tracker(
    {
      foreground: { currentProcessPath: () => foreground },
      createInputMonitor: () => input,
      createWatcher: () => watcher,
      openRepo: async () => repo,
      save: (d) => saves.push(structuredClone(d)),
      now: () => clock
    },
    normalizeActivity(undefined)
  )
  const credits: Credit[] = []
  tracker.onCredit((c) => credits.push(c))

  /** Avance l'horloge d'une seconde et tick, `n` fois. */
  const run = (seconds: number) => {
    for (let i = 0; i < seconds; i++) {
      clock += 1000
      tracker.tick()
    }
  }
  /** Quelques frappes au rythme irrégulier d'un humain, juste AVANT l'instant présent. */
  const type = (count = 5) => {
    const gaps = [140, 310, 95, 420, 180, 260]
    let t = clock - 1500
    for (let i = 0; i < count; i++) {
      t += gaps[i % gaps.length]!
      const e: InputEvent = { kind: 'key', phase: 'down', key: 30 + (i % 20), t }
      tracker.handleInput(e)
      tracker.handleInput({ ...e, phase: 'up' })
    }
  }

  return {
    tracker,
    repo,
    input,
    watcher,
    credits,
    saves,
    run,
    type,
    setForeground: (p: string | null) => (foreground = p),
    advance: (ms: number) => (clock += ms),
    now: () => clock
  }
}

describe('Tracker', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('crédite le temps seulement quand une app de code est au 1er plan ET qu’on tape', async () => {
    const s = setup()
    s.tracker.configure(SETTINGS)
    s.tracker.setPaused(false)

    s.run(10) // VS Code au 1er plan mais aucune frappe → idle
    expect(s.tracker.status().state).toBe('idle')
    expect(s.tracker.status().today.activeSeconds).toBe(0)

    s.type()
    s.run(10)
    expect(s.tracker.status().state).toBe('coding')
    expect(s.tracker.status().today.activeSeconds).toBe(10)
    expect(s.tracker.status().today.byApp.vscode).toBe(10)
    expect(s.tracker.status().today.keys).toBe(5)

    s.setForeground('C:/Program Files/Mozilla Firefox/firefox.exe')
    s.run(5)
    expect(s.tracker.status().state).toBe('not-coding')
    s.type() // taper dans le navigateur ne compte pas
    expect(s.tracker.status().today.keys).toBe(5)
    expect(s.tracker.status().today.activeSeconds).toBe(10)
  })

  it('passe en pause auto après le délai d’inactivité', () => {
    const s = setup()
    s.tracker.configure(SETTINGS)
    s.tracker.setPaused(false)
    s.type()
    s.run(115)
    expect(s.tracker.status().state).toBe('coding')
    s.run(10)
    expect(s.tracker.status().state).toBe('idle')
    // ≈ 2 min (à la seconde près selon l'instant de la dernière frappe), puis plus rien.
    const credited = s.tracker.status().today.activeSeconds
    expect(credited).toBeGreaterThanOrEqual(118)
    expect(credited).toBeLessThanOrEqual(121)
    s.run(60)
    expect(s.tracker.status().today.activeSeconds).toBe(credited)
  })

  it('pause manuelle : hook arrêté, rien ne compte', () => {
    const s = setup()
    s.tracker.configure(SETTINGS)
    s.tracker.setPaused(false)
    expect(s.input.start).toHaveBeenCalledTimes(1)
    s.tracker.setPaused(true)
    expect(s.input.stop).toHaveBeenCalled()
    s.type()
    s.run(10)
    expect(s.tracker.status().state).toBe('paused')
    expect(s.tracker.status().today.activeSeconds).toBe(0)
    expect(s.tracker.status().today.keys).toBe(0)
  })

  it('le hook clavier/souris ne tourne que près d’une app de code', () => {
    const s = setup()
    s.setForeground('C:/Program Files/Mozilla Firefox/firefox.exe')
    s.tracker.configure(SETTINGS)
    s.tracker.setPaused(false)
    s.run(5)
    expect(s.input.start).not.toHaveBeenCalled() // navigateur : rien n'écoute

    s.setForeground('C:/Program Files/Microsoft VS Code/Code.exe')
    s.run(1)
    expect(s.input.start).toHaveBeenCalledTimes(1)

    s.setForeground('C:/Program Files/Mozilla Firefox/firefox.exe')
    s.run(TRACKER_TIMING.inputGraceMs / 1000 - 2)
    expect(s.input.stop).not.toHaveBeenCalled() // alt-tab court : on garde le hook
    s.run(5)
    expect(s.input.stop).toHaveBeenCalledTimes(1)
  })

  it('une touche maintenue ne garde pas la session active', () => {
    const s = setup()
    s.tracker.configure(SETTINGS)
    s.tracker.setPaused(false)
    s.type(1)
    // Touche maintenue : keydown répété toutes les 30 ms pendant 3 min, sans keyup.
    for (let i = 0; i < 180; i++) {
      for (let k = 0; k < 33; k++) s.tracker.handleInput({ kind: 'key', phase: 'down', key: 99, t: s.now() + k * 30 })
      s.run(1)
    }
    expect(s.tracker.status().state).toBe('idle')
    expect(s.tracker.status().today.activeSeconds).toBeLessThanOrEqual(121)
    expect(s.tracker.status().today.keys).toBe(2) // la frappe initiale + le 1er appui de la touche maintenue
  })

  it('sauvegarde → points + langage, puis lignes via git (débouncé)', async () => {
    const s = setup()
    s.tracker.configure(SETTINGS)
    await vi.advanceTimersByTimeAsync(0) // ouverture du dépôt
    s.tracker.setPaused(false)
    s.run(1)

    s.repo.delta = { added: 12, removed: 3 }
    s.tracker.handleFileWritten('C:/proj/src/player.gml', 'C:/proj')
    s.tracker.handleFileWritten('C:/proj/src/player.gml', 'C:/proj') // doublon immédiat
    expect(s.tracker.status().today.saves).toBe(1)

    s.type()
    s.run(1)
    expect(s.tracker.status().language).toBe('GML')
    expect(s.tracker.status().today.byLanguage.GML).toBe(1)

    expect(s.repo.linesDelta).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(TRACKER_TIMING.linesDebounceMs)
    expect(s.repo.linesDelta).toHaveBeenCalledTimes(1)
    expect(s.tracker.status().today.linesAdded).toBe(12)
    expect(s.tracker.status().today.linesRemoved).toBe(3)
    expect(s.credits.map((c) => c.source)).toEqual(expect.arrayContaining(['save', 'lines', 'time']))
  })

  it('une sauvegarde sans éditeur au 1er plan récemment ne compte pas', () => {
    const s = setup()
    s.setForeground('C:/Windows/explorer.exe')
    s.tracker.configure(SETTINGS)
    s.tracker.setPaused(false)
    s.run(1)
    s.tracker.handleFileWritten('C:/proj/a.ts', 'C:/proj')
    expect(s.tracker.status().today.saves).toBe(0)
  })

  it('commits : l’historique existant ne compte pas, les nouveaux oui', async () => {
    const s = setup()
    s.tracker.configure(SETTINGS)
    await vi.advanceTimersByTimeAsync(0)
    s.tracker.setPaused(false)

    // Historique existant (y compris des commits d'il y a 1 h, avant le tout premier lancement).
    s.repo.commitTimes = Array.from({ length: 40 }, (_, i) => s.now() - 3_600_000 - i * 60_000)
    await s.tracker.pollCommits() // 1er passage : initialise le curseur
    expect(s.tracker.status().today.commits).toBe(0)

    s.advance(60_000)
    s.repo.commitTimes.push(s.now() - 30_000, s.now() - 10_000)
    await s.tracker.pollCommits()
    expect(s.tracker.status().today.commits).toBe(2)
    await s.tracker.pollCommits() // pas recomptés
    expect(s.tracker.status().today.commits).toBe(2)
    const commitCredit = s.credits.find((c) => c.source === 'commit')
    expect(commitCredit?.points).toBe(30)
  })

  it('persiste périodiquement (avec l’état des plafonds horaires)', () => {
    const s = setup()
    s.tracker.configure(SETTINGS)
    s.tracker.setPaused(false)
    s.type()
    s.run(TRACKER_TIMING.persistEveryMs / 1000)
    expect(s.saves.length).toBeGreaterThan(0)
    const last = s.saves.at(-1) as { progressHour: { points: { time: number } } }
    expect(last.progressHour.points.time).toBeGreaterThan(0)
  })
})
