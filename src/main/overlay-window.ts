// Fenêtre du pet : petite, transparente, sans bordure, toujours au premier plan, et qui SUIT le pet.
//
// Pourquoi une petite fenêtre et pas un calque plein écran ? Mesuré : sous Windows, une fenêtre
// transparente est recomposée EN ENTIER à chaque frame qui change. Plein écran (2560×1600),
// le pet qui marche coûtait ~26 % d'un cœur ; le coût suit la surface de la fenêtre.
// Ici la fenêtre fait à peine plus que le pet, et marcher = déplacer la fenêtre (aucun
// redessin du contenu, sauf quand la frame d'animation change).
//
// Qui décide de la position ? Le renderer : il fait tourner la simulation (états, physique) et
// nous envoie la position voulue (IPC `place`). Le main ne fait qu'appliquer, en validant.
//
// Traversée des clics : la fenêtre a des marges transparentes (place pour chapeaux, bulles…).
// Par défaut elle ignore la souris (`setIgnoreMouseEvents(true)`), mais avec `forward: true`
// Chromium reçoit quand même les mousemove ; le renderer fait un hit-test au pixel et nous dit
// (IPC `setInteractive`) quand le curseur entre/sort du pet.
import { BrowserWindow, ipcMain, screen, type IpcMainEvent } from 'electron'
import { IPC } from '@shared/ipc'
import type { Rect } from '@shared/types'
import { loadPage, lockNavigation, preloadPath, secureWebPreferences } from './pages'

/** Taille max acceptée pour la fenêtre du pet (garde-fou contre un message IPC aberrant). */
const MAX_SIZE = 1024

/** Zone de vie du pet : l'écran principal moins la barre des tâches. */
export const currentWorkArea = (): Rect => screen.getPrimaryDisplay().workArea

export class OverlayWindow {
  readonly win: BrowserWindow
  private lastX = NaN
  private lastY = NaN
  private lastW = 0
  private lastH = 0

  constructor() {
    const wa = currentWorkArea()
    this.win = new BrowserWindow({
      // Taille provisoire : le renderer envoie la vraie taille dès qu'il connaît celle du sprite.
      x: wa.x,
      y: wa.y + wa.height - 1,
      width: 1,
      height: 1,
      show: false,
      transparent: true,
      backgroundColor: '#00000000',
      frame: false,
      // Sans WS_THICKFRAME, Windows n'impose plus sa largeur minimale de fenêtre
      // redimensionnable (~220 DIP), qui rendait la fenêtre du pet 1,5× trop large.
      thickFrame: false,
      hasShadow: false,
      resizable: false,
      movable: false, // déplacée uniquement par le code, jamais par Windows
      minimizable: false,
      maximizable: false,
      fullscreenable: false,
      skipTaskbar: true, // ni dans la barre des tâches, ni dans Alt+Tab
      alwaysOnTop: true,
      // ESSENTIEL : la fenêtre ne prend jamais le focus, même quand on clique sur le pet.
      // En Phase 2, "l'app au premier plan" doit rester ton IDE, pas Devpet.
      focusable: false,
      webPreferences: {
        ...secureWebPreferences,
        preload: preloadPath('overlay'),
        // La boucle du renderer gère elle-même son rythme (et s'arrête quand le pet est masqué) :
        // on ne veut pas que Chromium la ralentisse en jugeant la fenêtre "en arrière-plan".
        backgroundThrottling: false
      }
    })

    // Niveau 'screen-saver' : au-dessus des fenêtres "toujours au premier plan" ordinaires.
    this.win.setAlwaysOnTop(true, 'screen-saver')
    this.win.setIgnoreMouseEvents(true, { forward: true })
    this.win.setMinimumSize(1, 1)
    lockNavigation(this.win)

    ipcMain.on(IPC.setInteractive, this.onSetInteractive)
    ipcMain.on(IPC.place, this.onPlace)
    // Résolution, mise à l'échelle Windows, barre des tâches déplacée ou redimensionnée…
    screen.on('display-metrics-changed', this.onDisplayChange)
    screen.on('display-added', this.onDisplayChange)
    screen.on('display-removed', this.onDisplayChange)
    this.win.on('closed', this.dispose)

    // La fenêtre n'a pas de focus clavier, donc pas de Ctrl+Shift+I : on relaie ses erreurs dans le
    // terminal, et `DEVPET_DEVTOOLS=1 npm run dev` ouvre ses DevTools dans une fenêtre séparée.
    this.win.webContents.on('console-message', (e) => {
      if (e.level === 'error' || e.level === 'warning') console.log(`[overlay:${e.level}] ${e.message}`)
    })
    if (process.env['DEVPET_DEVTOOLS'] === '1') this.win.webContents.openDevTools({ mode: 'detach' })

    void loadPage(this.win, 'overlay')
  }

  /** Affiche SANS activer la fenêtre (show() volerait le focus à l'app courante). */
  show(): void {
    if (this.win.isDestroyed()) return
    this.win.showInactive()
    this.win.webContents.setBackgroundThrottling(false) // voir hide()
    this.win.webContents.send(IPC.visibility, true)
  }

  hide(): void {
    if (this.win.isDestroyed()) return
    this.win.setIgnoreMouseEvents(true, { forward: true })
    // Défaut d'Electron sous Windows : avec `backgroundThrottling: false`, la page ne se sait jamais
    // cachée, et au réaffichage sa fenêtre interne (celle qui reçoit les clics) reste masquée : le
    // survol marche encore, mais le pet ne se laisse plus attraper. On rétablit donc le
    // comportement normal tant que la fenêtre est cachée.
    this.win.webContents.setBackgroundThrottling(true)
    this.win.hide()
    this.win.webContents.send(IPC.visibility, false)
  }

  /** Envoie un message au pet (ignoré si la fenêtre n'existe plus). */
  send(channel: string, payload: unknown): void {
    if (!this.win.isDestroyed()) this.win.webContents.send(channel, payload)
  }

  /** N'accepte les messages que de NOTRE fenêtre. */
  private fromUs(e: IpcMainEvent): boolean {
    return !this.win.isDestroyed() && e.sender === this.win.webContents
  }

  private readonly onSetInteractive = (e: IpcMainEvent, interactive: unknown): void => {
    if (!this.fromUs(e)) return
    if (interactive === true) this.win.setIgnoreMouseEvents(false)
    else this.win.setIgnoreMouseEvents(true, { forward: true })
  }

  private readonly onPlace = (e: IpcMainEvent, raw: unknown): void => {
    if (!this.fromUs(e) || typeof raw !== 'object' || raw === null) return
    const r = raw as Record<string, unknown>
    if (![r.x, r.y, r.width, r.height].every((v) => typeof v === 'number' && Number.isFinite(v))) return
    const x = Math.round(r.x as number)
    const y = Math.round(r.y as number)
    const w = Math.min(MAX_SIZE, Math.max(1, Math.round(r.width as number)))
    const h = Math.min(MAX_SIZE, Math.max(1, Math.round(r.height as number)))

    if (x === this.lastX && y === this.lastY && w === this.lastW && h === this.lastH) return
    // TOUJOURS setBounds avec la taille explicite, jamais setPosition seul : sous Windows avec une
    // mise à l'échelle non entière (125 %, 150 %), setPosition reconvertit la taille courante
    // DIP ↔ pixels physiques et l'erreur d'arrondi S'ACCUMULE. Mesuré : la fenêtre s'élargissait
    // de ~10 px à chaque pas (163 → 207 px en quelques secondes de marche).
    this.win.setBounds({ x, y, width: w, height: h })
    this.lastX = x
    this.lastY = y
    this.lastW = w
    this.lastH = h
  }

  private readonly onDisplayChange = (): void => {
    if (this.win.isDestroyed()) return
    // Le renderer recale le pet sur le nouveau sol (et le fait tomber s'il est en l'air).
    this.win.webContents.send(IPC.workArea, currentWorkArea())
  }

  private readonly dispose = (): void => {
    ipcMain.off(IPC.setInteractive, this.onSetInteractive)
    ipcMain.off(IPC.place, this.onPlace)
    screen.off('display-metrics-changed', this.onDisplayChange)
    screen.off('display-added', this.onDisplayChange)
    screen.off('display-removed', this.onDisplayChange)
  }
}
