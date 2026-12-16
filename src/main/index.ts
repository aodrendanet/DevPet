// Point d'entrée du process main : démarrage, état de l'app, cycle de vie.
import { BrowserWindow, ClipboardItem, Menu, Notification, app, clipboard, dialog, ipcMain, powerMonitor } from 'electron'
import { join } from 'node:path'
import type { LiveStatus } from '@shared/activity'
import type { TreatKind } from '@shared/friends'
import { formatDuration } from '@shared/format'
import { APP_IPC, type AppSettings, IPC, type OverlayInitialState } from '@shared/ipc'
import { type AppConfig, normalizeConfig, normalizeIntegrations, normalizeTracking } from '@storage/config'
import { JsonStore } from '@storage/json-store'
import { normalizeGame } from '@game/game'
import { buildPayload } from '@game/friends'
import { normalizeNews, updateNews } from '@game/news'
import { buildCard } from '@game/profile'
import { normalizeActivity } from '@tracker/activity-log'
import { dayKey } from '@tracker/day'
import { type ForegroundSource, createForegroundSource } from '@tracker/foreground'
import { GitRepo } from '@tracker/git-stats'
import { InputMonitor } from '@tracker/input-monitor'
import { ProjectWatcher } from '@tracker/project-watcher'
import { Tracker } from '@tracker/tracker'
import trayIconPath from '../../resources/tray/icon.png?asset'
import { broadcastToAppWindows, hasOpenAppWindow, openSettingsWindow, openStatsWindow } from './app-windows'
import { GameController } from './game-controller'
import { Integrations, newToken } from './integrations'
import { obsSource } from './obs'
import { createBackend, setupFriends } from './friends'
import { setupTravel } from './travel'
import { Updater, type UpdateEngine } from '../integrations/updater'
import electronUpdater from 'electron-updater'
import { obsRoutes } from '../integrations/obs-overlay'
import { OverlayWindow, currentWorkArea } from './overlay-window'
import { MoodController } from './pet-mood'
import { PetVoice } from './pet-voice'
import { type AppTray, createTray } from './tray'

// Références au niveau du module : sans elles, le ramasse-miettes pourrait détruire le tray
// (l'icône disparaîtrait au bout de quelques minutes).
let tray: AppTray | null = null
let overlay: OverlayWindow | null = null
let tracker: Tracker | null = null
let integrations: Integrations | null = null

// Dev : DEVPET_USER_DATA=<dossier> lance une instance à part, avec ses propres données (tests sans
// toucher à la vraie partie, même si l'app installée tourne). Ignoré dans l'app installée.
if (!app.isPackaged && process.env.DEVPET_USER_DATA) app.setPath('userData', process.env.DEVPET_USER_DATA)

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

  const userData = app.getPath('userData')
  const configStore = new JsonStore(join(userData, 'config.json'), normalizeConfig)
  // Activité : écrite au plus toutes les 30 s par le tracker, regroupée encore 2 s ici.
  const activityStore = new JsonStore(join(userData, 'activity.json'), normalizeActivity, 2_000)
  // Partie (pièces, XP, boutique, succès) : fichier séparé, pour qu'une erreur ici ne touche
  // jamais l'historique d'activité.
  const gameStore = new JsonStore(join(userData, 'game.json'), (raw) => normalizeGame(raw, dayKey(new Date())), 2_000)
  // Fil d'actualité entre amis (déduit sur ce PC).
  const newsStore = new JsonStore(join(userData, 'friends-news.json'), normalizeNews, 2_000)
  let config: AppConfig = await configStore.load()
  const activity = await activityStore.load()
  const gameState = await gameStore.load()
  const news = await newsStore.load()

  /** Seule façon de modifier la config : on sauvegarde et on rafraîchit le menu à chaque fois. */
  const updateConfig = (patch: Partial<AppConfig>): void => {
    config = { ...config, ...patch }
    configStore.save(config)
    tray?.refresh()
  }
  // Premier lancement : un secret aléatoire pour le serveur local (jamais partagé, régénérable).
  if (!config.integrations.token) updateConfig({ integrations: { ...config.integrations, token: newToken() } })

  // ─── Tracker ───────────────────────────────────────────────────────────────────────────────
  let foreground: ForegroundSource | null = null
  let foregroundError: string | undefined
  try {
    foreground = createForegroundSource()
  } catch (err) {
    foregroundError = `Active-window detection unavailable: ${err instanceof Error ? err.message : String(err)}`
  }
  const trk = new Tracker(
    {
      foreground,
      foregroundError,
      createInputMonitor: (onEvent) => new InputMonitor(onEvent),
      createWatcher: (onFile, onError) => new ProjectWatcher(onFile, onError),
      openRepo: (folder) => GitRepo.open(folder),
      save: (data) => activityStore.save(data)
    },
    activity
  )
  tracker = trk
  trk.start(config.tracking, config.trackingPaused)

  // Veille, verrouillage : il faudra retaper pour que le temps reparte.
  powerMonitor.on('suspend', () => trk.suspend())
  powerMonitor.on('lock-screen', () => trk.suspend())

  // ─── Humeur du pet ─────────────────────────────────────────────────────────────────────────
  const mood = new MoodController(
    trk,
    {
      mood: (m) => overlay?.send(IPC.mood, m),
      react: (r) => overlay?.send(IPC.react, r),
      committed: () => voice.cue('commit')
    },
    () => powerMonitor.getSystemIdleTime()
  )

  const notify = (title: string, body: string, tab?: string): void => {
    if (!config.notifications || !Notification.isSupported()) return
    const n = new Notification({ title, body, silent: true })
    if (tab) n.on('click', () => openStatsWindow(tab))
    n.show()
  }
  const voice: PetVoice = new PetVoice({
    // En voyage, il ne peut rien dire ici : les rappels de pause passent en notification.
    bubbles: () => config.bubbles && !travel.service.isAway,
    breaks: () => config.breaks,
    mood: () => mood.current,
    streak: () => game.view().streak.current,
    say: (text) => overlay?.send(IPC.fx, { kind: 'say', text }),
    notifyBreak: () => notify('Time for a short break', 'You have been coding for a while. Stretch, drink, look far away.')
  })

  // ─── Partie : récompenses, boutique, succès ────────────────────────────────────────────────
  const game = new GameController(trk, gameState, {
    save: (state) => gameStore.save(state),
    appearance: (a) => overlay?.send(IPC.appearance, a),
    react: (r) => mood.react(r),
    fx: (fx) => overlay?.send(IPC.fx, fx),
    notify,
    cue: (cue) => voice.cue(cue),
    view: (v) => hasOpenAppWindow() && broadcastToAppWindows(APP_IPC.game, v)
  }, () => config.tracking.folders.length > 0)

  // ─── Serveur local (build raté → panique ; overlay OBS) ─────────────────────────
  const obs = obsSource({
    status: () => trk.status(),
    game: () => game.view(),
    appearance: () => game.appearance(),
    mood: () => mood.current
  })
  const integ = new Integrations((event) => {
    mood.react(event === 'build-failed' ? 'panic' : 'happy')
    voice.cue(event === 'build-failed' ? 'build-failed' : 'build-passed')
  }, obsRoutes(obs))
  integrations = integ
  await integ.apply(config.integrations)

  let lastTooltipAt = 0
  trk.onStatus((status: LiveStatus) => {
    // Les fenêtres stats/réglages ouvertes reçoivent l'état chaque seconde ; fermées : rien.
    if (hasOpenAppWindow()) broadcastToAppWindows(APP_IPC.status, status)
    voice.onStatus(status)
    const now = Date.now()
    if (now - lastTooltipAt >= 15_000) {
      lastTooltipAt = now
      tray?.setTooltip(tooltipFor(status))
    }
  })

  // ─── IPC des fenêtres app ──────────────────────────────────────────────────────────────────
  const appSettings = (): AppSettings => ({
    tracking: config.tracking,
    trackingPaused: config.trackingPaused,
    integrations: config.integrations,
    integrationsError: integ.error,
    notifications: config.notifications,
    autoStart: app.isPackaged ? app.getLoginItemSettings().openAtLogin : null,
    pet: config.pet,
    bubbles: config.bubbles,
    breaks: config.breaks
  })
  ipcMain.handle(APP_IPC.setPet, (_e, raw: unknown) => {
    const r = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>
    // Revalidé comme un fichier de config : bornes, échelle entière, champs absents inchangés.
    const next = normalizeConfig({
      ...config,
      pet: { scale: r.scale ?? config.pet.scale, walkSpeed: r.walkSpeed ?? config.pet.walkSpeed },
      bubbles: r.bubbles ?? config.bubbles,
      breaks: r.breaks ?? config.breaks
    })
    updateConfig({ pet: next.pet, bubbles: next.bubbles, breaks: next.breaks })
    overlay?.send(IPC.petSettings, config.pet)
    travel.applyPetSettings()
    return appSettings()
  })
  ipcMain.handle(APP_IPC.setNotifications, (_e, enabled: unknown) => {
    updateConfig({ notifications: enabled === true })
    return appSettings()
  })
  ipcMain.handle(APP_IPC.setAutoStart, (_e, enabled: unknown) => {
    // En dev, on enregistrerait electron.exe au démarrage de Windows : uniquement l'app installée.
    if (app.isPackaged) app.setLoginItemSettings({ openAtLogin: enabled === true })
    return appSettings()
  })
  // Premier lancement de l'app installée : un compagnon de code doit être là quand on code,
  // donc démarrage avec Windows activé par défaut (désactivable dans Settings, et respecté ensuite).
  if (app.isPackaged && !config.autoStartConfigured) {
    app.setLoginItemSettings({ openAtLogin: true })
    updateConfig({ autoStartConfigured: true })
  }
  ipcMain.handle(APP_IPC.getSettings, appSettings)
  ipcMain.handle(APP_IPC.setIntegrations, async (_e, raw: unknown) => {
    // Le jeton ne se change pas depuis la page (seulement régénéré par le main).
    const next = normalizeIntegrations({ ...(raw as object), token: config.integrations.token })
    updateConfig({ integrations: next })
    await integ.apply(next)
    return appSettings()
  })
  ipcMain.handle(APP_IPC.regenerateToken, async () => {
    const next = { ...config.integrations, token: newToken() }
    updateConfig({ integrations: next })
    await integ.apply(next)
    return appSettings()
  })
  ipcMain.handle(APP_IPC.setTracking, (_e, raw: unknown) => {
    // Tout ce qui vient d'une page est revalidé ici, comme si on le lisait sur le disque.
    const tracking = normalizeTracking(raw)
    updateConfig({ tracking })
    trk.configure(tracking)
    return tracking
  })
  ipcMain.handle(APP_IPC.pickFolder, async (e) => {
    const parent = BrowserWindow.fromWebContents(e.sender)
    const options = { title: 'Choose a project folder', properties: ['openDirectory' as const] }
    const result = parent ? await dialog.showOpenDialog(parent, options) : await dialog.showOpenDialog(options)
    return result.canceled ? null : (result.filePaths[0] ?? null)
  })
  ipcMain.handle(APP_IPC.getStatus, () => trk.status())
  // ─── Classement entre amis (opt-in : rien n'est envoyé sans compte) ───────────────────────
  const backend = createBackend(userData)
  const travel = setupTravel({
    backend,
    settings: {
      get deskOpen() {
        return config.deskOpen
      },
      get target() {
        return config.throwTarget
      },
      save: ({ deskOpen = config.deskOpen, target = config.throwTarget }) => updateConfig({ deskOpen, throwTarget: target })
    },
    overlay: () => overlay,
    petVisible: () => config.petVisible,
    pet: () => config.pet,
    petName: () => game.petName,
    bubbles: () => config.bubbles,
    popUp: (menu) => tray?.popUp(menu),
    broadcast: (view) => hasOpenAppWindow() && broadcastToAppWindows(APP_IPC.travel, view),
    changed: () => tray?.refresh(),
    notify: (title, body) => notify(title, body, 'Friends'),
    cheer: () => mood.react('happy')
  })
  const friends = setupFriends({
    backend,
    beforeSignOut: () => travel.service.leave(),
    payload: () => {
      const view = game.view()
      const look = game.appearance()
      return buildPayload({
        days: trk.data.days,
        todayKey: dayKey(new Date()),
        streak: view.streak.current,
        level: view.level.level,
        stage: look.stage,
        cosmetics: look.cosmetics
      })
    },
    broadcast: (status) => {
      if (hasOpenAppWindow()) broadcastToAppWindows(APP_IPC.friends, status)
      void travel.service.setUser(status.signedIn ? friends.me : null)
    },
    notifyRequest: (username) => notify('New friend request', `${username} wants to be your friend on Devpet.`, 'Friends'),
    card: () => buildCard(game.view(), game.appearance()),
    onBoard: (board) => {
      void travel.service.refreshDesks()
      const fresh = updateNews(news, board, Date.now())
      newsStore.save(news)
      const passed = fresh.filter((n) => n.kind === 'passed-me').map((n) => n.username)
      if (passed.length === 0) return
      notify(`${passed.join(', ')} just passed you`, 'You lost a place in the weekly leaderboard. Time to code?', 'Friends')
      voice.cue('overtaken')
    },
    room: () => (config.roomOpen ? game.view().room.layout : null),
    setRoomOpen: (roomOpen) => updateConfig({ roomOpen }),
    lastTreat: { get: () => config.lastTreat, set: (lastTreat) => updateConfig({ lastTreat }) },
    onTreats: (treats) => {
      const [latest] = treats
      if (!latest) return
      mood.react('happy')
      overlay?.send(IPC.fx, { kind: 'treat', treat: latest.kind })
      const others = treats.length - 1
      notify('Your pet had a visitor', `${latest.username} ${TREAT_TEXT[latest.kind]}.${others ? ` And ${others} more.` : ''}`, 'Home')
    }
  })

  // ─── Mises à jour (app installée seulement) ───────────────────────────────────────────────
  const updater = new Updater({
    version: app.getVersion(),
    engine: app.isPackaged ? (electronUpdater.autoUpdater as unknown as UpdateEngine) : null,
    auto: { get: () => config.autoUpdate, set: (autoUpdate) => updateConfig({ autoUpdate }) },
    onView: (view) => {
      if (hasOpenAppWindow()) broadcastToAppWindows(APP_IPC.update, view)
      tray?.refresh()
    },
    onReady: (version) =>
      notify(`Devpet ${version} is ready`, 'It installs when you quit Devpet, or right now from the tray icon.')
  })
  ipcMain.handle(APP_IPC.getUpdate, () => updater.view())
  ipcMain.handle(APP_IPC.checkUpdate, () => updater.check())
  ipcMain.handle(APP_IPC.installUpdate, () => updater.install())
  ipcMain.handle(APP_IPC.setAutoUpdate, (_e, on: unknown) => updater.setAuto(on === true))
  updater.start()

  ipcMain.handle(APP_IPC.getGame, () => game.view())
  ipcMain.handle(APP_IPC.buy, (_e, id: unknown) => (typeof id === 'string' ? game.buy(id) : { ok: false }))
  ipcMain.handle(APP_IPC.openChest, () => game.openChest())
  ipcMain.handle(APP_IPC.tradeAmber, () => game.tradeAmber())
  // Pièce ouverte aux amis : envoyée quelques secondes après la dernière retouche.
  let roomTimer: ReturnType<typeof setTimeout> | undefined
  ipcMain.handle(APP_IPC.setRoom, (_e, layout: unknown) => {
    const view = game.setRoom(layout)
    clearTimeout(roomTimer)
    if (config.roomOpen) roomTimer = setTimeout(() => void friends.syncRoom(), 5_000)
    return view
  })
  ipcMain.handle(APP_IPC.copyPhoto, async (e, raw: unknown) => {
    const r = raw as Record<string, unknown>
    const [x, y, width, height] = ['x', 'y', 'width', 'height'].map((k) => Math.round(Number(r?.[k])))
    if (![x, y, width, height].every(Number.isFinite) || width! < 1 || height! < 1) return false
    const image = await e.sender.capturePage({ x: x!, y: y!, width: width!, height: height! })
    if (image.isEmpty()) return false
    const png = new Blob([new Uint8Array(image.toPNG())], { type: 'image/png' })
    await clipboard.write([new ClipboardItem({ 'image/png': png })])
    return true
  })
  ipcMain.handle(APP_IPC.buyFurniture, (_e, id: unknown) => game.buyFurniture(String(id)))
  ipcMain.handle(APP_IPC.setFocus, (_e, minutes: unknown) => game.setFocus(typeof minutes === 'number' ? minutes : null))
  ipcMain.handle(APP_IPC.setPetName, (_e, name: unknown) => game.setPetName(name))
  ipcMain.handle(APP_IPC.setVibe, (_e, vibe: unknown) => game.setVibe(vibe))
  ipcMain.handle(APP_IPC.plant, (_e, pot: unknown, id: unknown) => game.plant(Number(pot), String(id)))
  ipcMain.handle(APP_IPC.harvest, (_e, pot: unknown) => game.harvest(Number(pot)))
  ipcMain.handle(APP_IPC.submitScore, (_e, score: unknown) => game.submitScore(Number(score)))
  ipcMain.handle(APP_IPC.getNews, () => (friends.status().signedIn ? news.items : []))
  ipcMain.handle(APP_IPC.openSettings, () => openSettingsWindow())
  ipcMain.handle(APP_IPC.equip, (_e, slot: unknown, id: unknown) =>
    game.equip(String(slot), typeof id === 'string' ? id : null)
  )
  ipcMain.handle(APP_IPC.getHistory, (_e, n: unknown) => {
    // Les N dernières journées de code (pas tout l'historique : la fenêtre n'en a pas besoin).
    const count = Math.min(Math.max(Math.floor(Number(n)) || 14, 1), 400)
    const keys = Object.keys(trk.data.days).sort().slice(-count)
    return Object.fromEntries(keys.map((k) => [k, trk.data.days[k]]))
  })

  // ─── Pet & tray ────────────────────────────────────────────────────────────────────────────
  ipcMain.handle(
    IPC.getInitialState,
    (e): OverlayInitialState => travel.initialStateFor(e.sender) ?? {
      pet: config.pet,
      visible: config.petVisible,
      workArea: currentWorkArea(),
      mood: mood.current,
      appearance: game.appearance(),
      exit: travel.service.armed,
      arrival: null
    }
  )

  overlay = new OverlayWindow()
  overlay.win.once('ready-to-show', () => {
    if (config.petVisible) overlay?.show()
  })

  const setPetVisible = (visible: boolean): void => {
    if (visible) overlay?.show()
    else {
      overlay?.hide()
      travel.service.sendHome() // bureau au calme : le visiteur rentre aussi
    }
    updateConfig({ petVisible: visible })
  }

  // Clic sur le pet : une caresse. Clic droit : son menu.
  let lastPet = 0
  ipcMain.on(IPC.petted, (e) => {
    const now = Date.now()
    if (e.sender !== overlay?.win.webContents || now - lastPet < 500) return
    lastPet = now
    game.petted()
  })
  ipcMain.on(IPC.menu, async (e) => {
    if (e.sender !== overlay?.win.webContents) return
    // Liste d'amis à jour si le serveur répond vite ; sinon, celle qu'on a déjà.
    await Promise.race([travel.service.refreshDesks(), new Promise((r) => setTimeout(r, 400))])
    const { running, options } = game.view().focus
    // Ouvert par l'icône de la zone de notification : la fenêtre du pet ne prend jamais le focus, et
    // sous Windows un menu sans fenêtre active ne se referme pas quand on clique ailleurs.
    const menu = Menu.buildFromTemplate([
      { label: game.petName, enabled: false },
      { type: 'separator' },
      running
        ? { label: `Stop focus (${Math.max(1, Math.ceil((running.endsAt - Date.now()) / 60_000))} min left)`, click: () => void game.setFocus(null) }
        : { label: 'Start a focus session', submenu: options.map((o) => ({ label: `${o.minutes} minutes`, click: () => void game.setFocus(o.minutes) })) },
      travel.menuItem(),
      { label: 'Visit the room', click: () => openStatsWindow('Home') },
      { label: 'Open the garden', click: () => openStatsWindow('Garden') },
      { label: 'Play Hotfix', click: () => openStatsWindow('Arcade') },
      { label: 'Friends', click: () => openStatsWindow('Friends') },
      { type: 'separator' },
      { label: 'Stats…', click: () => openStatsWindow() },
      { label: 'Settings…', click: () => openSettingsWindow() },
      { label: 'Hide pet', click: () => setPetVisible(false) }
    ])
    tray?.popUp(menu)
  })

  tray = createTray(trayIconPath, {
    isPetVisible: () => config.petVisible,
    setPetVisible,
    callBackLabel: () => (travel.service.isAway ? `Call ${game.petName} back` : null),
    callBack: () => travel.service.callBack(),
    updateLabel: () => {
      const { state, next } = updater.view()
      return state === 'ready' ? `Restart to update to ${next}` : null
    },
    installUpdate: () => updater.install(),
    isTrackingPaused: () => config.trackingPaused,
    setTrackingPaused: (paused) => {
      updateConfig({ trackingPaused: paused })
      trk.setPaused(paused)
    },
    openStats: () => openStatsWindow(),
    openSettings: openSettingsWindow,
    quit: () => app.quit()
  })
  tray.setTooltip(tooltipFor(trk.status()))

  app.on('second-instance', () => (travel.service.isAway ? travel.service.callBack() : setPetVisible(true)))

  // Dev : DEVPET_OPEN=stats,settings ouvre ces fenêtres au démarrage (sans passer par le tray).
  for (const page of (process.env['DEVPET_OPEN'] ?? '').split(',')) {
    if (page === 'stats') openStatsWindow()
    if (page === 'settings') openSettingsWindow()
  }

  // Écritures synchrones : au moment de quitter, une écriture asynchrone pourrait ne jamais finir.
  // tracker.stop() arrête aussi le hook clavier (sinon le process peut ne pas se terminer).
  app.on('before-quit', () => {
    void integrations?.stop()
    friends.stop()
    travel.service.stop()
    updater.stop()
    tracker?.stop()
    game.save()
    activityStore.flushSync()
    gameStore.flushSync()
    newsStore.flushSync()
    configStore.flushSync()
  })
}

const TREAT_TEXT: Record<TreatKind, string> = {
  heart: 'sent your pet some love',
  coffee: 'brought your pet a coffee',
  cookie: 'left a cookie for your pet',
  flower: 'gave your pet a flower',
  star: 'gave your pet a star'
}

function tooltipFor(s: LiveStatus): string {
  const today = `${formatDuration(s.today.activeSeconds)} coded today`
  if (s.state === 'paused') return `Devpet — tracking paused · ${today}`
  if (s.state === 'coding') return `Devpet — coding in ${s.appName ?? 'editor'} · ${today}`
  return `Devpet — ${today}`
}

// App de tray : fermer la fenêtre de stats ne doit PAS quitter l'app (comportement par défaut
// sous Windows/Linux quand la dernière fenêtre se ferme). On quitte uniquement via le menu.
app.on('window-all-closed', () => {
  /* on reste lancé */
})
