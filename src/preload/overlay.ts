// Preload de l'overlay : le SEUL pont entre la page (non fiable par principe) et Electron.
// Avec contextIsolation + sandbox, la page n'a accès ni à Node ni à ipcRenderer : elle ne voit
// que ces fonctions, aux arguments contrôlés.
import { isTreat } from '@shared/friends'
import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import { IPC, type DevpetOverlayApi } from '@shared/ipc'
import { PET_MOODS, type PetMood, type PetReaction } from '@shared/mood'
import type { PetAppearance, PetFx } from '@shared/game'
import type { Arrival } from '@shared/travel'
import type { PetSettings, Rect } from '@shared/types'

/** Abonnement à un message main → renderer, avec désabonnement. */
function subscribe<T>(channel: string, callback: (value: T) => void): () => void {
  const listener = (_e: IpcRendererEvent, value: T): void => callback(value)
  ipcRenderer.on(channel, listener)
  return () => ipcRenderer.off(channel, listener)
}

const api: DevpetOverlayApi = {
  setInteractive: (interactive) => ipcRenderer.send(IPC.setInteractive, interactive === true),
  // On ne transmet que les 4 champs attendus (pas d'objet arbitraire venant de la page).
  place: ({ x, y, width, height }: Rect) => ipcRenderer.send(IPC.place, { x, y, width, height }),
  getInitialState: () => ipcRenderer.invoke(IPC.getInitialState),
  onVisibility: (callback) => subscribe<unknown>(IPC.visibility, (v) => callback(v === true)),
  onWorkArea: (callback) => subscribe<Rect>(IPC.workArea, callback),
  onMood: (callback) =>
    subscribe<unknown>(IPC.mood, (m) => PET_MOODS.includes(m as PetMood) && callback(m as PetMood)),
  onReact: (callback) =>
    subscribe<unknown>(IPC.react, (r) => (r === 'happy' || r === 'panic') && callback(r as PetReaction)),
  onAppearance: (callback) => subscribe<PetAppearance>(IPC.appearance, callback),
  onFx: (callback) => subscribe<PetFx>(IPC.fx, (fx) => isFx(fx) && callback(fx)),
  onPetSettings: (callback) => subscribe<PetSettings>(IPC.petSettings, callback),
  petted: () => ipcRenderer.send(IPC.petted),
  openMenu: () => ipcRenderer.send(IPC.menu),
  onExit: (callback) => subscribe<unknown>(IPC.exit, (open) => callback(open === true)),
  left: ({ side, speed, lift, height }) => ipcRenderer.send(IPC.left, { side, speed, lift, height }),
  onArrive: (callback) => subscribe<Arrival>(IPC.arrive, callback),
  onLeap: (callback) => subscribe<unknown>(IPC.leap, () => callback())
}

/** Seuls les effets connus, avec des nombres raisonnables, passent. */
function isFx(v: unknown): v is PetFx {
  if (typeof v !== 'object' || v === null) return false
  const fx = v as Record<string, unknown>
  const n = (k: string): boolean => typeof fx[k] === 'number' && Number.isFinite(fx[k]) && (fx[k] as number) >= 0 && (fx[k] as number) < 1e7
  switch (fx.kind) {
    case 'coins':
      return n('amount')
    case 'level-up':
      return n('level')
    case 'evolve':
      return n('stage')
    case 'achievement':
    case 'quest':
      return n('reward')
    case 'streak':
      return n('days')
    case 'purchase':
    case 'bloom':
    case 'pet':
      return true
    case 'say':
      return typeof fx.text === 'string' && fx.text.length <= 40
    case 'treat':
      return isTreat(fx.treat)
    case 'chest':
      return fx.rarity === 'common' || fx.rarity === 'rare' || fx.rarity === 'epic' || fx.rarity === 'legendary'
    default:
      return false
  }
}

contextBridge.exposeInMainWorld('devpet', api)
