// Chargement des pages du renderer et options de sécurité communes aux fenêtres.
import { type BrowserWindow, type WebPreferences } from 'electron'
import { join } from 'node:path'

export type PageName = 'overlay' | 'stats' | 'settings'

/**
 * En dev, electron-vite sert le renderer via un serveur Vite (rechargement à chaud) et nous
 * donne son URL dans ELECTRON_RENDERER_URL. En prod, on charge les fichiers buildés.
 */
export function loadPage(win: BrowserWindow, page: PageName, hash?: string): Promise<void> {
  const devUrl = process.env['ELECTRON_RENDERER_URL']
  if (devUrl) return win.loadURL(`${devUrl}/${page}/index.html${hash ? `#${encodeURIComponent(hash)}` : ''}`)
  return win.loadFile(join(import.meta.dirname, `../renderer/${page}/index.html`), hash ? { hash } : undefined)
}

export const preloadPath = (name: string): string => join(import.meta.dirname, `../preload/${name}.cjs`)

/** Réglages de sécurité : la page n'a pas accès à Node, seulement à ce qu'expose le preload. */
export const secureWebPreferences: WebPreferences = {
  contextIsolation: true,
  sandbox: true,
  nodeIntegration: false,
  spellcheck: false
}

/** Interdit à une page d'ouvrir des fenêtres ou de naviguer ailleurs. */
export function lockNavigation(win: BrowserWindow): void {
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-navigate', (e) => e.preventDefault())
}
