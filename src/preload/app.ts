// Preload des fenêtres "app" (réglages, stats). Même principe que celui de l'overlay : la page
// ne voit que ces fonctions, jamais ipcRenderer ni Node.
import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import { APP_IPC, type DevpetAppApi, type UpdateView } from '@shared/ipc'
import type { LiveStatus } from '@shared/activity'
import type { GameView } from '@shared/game'
import type { FriendsStatus } from '@shared/friends'
import type { TravelView } from '@shared/travel'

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
  openChest: () => ipcRenderer.invoke(APP_IPC.openChest),
  tradeAmber: () => ipcRenderer.invoke(APP_IPC.tradeAmber),
  setRoom: (layout) => ipcRenderer.invoke(APP_IPC.setRoom, layout),
  buyFurniture: (id) => ipcRenderer.invoke(APP_IPC.buyFurniture, String(id)),
  setFocus: (minutes) => ipcRenderer.invoke(APP_IPC.setFocus, minutes === null ? null : Number(minutes)),
  setPetName: (name) => ipcRenderer.invoke(APP_IPC.setPetName, String(name)),
  setVibe: (vibe) => ipcRenderer.invoke(APP_IPC.setVibe, vibe === null ? null : String(vibe)),
  plant: (pot, id) => ipcRenderer.invoke(APP_IPC.plant, Number(pot), String(id)),
  harvest: (pot) => ipcRenderer.invoke(APP_IPC.harvest, Number(pot)),
  submitScore: (score) => ipcRenderer.invoke(APP_IPC.submitScore, Number(score)),
  setPet: ({ scale, walkSpeed, bubbles, breaks }) => ipcRenderer.invoke(APP_IPC.setPet, { scale, walkSpeed, bubbles, breaks }),
  getNews: () => ipcRenderer.invoke(APP_IPC.getNews),
  openSettings: () => ipcRenderer.invoke(APP_IPC.openSettings),
  getHistory: (days) => ipcRenderer.invoke(APP_IPC.getHistory, Number(days)),
  setNotifications: (enabled) => ipcRenderer.invoke(APP_IPC.setNotifications, enabled === true),
  setAutoStart: (enabled) => ipcRenderer.invoke(APP_IPC.setAutoStart, enabled === true),
  getFriends: () => ipcRenderer.invoke(APP_IPC.getFriends),
  onFriends: (callback) => {
    const listener = (_e: IpcRendererEvent, s: FriendsStatus): void => callback(s)
    ipcRenderer.on(APP_IPC.friends, listener)
    return () => ipcRenderer.off(APP_IPC.friends, listener)
  },
  friendsSignUp: (email, password, username) =>
    ipcRenderer.invoke(APP_IPC.friendsSignUp, String(email), String(password), String(username)),
  friendsSignIn: (email, password) => ipcRenderer.invoke(APP_IPC.friendsSignIn, String(email), String(password)),
  friendsSignOut: () => ipcRenderer.invoke(APP_IPC.friendsSignOut),
  friendsDelete: () => ipcRenderer.invoke(APP_IPC.friendsDelete),
  getLeaderboard: () => ipcRenderer.invoke(APP_IPC.getLeaderboard),
  onOpenTab: (callback) => {
    const listener = (_e: IpcRendererEvent, tab: string): void => callback(String(tab))
    ipcRenderer.on(APP_IPC.openTab, listener)
    return () => ipcRenderer.off(APP_IPC.openTab, listener)
  },
  getFriendList: () => ipcRenderer.invoke(APP_IPC.getFriendList),
  addFriend: (username) => ipcRenderer.invoke(APP_IPC.addFriend, String(username)),
  respondFriend: (requesterId, accept) => ipcRenderer.invoke(APP_IPC.respondFriend, String(requesterId), accept === true),
  removeFriend: (userId) => ipcRenderer.invoke(APP_IPC.removeFriend, String(userId)),
  setRoomOpen: (open) => ipcRenderer.invoke(APP_IPC.setRoomOpen, open === true),
  visitRoom: (userId) => ipcRenderer.invoke(APP_IPC.visitRoom, String(userId)),
  sendTreat: (userId, kind) => ipcRenderer.invoke(APP_IPC.sendTreat, String(userId), String(kind)),
  getTreats: () => ipcRenderer.invoke(APP_IPC.getTreats),
  getTravel: () => ipcRenderer.invoke(APP_IPC.getTravel),
  onTravel: (callback) => {
    const listener = (_e: IpcRendererEvent, v: TravelView): void => callback(v)
    ipcRenderer.on(APP_IPC.travel, listener)
    return () => ipcRenderer.off(APP_IPC.travel, listener)
  },
  setDeskOpen: (open) => ipcRenderer.invoke(APP_IPC.setDeskOpen, open === true),
  setThrowTarget: (userId) => ipcRenderer.invoke(APP_IPC.setThrowTarget, userId === null ? null : String(userId)),
  callPetBack: () => ipcRenderer.invoke(APP_IPC.callPetBack),
  getUpdate: () => ipcRenderer.invoke(APP_IPC.getUpdate),
  onUpdate: (callback) => {
    const listener = (_e: IpcRendererEvent, v: UpdateView): void => callback(v)
    ipcRenderer.on(APP_IPC.update, listener)
    return () => ipcRenderer.off(APP_IPC.update, listener)
  },
  checkUpdate: () => ipcRenderer.invoke(APP_IPC.checkUpdate),
  installUpdate: () => ipcRenderer.invoke(APP_IPC.installUpdate),
  setAutoUpdate: (on) => ipcRenderer.invoke(APP_IPC.setAutoUpdate, on === true),
  copyPhoto: ({ x, y, width, height }) => ipcRenderer.invoke(APP_IPC.copyPhoto, { x, y, width, height })
}

contextBridge.exposeInMainWorld('devpetApp', api)
