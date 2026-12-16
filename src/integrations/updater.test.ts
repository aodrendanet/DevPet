import { EventEmitter } from 'node:events'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CHECK_EVERY_MS, FIRST_CHECK_MS, type UpdateEngine, Updater } from './updater'

function setup(opts: { auto?: boolean; dev?: boolean } = {}) {
  let auto = opts.auto ?? true
  const ready: string[] = []
  const events = new EventEmitter()
  const engine = Object.assign(events, {
    autoDownload: false,
    autoInstallOnAppQuit: false,
    checkForUpdates: vi.fn(async (): Promise<unknown> => null),
    quitAndInstall: vi.fn()
  })
  const updater = new Updater({
    version: '0.2.0',
    engine: opts.dev ? null : (engine as unknown as UpdateEngine),
    auto: { get: () => auto, set: (v) => (auto = v) },
    onView: () => {},
    onReady: (v) => ready.push(v)
  })
  return { engine, updater, ready }
}

describe('Updater', () => {
  beforeEach(() => void vi.useFakeTimers())
  afterEach(() => void vi.useRealTimers())

  it('cherche peu après le démarrage puis toutes les 6 h, et s’arrête une fois la version prête', async () => {
    const { engine, updater, ready } = setup()
    updater.start()
    expect(engine.checkForUpdates).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(FIRST_CHECK_MS)
    engine.emit('update-not-available')
    expect(updater.view().state).toBe('current')
    await vi.advanceTimersByTimeAsync(CHECK_EVERY_MS)
    expect(engine.checkForUpdates).toHaveBeenCalledTimes(2)
    engine.emit('update-available', { version: '0.3.0' })
    expect(updater.view()).toMatchObject({ state: 'downloading', next: '0.3.0' })
    engine.emit('update-downloaded', { version: '0.3.0' })
    engine.emit('error', new Error('tard'))
    expect(updater.view()).toMatchObject({ state: 'ready', next: '0.3.0' })
    expect(ready).toEqual(['0.3.0'])
    expect(vi.getTimerCount()).toBe(0)
    updater.install()
    expect(engine.quitAndInstall).toHaveBeenCalledWith(true, true)
  })

  it('désactivée : aucune recherche, sauf à la demande', async () => {
    const { engine, updater } = setup({ auto: false })
    updater.start()
    await vi.advanceTimersByTimeAsync(CHECK_EVERY_MS * 2)
    expect(engine.checkForUpdates).not.toHaveBeenCalled()
    await updater.check()
    expect(engine.checkForUpdates).toHaveBeenCalledTimes(1)
    updater.setAuto(true)
    expect(vi.getTimerCount()).toBe(2)
    updater.setAuto(false)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('hors ligne : l’erreur ne casse rien et on réessaie ; rien n’est installé sans mise à jour prête', async () => {
    const { engine, updater } = setup()
    engine.checkForUpdates.mockRejectedValueOnce(new Error('net::ERR_INTERNET_DISCONNECTED'))
    await updater.check()
    expect(updater.view().state).toBe('error')
    updater.install()
    expect(engine.quitAndInstall).not.toHaveBeenCalled()
    await updater.check()
    expect(engine.checkForUpdates).toHaveBeenCalledTimes(2)
  })

  it('mode dev : indisponible', async () => {
    const { updater } = setup({ dev: true })
    updater.start()
    await updater.check()
    expect(updater.view().state).toBe('unavailable')
    expect(vi.getTimerCount()).toBe(0)
  })
})
