// Preload des fenêtres "app" (réglages, stats). Même principe que celui de l'overlay : la page
// ne voit que ces fonctions, jamais ipcRenderer ni Node.
import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import { APP_IPC, type DevpetAppApi } from '@shared/ipc'
import type { LiveStatus } from '@shared/activity'
import type { GameView } from '@shared/game'

const api: DevpetAppApi = {
  getSettings: () => ipcRenderer.invoke(APP_IPC.getSettings),
  setTracking: (tracking) => ipcRenderer.invoke(APP_IPC.setTracking, tracking),
  setIntegrations: ({ localServer, port }) => ipcRenderer.invoke(APP_IPC.setIntegrations, { localServer, port }),
  regenerateToken: () => ipcRenderer.invoke(APP_IPC.regenerateToken),
  pickFolder: () => ipcRenderer.invoke(APP_IPC.pickFolder),
  getStatus: () => ipcRenderer.invoke(APP_IPC.getStatus),
  onStatus: (callback) => {
    const listener = (_e: IpcRendererEvent, s: LiveStatus): void => callback(s)
    ipcRenderer.on(APP_IPC.status, listener)
    return () => ipcRenderer.off(APP_IPC.status, listener)
  },
  getGame: () => ipcRenderer.invoke(APP_IPC.getGame),
  onGame: (callback) => {
    const listener = (_e: IpcRendererEvent, g: GameView): void => callback(g)
    ipcRenderer.on(APP_IPC.game, listener)
    return () => ipcRenderer.off(APP_IPC.game, listener)
  },
  buy: (itemId) => ipcRenderer.invoke(APP_IPC.buy, String(itemId)),
  equip: (slot, itemId) => ipcRenderer.invoke(APP_IPC.equip, String(slot), itemId === null ? null : String(itemId)),
  getHistory: (days) => ipcRenderer.invoke(APP_IPC.getHistory, Number(days)),
  setNotifications: (enabled) => ipcRenderer.invoke(APP_IPC.setNotifications, enabled === true)
}

contextBridge.exposeInMainWorld('devpetApp', api)
