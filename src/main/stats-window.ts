// Fenêtre de stats — vide en Phase 1 (le contenu arrive en Phase 4).
// Une seule instance : rouvrir depuis le tray remet la fenêtre existante au premier plan.
import { BrowserWindow } from 'electron'
import { loadPage, lockNavigation, secureWebPreferences } from './pages'

let statsWin: BrowserWindow | null = null

export function openStatsWindow(): void {
  if (statsWin && !statsWin.isDestroyed()) {
    if (statsWin.isMinimized()) statsWin.restore()
    statsWin.focus()
    return
  }
  statsWin = new BrowserWindow({
    width: 560,
    height: 420,
    title: 'Devpet — Stats',
    show: false,
    autoHideMenuBar: true,
    backgroundColor: '#1d1b26',
    webPreferences: { ...secureWebPreferences }
  })
  lockNavigation(statsWin)
  statsWin.once('ready-to-show', () => statsWin?.show())
  statsWin.on('closed', () => {
    statsWin = null
  })
  void loadPage(statsWin, 'stats')
}
