// Point d'entrée du process main : démarrage, état de l'app, cycle de vie.
import { app, ipcMain } from 'electron'
import { join } from 'node:path'
import { IPC, type OverlayInitialState } from '@shared/ipc'
import { type AppConfig, normalizeConfig } from '@storage/config'
import { JsonStore } from '@storage/json-store'
import trayIconPath from '../../resources/tray/icon.png?asset'
import { OverlayWindow, currentWorkArea } from './overlay-window'
import { openStatsWindow } from './stats-window'
import { type AppTray, createTray } from './tray'

// Références au niveau du module : sans elles, le ramasse-miettes pourrait détruire le tray
// (l'icône disparaîtrait au bout de quelques minutes).
let tray: AppTray | null = null
let overlay: OverlayWindow | null = null

// Un seul Devpet à la fois : une 2e instance se contente de réafficher le pet de la 1re.
if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  void bootstrap()
}

async function bootstrap(): Promise<void> {
  // Identifiant Windows (notifications, regroupement dans la barre des tâches).
  app.setAppUserModelId('dev.devpet.app')
  await app.whenReady()

  const store = new JsonStore(join(app.getPath('userData'), 'config.json'), normalizeConfig)
  let config: AppConfig = await store.load()

  /** Seule façon de modifier la config : on sauvegarde et on rafraîchit le menu à chaque fois. */
  const updateConfig = (patch: Partial<AppConfig>): void => {
    config = { ...config, ...patch }
    store.save(config)
    tray?.refresh()
  }

  ipcMain.handle(
    IPC.getInitialState,
    (): OverlayInitialState => ({ pet: config.pet, visible: config.petVisible, workArea: currentWorkArea() })
  )

  overlay = new OverlayWindow()
  overlay.win.once('ready-to-show', () => {
    if (config.petVisible) overlay?.show()
  })

  const setPetVisible = (visible: boolean): void => {
    if (visible) overlay?.show()
    else overlay?.hide()
    updateConfig({ petVisible: visible })
  }

  tray = createTray(trayIconPath, {
    isPetVisible: () => config.petVisible,
    setPetVisible,
    isTrackingPaused: () => config.trackingPaused,
    // Phase 1 : simple mémorisation. Le tracker (Phase 2) lira ce drapeau.
    setTrackingPaused: (paused) => updateConfig({ trackingPaused: paused }),
    openStats: openStatsWindow,
    quit: () => app.quit()
  })

  app.on('second-instance', () => setPetVisible(true))

  // Écriture synchrone : au moment de quitter, une écriture asynchrone pourrait ne jamais finir.
  app.on('before-quit', () => store.flushSync())
}

// App de tray : fermer la fenêtre de stats ne doit PAS quitter l'app (comportement par défaut
// sous Windows/Linux quand la dernière fenêtre se ferme). On quitte uniquement via le menu.
app.on('window-all-closed', () => {
  /* on reste lancé */
})
