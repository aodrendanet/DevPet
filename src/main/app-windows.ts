// Fenêtres "app" classiques (stats, réglages) : une instance de chacune au maximum.
// Rouvrir depuis le tray remet la fenêtre existante au premier plan.
import { BrowserWindow } from 'electron'
import { APP_IPC } from '@shared/ipc'
import { type PageName, loadPage, lockNavigation, preloadPath, secureWebPreferences } from './pages'

type AppPage = Extract<PageName, 'stats' | 'settings'>

const SIZES: Record<AppPage, { width: number; height: number; title: string }> = {
  stats: { width: 720, height: 640, title: 'Devpet — Stats' },
  settings: { width: 640, height: 680, title: 'Devpet — Settings' }
}

const open = new Map<AppPage, BrowserWindow>()

/** `tab` : onglet à afficher (ex. 'Friends'), y compris si la fenêtre est déjà ouverte. */
export function openAppWindow(page: AppPage, tab?: string): void {
  const existing = open.get(page)
  if (existing && !existing.isDestroyed()) {
    if (existing.isMinimized()) existing.restore()
    existing.focus()
    if (tab) existing.webContents.send(APP_IPC.openTab, tab)
    return
  }
  const { width, height, title } = SIZES[page]
  const win = new BrowserWindow({
    width,
    height,
    minWidth: 480,
    minHeight: 420,
    title,
    show: false,
    autoHideMenuBar: true,
    backgroundColor: '#1d1b26',
    webPreferences: { ...secureWebPreferences, preload: preloadPath('app') }
  })
  lockNavigation(win)
  // Pas de barre de menus Electron (File/Edit/View…) : inutile ici. Copier/coller reste natif.
  win.setMenu(null)
  // Erreurs de la page recopiées dans la console du main (utile en dev, sans DevTools).
  win.webContents.on('console-message', (e) => {
    if (e.level === 'error' || e.level === 'warning') console.log(`[${page}:${e.level}] ${e.message}`)
  })
  win.once('ready-to-show', () => win.show())
  win.on('closed', () => open.delete(page))
  open.set(page, win)
  void loadPage(win, page, tab)
}

export const openStatsWindow = (tab?: string): void => openAppWindow('stats', tab)
export const openSettingsWindow = (): void => openAppWindow('settings')

/** Envoie un message à toutes les fenêtres app ouvertes (aucune ouverte → aucun coût). */
export function broadcastToAppWindows(channel: string, payload: unknown): void {
  for (const win of open.values()) {
    if (!win.isDestroyed()) win.webContents.send(channel, payload)
  }
}

export const hasOpenAppWindow = (): boolean => open.size > 0
